"""Clonagem completa (referência + transcrição), sem instrução lida em voz alta.
A emoção vem do trecho do Leonardo escolhido para cada parte. Só aceita a parte
se a voz medir como Leonardo e o texto lido conferir; senão tenta de novo."""
import json, os, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch, librosa
from num2words import num2words
i=int(sys.argv[1]); p=json.load(open('voz/plano.json',encoding='utf-8'))[i]
torch.set_num_threads(os.cpu_count() or 4)
def wav16(src,dst): subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','16000',dst],check=True); return dst
ref=wav16(f'voz/refs/{p["ref"]}.opus','/tmp/ref.wav'); orig=wav16('voz/original.opus','/tmp/orig.wav')
from faster_whisper import WhisperModel
asr=WhisperModel('small',device='cpu',compute_type='int8')
def transcrever(f): s,_=asr.transcribe(librosa.load(f,sr=16000)[0],language='pt',beam_size=5); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc=EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb',savedir='/tmp/ecapa')
def emb(y): e=enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e/np.linalg.norm(e)
y,_=librosa.load(orig,sr=16000); E=np.stack([emb(y[k:k+128000]) for k in range(0,len(y)-128000,128000)]); centro=E.mean(0); centro/=np.linalg.norm(centro)
def norm(s):
    s=re.sub(r'\d+',lambda m:' '+num2words(int(m.group()),lang='pt_BR')+' ',s.lower())
    s=unicodedata.normalize('NFKD',s); s=''.join(ch for ch in s if not unicodedata.combining(ch)); return re.findall(r'[a-z]+',s)
def wer(a,b):
    a,b=norm(a),norm(b); d=np.zeros((len(a)+1,len(b)+1),int); d[:,0]=range(len(a)+1); d[0,:]=range(len(b)+1)
    for x in range(1,len(a)+1):
        for z in range(1,len(b)+1): d[x,z]=min(d[x-1,z]+1,d[x,z-1]+1,d[x-1,z-1]+(a[x-1]!=b[z-1]))
    return d[-1,-1]/max(1,len(a))
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False); sr=m.tts_model.sample_rate
tr=transcrever(ref); melhor=None; tentativas=[]
for t in range(3):
    torch.manual_seed(1000+t); t0=time.time()
    w=np.asarray(m.generate(text=p['txt'],reference_wav_path=ref,prompt_wav_path=ref,prompt_text=tr,cfg_value=2.0,inference_timesteps=20),dtype=np.float32)
    g=time.time()-t0; sf.write('/tmp/o.wav',w,sr); o16=wav16('/tmp/o.wav','/tmp/o16.wav')
    sim=float(emb(librosa.load(o16,sr=16000)[0])@centro); ouvido=transcrever(o16); e=wer(p['txt'],ouvido)
    nota={'tentativa':t+1,'vozLeonardo':round(sim,3),'erroPalavras':round(float(e),3),'ouvido':ouvido,'segundosAudio':round(len(w)/sr,2),'segundosGerar':round(g,1)}
    tentativas.append(nota); print(nota)
    if melhor is None or (e<=0.15, sim) > (melhor[1]['erroPalavras']<=0.15, melhor[1]['vozLeonardo']): melhor=(w,nota)
    curto=len(w)/sr<4
    nota['vozMedida']=not curto
    if (curto or sim>=0.80) and e<=0.15: break
w,nota=melhor; sf.write('/tmp/o.wav',w,sr)
os.makedirs('voz/saida3',exist_ok=True); bn=f'voz/saida3/parte-{i:02d}'
subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/o.wav','-out',bn+'.wav.enc','-pass','file:/tmp/k'],check=True)
subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',bn+'.key.enc'],check=True)
json.dump({'parte':i,'ref':p['ref'],'aprovadoPelaMaquina':bool((not nota['vozMedida'] or nota['vozLeonardo']>=0.80) and nota['erroPalavras']<=0.15),'escolhida':nota,'tentativas':tentativas},open(bn+'.json','w'),ensure_ascii=False)
