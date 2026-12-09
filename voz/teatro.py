"""Direção de cena por frase: gera candidatos em dois modos (continuação do trecho do
Leonardo escolhido pela emoção, e clonagem controlada com instrução de interpretação)
e escolhe o mais emotivo entre os que passam: palavras exatas, primeira palavra certa,
nada antes dela, e voz medida como Leonardo."""
import json,os,re,subprocess,sys,time,unicodedata
import numpy as np,soundfile as sf,torch,librosa
from num2words import num2words
parte=int(sys.argv[1]); total=int(sys.argv[2])
D=[x for x in json.load(open('voz/teatro.json',encoding='utf-8')) if x['i']%total==parte]
torch.set_num_threads(os.cpu_count() or 4)
def wav16(src,dst): subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','16000',dst],check=True); return dst
from faster_whisper import WhisperModel
asr=WhisperModel('small',device='cpu',compute_type='int8')
def ouvir(y):
    s,_=asr.transcribe(y,language='pt',beam_size=5,temperature=0.0,word_timestamps=True,condition_on_previous_text=False)
    w=[p for x in s for p in (x.words or [])]; return ' '.join(p.word.strip() for p in w),(w[0].start if w else 99.0)
def ouvir_txt(y): s,_=asr.transcribe(y,language='pt',beam_size=5); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc=EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb',savedir='/tmp/ecapa')
def emb(y): e=enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e/np.linalg.norm(e)
yo,_=librosa.load(wav16('voz/original.opus','/tmp/orig.wav'),sr=16000)
E=np.stack([emb(yo[k:k+128000]) for k in range(0,len(yo)-128000,128000)]); centro=E.mean(0); centro/=np.linalg.norm(centro)
def norm(s):
    s=re.sub(r'\d+',lambda m:' '+num2words(int(m.group()),lang='pt_BR')+' ',s.lower())
    s=unicodedata.normalize('NFKD',s); s=''.join(ch for ch in s if not unicodedata.combining(ch)); return re.findall(r'[a-z]+',s)
def nerr(a,b):
    a,b=norm(a),norm(b); d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
    for x in range(1,len(a)+1):
        for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
    return int(d[-1,-1])
def emocao(y):
    f0,_,_=librosa.pyin(y,fmin=60,fmax=380,sr=16000,frame_length=1024); f=f0[~np.isnan(f0)]
    if len(f)<15: return 0.0,0.0
    st=12*np.log2(f/np.median(f)); r=librosa.feature.rms(y=y)[0]; r=r[r>0.05*r.max()]
    din=float(np.std(20*np.log10(r+1e-6)))
    return float(np.std(st)),din
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False); sr=m.tts_model.sample_rate
refs={}
def ref(r):
    if r not in refs:
        p=wav16(f'voz/refs/{r}.opus',f'/tmp/{r}.wav'); refs[r]=(p,ouvir_txt(librosa.load(p,sr=16000)[0]))
    return refs[r]
def aparar(w):
    a=np.abs(w); idx=np.where(a>0.02*(a.max()+1e-9))[0]
    return w if len(idx)==0 else w[max(0,idx[0]-int(.03*sr)):idx[-1]+int(.08*sr)]
os.makedirs('voz/teatro-saida',exist_ok=True); rel=[]
for x in D:
    rp,rt=ref(x['ref']); timbre=ref('r2568')[0]; cands=[]
    planos=[('continuacao',s) for s in (1,2,6,7,8,9)]+[('instrucao',s) for s in (3,4,5)]
    for modo,seed in planos:
        torch.manual_seed(9000+seed*31+x['i'])
        if modo=='continuacao':
            w=m.generate(text=x['txt'],reference_wav_path=rp,prompt_wav_path=rp,prompt_text=rt,cfg_value=2.0,inference_timesteps=20)
        else:
            w=m.generate(text=f"({x['direcao']}){x['txt']}",reference_wav_path=timbre,cfg_value=2.0,inference_timesteps=20)
        w=aparar(np.asarray(w,dtype=np.float32)); y16=librosa.resample(w,orig_sr=sr,target_sr=16000)
        ouvido,ini1=ouvir(y16); ne=nerr(x['txt'],ouvido); na,nb=norm(x['txt']),norm(ouvido)
        sim=float(emb(y16)@centro); tom,din=emocao(y16); curto=len(w)/sr<3
        ok=ne==0 and bool(na and nb and na[0]==nb[0]) and ini1<=0.30 and (sim>=0.80 or (curto and sim>=0.6))
        cands.append(dict(modo=modo,seed=seed,ok=ok,erros=ne,ini=round(ini1,2),sim=round(sim,3),tom=round(tom,2),dinamica=round(din,2),ouvido=ouvido,w=w))
        print(x['i'],modo,seed,ok,ne,round(sim,3),round(tom,2),round(din,2),'|',ouvido[:60],flush=True)
    boas=[c for c in cands if c['ok']] or sorted(cands,key=lambda c:(c['erros'],-c['sim']))[:1]
    esc=max(boas,key=lambda c:c['tom']+0.3*c['dinamica'])
    sf.write('/tmp/t.wav',esc['w'],sr); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/t.wav','-c:a','flac','/tmp/t.flac'],check=True)
    bn=f"voz/teatro-saida/f{x['i']:02d}"
    subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
    subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/t.flac','-out',bn+'.flac.enc','-pass','file:/tmp/k'],check=True)
    subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',bn+'.key.enc'],check=True)
    rel.append({**{k:v for k,v in esc.items() if k!='w'},'i':x['i'],'candidatos':[{k:v for k,v in c.items() if k not in('w','ouvido')} for c in cands]})
json.dump(rel,open(f'voz/teatro-saida/rel-{parte}.json','w'),ensure_ascii=False)
