"""Rodada 2: descrição curta, sem voz de referência, 12 candidatas por estilo, escolhidas pelo juiz e não só pelo tom."""
import json, os, subprocess, sys, time, glob, unicodedata, re, difflib
import torch
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
import numpy as np, soundfile as sf, librosa
torch.set_num_threads(os.cpu_count() or 4); sys.path.insert(0, 'vozes')
from juiz import Juiz
juiz = Juiz(); alvo = sys.argv[1]
if alvo == 'ouvidas':
    r = {}
    for n in 'locutora-f-3 dormir-f-3 dormir-m-2 conversa-f-3 conversa-m-1 madura-f-3 madura-m-1 locutora-m-1'.split():
        y, _ = librosa.load(f'vozes/estilos/{n[:-2]}/{n}.mp3', sr=16000, mono=True); r[n] = juiz(y); print(n, r[n], flush=True)
    os.makedirs('vozes/estilos2', exist_ok=True); json.dump(r, open('vozes/estilos2/ouvidas.json', 'w'), indent=1); sys.exit()
F = {
 'locutora': 'Oi, São Paulo. Neste fim de semana, a loja inteira está com cinquenta por cento de desconto. Vem com calma, traz a família, mas vem logo, porque acaba no domingo.',
 'dormir': 'Feche os olhos, devagar. A noite chegou mansinha, e lá longe, no alto do morro, uma luzinha ainda está acesa.',
 'conversa': 'Então, deixa eu te contar uma coisa. Ontem eu fui no mercado, esqueci a lista em casa e voltei só com café. Acredita?',
 'madura': 'Olha, eu vou te contar uma história sobre escolhas. Tem escolha que a gente faz em um segundo e carrega pela vida inteira.',
}
D = {
 'locutora-f': ['A cheerful young Brazilian woman telling exciting news to a friend, natural female voice', 'A relaxed Brazilian woman happily telling a story, warm natural female voice'],
 'locutora-m': ['A cheerful Brazilian man telling exciting news to a friend, natural male voice', 'A relaxed Brazilian man happily telling a story, warm natural male voice'],
 'madura-f': ['A relaxed middle-aged Brazilian woman telling a life story to a friend, natural female voice', 'A Brazilian grandmother telling a true story, warm natural female voice'],
 'madura-m': ['A relaxed middle-aged Brazilian man telling a life story to a friend, natural male voice', 'A Brazilian grandfather telling a true story, warm natural male voice'],
 'conversa-m': ['A relaxed Brazilian man in his thirties telling a funny story, natural male voice', 'A Brazilian father telling a funny story, warm natural male voice'],
 'dormir-f': ['A Brazilian mother telling a bedtime story, warm quiet female voice, slow', 'A relaxed Brazilian woman quietly telling a bedtime story, natural female voice'],
}
est, gen = alvo.split('-'); frase = F[est]; OUT = f'vozes/estilos4/{alvo}'; os.makedirs(OUT, exist_ok=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False); sr = m.tts_model.sample_rate
so = lambda t: re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', t.lower().replace('50%', 'cinquenta por cento')).encode('ascii', 'ignore').decode()).split()
res = []
for k in range(1, 13):
    d = D[alvo][k % 2]; cfg = (2.0, 2.5)[k // 2 % 2]; sem = 5000 + k * 53
    torch.manual_seed(sem); np.random.seed(sem); t0 = time.time()
    w = np.asarray(m.generate(text=f'({d}){frase}', cfg_value=cfg, inference_timesteps=20), dtype=np.float32); w = w / max(1e-6, np.abs(w).max()) * .89
    y = librosa.resample(w, orig_sr=sr, target_sr=16000); s, _ = asr.transcribe(y, language='pt', beam_size=5); ouvido = ' '.join(x.text.strip() for x in s)
    r = {'arquivo': f'{alvo}-{k}.mp3', 'descricao': d, 'cfg': cfg, 'semente': sem, 'seg': round(len(w) / sr, 2), 'segGerar': round(time.time() - t0, 1), 'texto': round(difflib.SequenceMatcher(None, so(frase), so(ouvido)).ratio(), 3), 'ouvido': ouvido, **juiz(y)}
    e = librosa.feature.rms(y=y, frame_length=400, hop_length=160)[0]; db = 20 * np.log10(e + 1e-6); r['pausas'] = round(float(100 * (db < db.max() - 35).mean())); r['ritmo'] = round(len(ouvido.split()) / r['seg'], 2)
    r['generoCerto'] = all((r[x] > .8) == (gen == 'f') and (r[x] < .2) == (gen == 'm') for x in ('mulher1', 'mulher2'))
    sf.write('/tmp/t.wav', w, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '192k', f'{OUT}/{alvo}-{k}.mp3'], check=True)
    res.append(r); print(r, flush=True); json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
