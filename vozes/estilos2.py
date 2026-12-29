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
 'locutora': 'Atenção, São Paulo! É só neste fim de semana: a loja inteira com cinquenta por cento de desconto. Corre, que acaba no domingo!',
 'dormir': 'Feche os olhos, devagar. A noite chegou mansinha, e lá longe, no alto do morro, uma luzinha ainda está acesa.',
 'conversa': 'Então, deixa eu te contar uma coisa. Ontem eu fui no mercado, esqueci a lista em casa e voltei só com café. Acredita?',
 'madura': 'Boa noite. Esta é uma história sobre escolhas. Algumas nós fazemos em um segundo, e carregamos pela vida inteira.',
}
D = {
 'locutora-f': ['A cheerful Brazilian woman, bright feminine voice, lively radio advertisement', 'A young Brazilian female radio host, clear feminine voice, smiling and excited'],
 'locutora-m': ['A Brazilian man, deep male voice, lively radio advertisement', 'A Brazilian male radio host in his 40s, warm deep voice, excited and natural'],
 'dormir-f': ['A gentle Brazilian woman, soft feminine voice, slow and calm, almost whispering', 'A Brazilian mother telling a bedtime story, sweet tender female voice, quiet and slow'],
 'dormir-m': ['A gentle Brazilian man, soft low male voice, slow and calm, almost whispering', 'A Brazilian father telling a bedtime story, warm quiet male voice, slow'],
 'conversa-f': ['A 30-year-old Brazilian woman, natural feminine voice, chatting casually with a friend', 'A relaxed young Brazilian woman telling a funny story, natural female voice'],
 'conversa-m': ['A 30-year-old Brazilian man, natural male voice, chatting casually with a friend', 'A relaxed young Brazilian man telling a funny story, natural male voice'],
 'madura-f': ['A mature Brazilian woman, elegant feminine voice, firm and confident narrator', 'A 50-year-old Brazilian female audiobook narrator, warm feminine voice, firm and calm'],
 'madura-m': ['A mature Brazilian man, deep male voice, firm and confident narrator', 'A 55-year-old Brazilian male audiobook narrator, warm deep voice, firm and calm'],
}
est, gen = alvo.split('-'); frase = F[est]; OUT = f'vozes/estilos2/{alvo}'; os.makedirs(OUT, exist_ok=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False); sr = m.tts_model.sample_rate
so = lambda t: re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', t.lower().replace('50%', 'cinquenta por cento')).encode('ascii', 'ignore').decode()).split()
res = []
for k in range(1, 13):
    d = D[alvo][k % 2]; cfg = (1.6, 2.0, 2.5)[k % 3]; sem = 1000 + k * 37
    torch.manual_seed(sem); np.random.seed(sem); t0 = time.time()
    w = np.asarray(m.generate(text=f'({d}){frase}', cfg_value=cfg, inference_timesteps=20), dtype=np.float32); w = w / max(1e-6, np.abs(w).max()) * .89
    y = librosa.resample(w, orig_sr=sr, target_sr=16000); s, _ = asr.transcribe(y, language='pt', beam_size=5); ouvido = ' '.join(x.text.strip() for x in s)
    r = {'arquivo': f'{alvo}-{k}.mp3', 'descricao': d, 'cfg': cfg, 'semente': sem, 'seg': round(len(w) / sr, 2), 'segGerar': round(time.time() - t0, 1), 'texto': round(difflib.SequenceMatcher(None, so(frase), so(ouvido)).ratio(), 3), 'ouvido': ouvido, **juiz(y)}
    r['generoCerto'] = all((r[x] > .8) == (gen == 'f') and (r[x] < .2) == (gen == 'm') for x in ('mulher1', 'mulher2'))
    sf.write('/tmp/t.wav', w, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '192k', f'{OUT}/{alvo}-{k}.mp3'], check=True)
    res.append(r); print(r, flush=True); json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
