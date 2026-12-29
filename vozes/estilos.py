"""Vozes novas criadas só por descrição (VoxCPM2, Apache-2.0). Nenhuma gravação de pessoa é usada como referência."""
import json, os, subprocess, sys, time
import torch
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
import numpy as np, soundfile as sf, librosa
torch.set_num_threads(os.cpu_count() or 4)
BR = 'native Brazilian Portuguese speaker from São Paulo, natural human recording, '
F = {
 'locutora': 'Atenção, São Paulo! É só neste fim de semana: a loja inteira com cinquenta por cento de desconto. Corre, que acaba no domingo!',
 'dormir': 'Feche os olhos, devagar. A noite chegou mansinha, e lá longe, no alto do morro, uma luzinha ainda está acesa.',
 'conversa': 'Então, deixa eu te contar uma coisa. Ontem eu fui no mercado, esqueci a lista em casa e voltei só com café. Acredita?',
 'madura': 'Boa noite. Esta é uma história sobre escolhas. Algumas nós fazemos em um segundo, e carregamos pela vida inteira.',
}
D = {
 'locutora': ('radio commercial announcer, about 35 years old, bright, energetic, smiling, persuasive, punchy rhythm', 'locutora'),
 'dormir': ('about 35 years old, very soft, low, almost whispering, slow and calm, telling a bedtime story, intimate and warm', 'dormir'),
 'conversa': ('30 years old, casual everyday conversation with a friend, spontaneous, relaxed, natural pauses, slightly amused', 'conversa'),
 'madura': ('about 55 years old, mature professional narrator, firm, calm, deep and confident, clear diction', 'madura'),
}
est, gen = sys.argv[1].split('-')
desc = ('Woman, ' if gen == 'f' else 'Man, ') + BR + D[est][0]
if est == 'locutora' and gen == 'm': desc = 'Middle-aged man with a deep, low-pitched baritone voice, ' + BR + 'classic radio commercial announcer, warm, strong and persuasive, not shouting'
frase = F[est]; OUT = f'vozes/estilos/{est}-{gen}'; os.makedirs(OUT, exist_ok=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False); sr = m.tts_model.sample_rate
res = []
for k, semente in enumerate((7, 77, 777), 1):
    torch.manual_seed(semente); np.random.seed(semente); t0 = time.time()
    ref = {'reference_wav_path': 'vozes/estilos/madura-m/madura-m-1.mp3'} if (est, gen) == ('locutora', 'm') else {}
    if ref: desc = 'energetic radio commercial announcer, smiling, persuasive, strong and fast'
    w = np.asarray(m.generate(**ref, text=f'({desc}){frase}', cfg_value=2.0, inference_timesteps=12), dtype=np.float32); g = time.time() - t0
    w = w / max(1e-6, np.abs(w).max()) * .89
    sf.write('/tmp/t.wav', w, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '192k', f'{OUT}/{est}-{gen}-{k}.mp3'], check=True)
    y = librosa.resample(w, orig_sr=sr, target_sr=16000); s, info = asr.transcribe(y, language='pt', beam_size=5); ouvido = ' '.join(x.text.strip() for x in s)
    f0 = librosa.yin(y, fmin=60, fmax=400, sr=16000); rms = librosa.feature.rms(y=y)[0]; n = min(len(f0), len(rms)); voz = f0[:n][rms[:n] > rms.max() * .15]
    res.append({'arquivo': f'{est}-{gen}-{k}.mp3', 'descricao': desc, 'frase': frase, 'ouvido': ouvido, 'segAudio': round(len(w) / sr, 2), 'segGerar': round(g, 1), 'f0mediana': round(float(np.median(voz)), 1), 'f0variacao': round(float(np.std(12 * np.log2(voz / np.median(voz)))), 2)})
    print(res[-1], flush=True); json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
