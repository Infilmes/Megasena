"""Mapa completo da gravação do Leonardo: transcreve os 5 minutos com tempos por palavra,
divide em falas que começam e terminam em pausas reais e mede como cada uma é dita."""
import json,subprocess,numpy as np,librosa
from faster_whisper import WhisperModel
subprocess.run(['ffmpeg','-v','error','-y','-i','voz/original.opus','-ac','1','-ar','16000','/tmp/leo.wav'],check=True)
y,sr=librosa.load('/tmp/leo.wav',sr=16000)
m=WhisperModel('medium',device='cpu',compute_type='int8')
segs,_=m.transcribe('/tmp/leo.wav',language='pt',beam_size=5,word_timestamps=True,condition_on_previous_text=False)
W=[(w.start,w.end,w.word.strip()) for s in segs for w in s.words]
# junta palavras em falas: corta onde a pausa entre palavras for >=0.35 s e a fala já tiver >=3 s, ou passar de 12 s
falas=[];cur=[]
for i,w in enumerate(W):
    cur.append(w); prox=W[i+1][0] if i+1<len(W) else None
    dur=cur[-1][1]-cur[0][0]; pausa=(prox-w[1]) if prox else 9
    if (pausa>=0.35 and dur>=3.0) or dur>=12 or prox is None:
        falas.append(cur); cur=[]
out=[]
for f in falas:
    a,b=f[0][0],f[-1][1]; seg=y[int(a*sr):int(b*sr)]
    f0,_,_=librosa.pyin(seg,fmin=60,fmax=400,sr=sr,frame_length=1024); x=f0[~np.isnan(f0)]
    rms=librosa.feature.rms(y=seg)[0]
    out.append(dict(ini=round(a,2),fim=round(b,2),texto=' '.join(w[2] for w in f),palavras=len(f),
        palavras_s=round(len(f)/max(.1,b-a),2),tom=int(np.median(x)) if len(x) else 0,
        variacao=round(float(np.std(12*np.log2(x/np.median(x)))),2) if len(x)>10 else 0,
        forca=round(float(20*np.log10(rms.mean()+1e-6)),1)))
json.dump(out,open('voz/mapa-leonardo.json','w'),ensure_ascii=False,indent=0)
print(len(out),'falas')
