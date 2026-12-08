"""Gera uma parte do teste de voz e devolve o áudio trancado (só a dona da chave privada abre)."""
import json, os, subprocess, sys, time
import numpy as np, soundfile as sf, torch

i = int(sys.argv[1])
p = json.load(open('voz/plano.json', encoding='utf-8'))[i]
torch.set_num_threads(os.cpu_count() or 4)
ref = f'/tmp/{p["ref"]}.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'voz/refs/{p["ref"]}.opus', '-ac', '1', '-ar', '16000', ref], check=True)
from voxcpm import VoxCPM
t0 = time.time()
model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False)
carregar = time.time() - t0
t1 = time.time()
w = model.generate(text=f'({p["emo"]}){p["txt"]}', reference_wav_path=ref, cfg_value=2.0, inference_timesteps=10)
gerar = time.time() - t1
sr = model.tts_model.sample_rate
w = np.asarray(w, dtype=np.float32)
sf.write('/tmp/parte.wav', w, sr)
dur = len(w) / sr
os.makedirs('voz/saida', exist_ok=True)
base = f'voz/saida/parte-{i:02d}'
# tranca: chave AES aleatória cifrada com a chave pública RSA
subprocess.run(['openssl', 'rand', '-hex', '-out', '/tmp/k', '32'], check=True)
subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-salt', '-in', '/tmp/parte.wav', '-out', base + '.wav.enc', '-pass', 'file:/tmp/k'], check=True)
subprocess.run(['openssl', 'pkeyutl', '-encrypt', '-pubin', '-inkey', 'voz/chave-publica.pem', '-in', '/tmp/k', '-out', base + '.key.enc'], check=True)
json.dump({'parte': i, 'segundosAudio': round(dur, 2), 'segundosGerar': round(gerar, 1), 'carregarModelo': round(carregar, 1),
           'rtf': round(gerar / dur, 2) if dur else None, 'cpus': os.cpu_count(), 'maquina': 'GitHub Actions ubuntu-latest CPU (sem GPU)'},
          open(base + '.json', 'w'))
print('PARTE_OK', i, round(dur, 1), 's de audio em', round(gerar, 1), 's')
