import json, os, subprocess, sys, time
import numpy as np, soundfile as sf, torch
i=int(sys.argv[1]); c=json.load(open('voz/comparar.json',encoding='utf-8')); r=c['refs'][i]
torch.set_num_threads(os.cpu_count() or 4)
ref=f'/tmp/{r}.wav'
subprocess.run(['ffmpeg','-v','error','-y','-i',f'voz/refs/{r}.opus','-ac','1','-ar','16000',ref],check=True)
from faster_whisper import WhisperModel
seg,_=WhisperModel('small',device='cpu',compute_type='int8').transcribe(ref,language='pt',beam_size=5)
transc=' '.join(s.text.strip() for s in seg); print('TRANSCRICAO',transc)
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,device='cpu',optimize=False)
nomes=['um','dois','três','quatro','cinco','seis','sete','oito']
t0=time.time()
w=m.generate(text=f"({c['emo']})Opção {nomes[i]}. {c['txt']}",reference_wav_path=ref,prompt_wav_path=ref,prompt_text=transc,cfg_value=2.0,inference_timesteps=20)
g=time.time()-t0; sr=m.tts_model.sample_rate; w=np.asarray(w,dtype=np.float32)
sf.write('/tmp/o.wav',w,sr); os.makedirs('voz/saida',exist_ok=True); b=f'voz/saida/opcao-{i+1}'
subprocess.run(['openssl','rand','-hex','-out','/tmp/k','32'],check=True)
subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in','/tmp/o.wav','-out',b+'.wav.enc','-pass','file:/tmp/k'],check=True)
subprocess.run(['openssl','pkeyutl','-encrypt','-pubin','-inkey','voz/chave-publica.pem','-in','/tmp/k','-out',b+'.key.enc'],check=True)
json.dump({'opcao':i+1,'ref':r,'segundosAudio':round(len(w)/sr,2),'segundosGerar':round(g,1)},open(b+'.json','w'))
