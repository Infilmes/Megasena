"""Narra um bloco do livro com o método aprovado: clonagem completa do Leonardo,
narrador r1124/r1215, falas de personagens com os trechos de nuance, conferência
automática de voz e texto (até 2 tentativas por fala)."""
import json, os, re, subprocess, sys, time, unicodedata, signal
import numpy as np, soundfile as sf, torch, librosa
from num2words import num2words
sys.path.insert(0,'voz'); from segmentar import segmentar
_a=sys.argv[1].split('-'); b=int(_a[0]); metade=_a[1] if len(_a)>1 else None; nome=f'bloco-{b:02d}'
segs=segmentar(open(f'voz/livro/{nome}.txt',encoding='utf-8').read().splitlines(),f'{b:02d}')
if len(sys.argv)>2 and sys.argv[2]: segs=segs[:int(sys.argv[2])]; nome=nome+'-teste'
_k0=0
if metade is not None and '/' in metade:
    _p,_P=map(int,metade.split('/')); _lim=[round(len(segs)*i/_P) for i in range(_P+1)]
    _k0=_lim[_p]; segs=segs[_lim[_p]:_lim[_p+1]]; nome=f'{nome}-q{_p}de{_P}'
elif metade is not None:
    metade=int(metade); _meio=len(segs)//2; _k0=0 if metade==0 else _meio
    segs=segs[:_meio] if metade==0 else segs[_meio:]; nome=f'{nome}-{metade}'
torch.set_num_threads(os.cpu_count() or 4)
def wav16(src,dst): subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','16000',dst],check=True); return dst
from faster_whisper import WhisperModel
asr=WhisperModel('small',device='cpu',compute_type='int8')
def transcrever_y(y): s,_=asr.transcribe(y,language='pt',beam_size=5); return ' '.join(x.text.strip() for x in s)
def ouvir_palavras(y):
    s,_=asr.transcribe(y,language='pt',beam_size=5,temperature=0.0,word_timestamps=True,condition_on_previous_text=False)
    w=[p for x in s for p in (x.words or [])]
    return ' '.join(p.word.strip() for p in w),(w[0].start if w else 99.0)
from speechbrain.inference.speaker import EncoderClassifier
enc=EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb',savedir='/tmp/ecapa')
def emb(y): e=enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e/np.linalg.norm(e)
y,_=librosa.load(wav16('voz/original.opus','/tmp/orig.wav'),sr=16000)
E=np.stack([emb(y[k:k+128000]) for k in range(0,len(y)-128000,128000)]); centro=E.mean(0); centro/=np.linalg.norm(centro)
refs={}
for r in sorted({s['ref'] for s in segs}):
    p=wav16(f'voz/refs/{r}.opus',f'/tmp/{r}.wav'); refs[r]=(p,transcrever_y(librosa.load(p,sr=16000)[0]))
def norm(s):
    s=re.sub(r'\d+',lambda m:' '+num2words(int(m.group()),lang='pt_BR')+' ',s.lower())
    s=unicodedata.normalize('NFKD',s); s=''.join(ch for ch in s if not unicodedata.combining(ch)); return re.findall(r'[a-z]+',s)
def wer(a,b):
    a,b=norm(a),norm(b); d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
    for x in range(1,len(a)+1):
        for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
    return float(d[-1,-1]/max(1,len(a)))
def nerros(a,b):
    a,b=norm(a),norm(b); d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
    for x in range(1,len(a)+1):
        for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
    return int(d[-1,-1])
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False); sr=m.tts_model.sample_rate
def aparar(w):
    a=np.abs(w); idx=np.where(a>0.02*(a.max()+1e-9))[0]
    return w if len(idx)==0 else w[max(0,idx[0]-int(.03*sr)):idx[-1]+int(.08*sr)]
audio=[]; relatorio=[]; t_ini=time.time()
for k,s in enumerate(segs):
    rp,rt=refs[s['ref']]; melhor=None
    def _alarme(*a): raise TimeoutError()
    signal.signal(signal.SIGALRM,_alarme)
    for t in range(3):
        torch.manual_seed(1000*k+t+500)
        signal.alarm(int(90+len(s['txt'])*0.075*45))
        try:
            w=np.asarray(m.generate(text=s['txt'],reference_wav_path=rp,prompt_wav_path=rp,prompt_text=rt,cfg_value=2.0,inference_timesteps=20,retry_badcase=False),dtype=np.float32)
        except TimeoutError:
            print('tempo esgotado',k,t,flush=True); continue
        finally:
            signal.alarm(0)
        w=aparar(w)
        if len(w)/sr>max(3.0,len(s['txt'])*0.12):
            print('saida longa demais',k,t,round(len(w)/sr,1),flush=True); continue
        y16=librosa.resample(w,orig_sr=sr,target_sr=16000)
        curto=len(w)/sr<4; sim=float(emb(y16)@centro); ouvido,ini1=ouvir_palavras(y16); ne=nerros(s['txt'],ouvido)
        na,nb=norm(s['txt']),norm(ouvido); primeira=bool(na and nb and na[0]==nb[0])
        ok=ne==0 and primeira and ini1<=0.30 and (curto or sim>=0.78)
        f0,_,_=librosa.pyin(y16,fmin=60,fmax=350,sr=16000,frame_length=1024);fx=f0[~np.isnan(f0)]
        viva=float(np.std(12*np.log2(fx/np.median(fx)))) if len(fx)>20 else 0.0
        cand=(ok,-ne,primeira,-ini1,round(viva,2),sim,w,ouvido,ini1)
        if melhor is None or cand[:5]>melhor[:5]: melhor=cand
        if ok and (viva>=4.3 or t>=2): break
    if melhor is None:
        w=aparar(np.asarray(m.generate(text=s['txt'],reference_wav_path=refs['e-neutro-0'][0] if 'e-neutro-0' in refs else rp,prompt_wav_path=rp,prompt_text=rt,cfg_value=2.0,inference_timesteps=20),dtype=np.float32))
        melhor=(False,-99,False,-9,0.0,0.0,w,'(falhou)',9.0)
    ok,me,_p,_i,viva,sim,w,ouvido,ini1=melhor
    audio+=[w/(np.abs(w).max()+1e-9)*0.89,np.zeros(int(sr*s['pausa']),'float32')]
    relatorio.append({'k':k+_k0,'ref':s['ref'],'tipo':s['tipo'],'txt':s['txt'],'ok':bool(ok),'palavrasErradas':-me,'ouvido':ouvido,'variacaoTom':viva,'inicioPrimeiraPalavra':round(ini1,2),'vozLeonardo':round(sim,3),'seg':round(len(w)/sr,2),'tentativas':t+1})
    print(k,len(segs),relatorio[-1]['ok'],relatorio[-1]['palavrasErradas'],relatorio[-1]['vozLeonardo'],flush=True)
a=np.concatenate(audio); sf.write('/tmp/bloco.wav',a,sr)
subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/bloco.wav','-af','loudnorm=I=-16:TP=-1.5','-ar','48000','-b:a','160k','/tmp/bloco.mp3'],check=True)
os.makedirs('voz/livro-saida2',exist_ok=True); bn=f'voz/livro-saida2/{nome}'
subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/bloco.mp3','-out',bn+'.mp3.enc','-pass','file:/tmp/k'],check=True)
subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',bn+'.key.enc'],check=True)
json.dump({'bloco':b,'segundosAudio':round(len(a)/sr,1),'segundosTrabalho':round(time.time()-t_ini),'falas':len(segs),'reprovadas':sum(not r['ok'] for r in relatorio),'detalhe':relatorio},open(bn+'.json','w'),ensure_ascii=False)
