"""Prova rápida: professor VoxCPM2 lê a frase nova com 1 voz feminina (v0) e 1 masculina (v2)
do MLS; mesma frase com a voz atual do app (Rápido, mesmos leitores). Mede tempo no CPU."""
import json, os, subprocess, sys, time
import torch
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
import numpy as np, soundfile as sf, librosa
sys.path.insert(0, 'rapido-src')
torch.set_num_threads(os.cpu_count() or 4)
PROVA = open('vozes/frase-prova.txt', encoding='utf-8').read().strip()
ESC = {r['voz']: r for r in json.load(open('vozes/escolha/escolha.json'))['escolhidas']}
OUT = 'vozes/prova-rapida'; os.makedirs(OUT, exist_ok=True)
def mp3(y, sr, f):
    sf.write('/tmp/t.wav', y, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '160k', f], check=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
def ouvir(y16): s, _ = asr.transcribe(y16, language='pt', beam_size=5); return ' '.join(x.text.strip() for x in s)
res = {'frase': PROVA, 'cpus': os.cpu_count(), 'itens': []}
from rapido import Rapido, Config
from rapido.frontend import encode
rp = Rapido(Config(device='cpu'))
for v in [0, 2]:
    r = ESC[v]; E = f'vozes/escolha/v{v}'
    yo, so = sf.read(f'{E}/original.wav', dtype='float32'); mp3(yo, so, f'{OUT}/v{v}-a-original-do-conjunto.mp3')
    t0 = time.time(); z = rp.model.generate(torch.tensor(encode(rp.normalize(PROVA))), steps=8, guidance=4.0, seed=0, speaker=r['falanteRapido'])
    y = rp.vae.decode(z.T[None]).float().reshape(-1).detach().numpy(); g = time.time() - t0
    mp3(y, 48000, f'{OUT}/v{v}-d-voz-atual-do-app.mp3')
    res['itens'].append({'voz': v, 'genero': r['genero'], 'leitorMLS': r['leitorMLS'], 'tipo': 'rapido-atual', 'segAudio': round(len(y) / 48000, 2), 'segGerar': round(g, 2),
                         'ouvido': ouvir(librosa.resample(y, orig_sr=48000, target_sr=16000))})
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False); sr = m.tts_model.sample_rate
for v in [0, 2]:
    r = ESC[v]; ref = f'vozes/escolha/v{v}/ref.wav'; reftxt = ouvir(librosa.load(ref, sr=16000)[0])
    torch.manual_seed(1000); t0 = time.time()
    w = np.asarray(m.generate(text=PROVA, reference_wav_path=ref, prompt_wav_path=ref, prompt_text=reftxt, cfg_value=2.0, inference_timesteps=10), dtype=np.float32)
    g = time.time() - t0; mp3(w, sr, f'{OUT}/v{v}-b-professor-voxcpm2.mp3')
    res['itens'].append({'voz': v, 'genero': r['genero'], 'leitorMLS': r['leitorMLS'], 'tipo': 'professor-voxcpm2', 'referenciaTranscrita': reftxt,
                         'segAudio': round(len(w) / sr, 2), 'segGerar': round(g, 1), 'ouvido': ouvir(librosa.resample(w, orig_sr=sr, target_sr=16000))})
    print(res['itens'][-1], flush=True)
json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
