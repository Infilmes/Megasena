"""Refaz frases do livro que não saíram palavra por palavra. Regra zero: só aceita
quando a transcrição bate exatamente com o texto (até 4 tentativas; guarda a melhor)."""
import json, os, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch, librosa
from num2words import num2words
sys.path.insert(0,'voz'); from segmentar import segmentar
g=int(sys.argv[1]); itens=json.load(open('voz/refazer.json'))[g]
torch.set_num_threads(os.cpu_count() or 4)
def wav16(src,dst): subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','16000',dst],check=True); return dst
from faster_whisper import WhisperModel
asr=WhisperModel('small',device='cpu',compute_type='int8')
def ouvir(y): s,_=asr.transcribe(y,language='pt',beam_size=5,temperature=0.0); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc=EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb',savedir='/tmp/ecapa')
def emb(y): e=enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e/np.linalg.norm(e)
y,_=librosa.load(wav16('voz/original.opus','/tmp/orig.wav'),sr=16000)
E=np.stack([emb(y[k:k+128000]) for k in range(0,len(y)-128000,128000)]); centro=E.mean(0); centro/=np.linalg.norm(centro)
def norm(s):
    s=re.sub(r'\d+',lambda m:' '+num2words(int(m.group()),lang='pt_BR')+' ',s.lower())
    s=unicodedata.normalize('NFKD',s); s=''.join(ch for ch in s if not unicodedata.combining(ch)); return re.findall(r'[a-z]+',s)
def erros(a,b):
    a,b=norm(a),norm(b); d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
    for x in range(1,len(a)+1):
        for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
    return int(d[-1,-1])
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False); sr=m.tts_model.sample_rate
refs={}
def ref(r):
    if r not in refs:
        p=wav16(f'voz/refs/{r}.opus',f'/tmp/{r}.wav'); refs[r]=(p,ouvir(librosa.load(p,sr=16000)[0]))
    return refs[r]
def aparar(w):
    a=np.abs(w); idx=np.where(a>0.02*(a.max()+1e-9))[0]
    return w if len(idx)==0 else w[max(0,idx[0]-int(.03*sr)):idx[-1]+int(.08*sr)]
cache={}; os.makedirs('voz/refeitas',exist_ok=True); rel=[]
for b,k in itens:
    if b not in cache: cache[b]=segmentar(open(f'voz/livro/bloco-{b:02d}.txt',encoding='utf-8').read().splitlines(),f'{b:02d}')
    s=cache[b][k]; rp,rt=ref(s['ref']); melhor=None
    for t in range(4):
        torch.manual_seed(77000+1000*k+t*13+b)
        w=aparar(np.asarray(m.generate(text=s['txt'],reference_wav_path=rp,prompt_wav_path=rp,prompt_text=rt,cfg_value=2.0,inference_timesteps=20),dtype=np.float32))
        y16=librosa.resample(w,orig_sr=sr,target_sr=16000); ouvido=ouvir(y16); e=erros(s['txt'],ouvido); sim=float(emb(y16)@centro)
        nota=(e, -sim)
        if melhor is None or nota<melhor[0]: melhor=(nota,w,ouvido,t+1)
        if e==0 and (len(w)/sr<4 or sim>=0.78): break
    (e,ns),w,ouvido,tent=melhor
    nome=f'voz/refeitas/b{b:02d}-k{k:03d}'
    sf.write('/tmp/f.wav',w,sr); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/f.wav','-c:a','flac','/tmp/f.flac'],check=True)
    subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
    subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/f.flac','-out',nome+'.flac.enc','-pass','file:/tmp/k'],check=True)
    subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',nome+'.key.enc'],check=True)
    rel.append({'bloco':b,'k':k,'txt':s['txt'],'errosPalavras':e,'vozLeonardo':round(-ns,3),'tentativas':tent,'seg':round(len(w)/sr,2)})
    print(b,k,e,round(-ns,3),tent,flush=True)
json.dump(rel,open(f'voz/refeitas/grupo-{g:02d}.json','w'),ensure_ascii=False)
