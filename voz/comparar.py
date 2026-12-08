"""Gera um trecho e mede sozinho: (1) se a voz é do Leonardo, (2) se leu o texto certo."""
import json, os, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch, librosa
i=int(sys.argv[1]); modo=sys.argv[2]
c=json.load(open('voz/comparar.json',encoding='utf-8')); r=c['refs'][i]
torch.set_num_threads(os.cpu_count() or 4)
def wav16(src,dst):
    subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','16000',dst],check=True); return dst
ref=wav16(f'voz/refs/{r}.opus','/tmp/ref.wav'); orig=wav16('voz/original.opus','/tmp/orig.wav')
from faster_whisper import WhisperModel
asr=WhisperModel('small',device='cpu',compute_type='int8')
def transcrever(p): s,_=asr.transcribe(librosa.load(p,sr=16000)[0],language='pt',beam_size=5); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc=EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb',savedir='/tmp/ecapa')
def emb(y):
    e=enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e/np.linalg.norm(e)
y,_=librosa.load(orig,sr=16000)
janelas=[y[k:k+16000*8] for k in range(0,len(y)-16000*8,16000*8)]
E=np.stack([emb(j) for j in janelas]); centro=E.mean(0); centro/=np.linalg.norm(centro)
base=[float(e@centro) for e in E]  # quanto o próprio Leonardo se parece com ele mesmo
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False)
kw=dict(reference_wav_path=ref,cfg_value=2.0,inference_timesteps=20 if modo=='completo' else 10)
if modo=='completo': kw.update(prompt_wav_path=ref,prompt_text=transcrever(ref))
t0=time.time(); w=np.asarray(m.generate(text=f"({c['emo']}){c['txt']}",**kw),dtype=np.float32); g=time.time()-t0
sr=m.tts_model.sample_rate; sf.write('/tmp/o.wav',w,sr); o16=wav16('/tmp/o.wav','/tmp/o16.wav')
sim=float(emb(librosa.load(o16,sr=16000)[0])@centro)
def norm(s): s=unicodedata.normalize('NFKD',s.lower()); s=''.join(ch for ch in s if not unicodedata.combining(ch)); return re.findall(r'[a-z0-9]+',s)
ouvido=transcrever(o16); a,b=norm(c['txt']),norm(ouvido)
d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
for x in range(1,len(a)+1):
    for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
erro=d[-1,-1]/len(a)
os.makedirs('voz/saida',exist_ok=True); bn=f'voz/saida/{modo}-{r}'
subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/o.wav','-out',bn+'.wav.enc','-pass','file:/tmp/k'],check=True)
subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',bn+'.key.enc'],check=True)
res={'modo':modo,'ref':r,'vozLeonardo':round(sim,3),'leonardoContraEleMesmo_min_med':[round(min(base),3),round(float(np.median(base)),3)],
     'erroPalavras':round(erro,3),'ouvido':ouvido,'segundosAudio':round(len(w)/sr,2),'segundosGerar':round(g,1)}
json.dump(res,open(bn+'.json','w'),ensure_ascii=False); print(res)
