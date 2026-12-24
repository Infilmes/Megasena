"""Etapa 2 (professor): VoxCPM2 (Apache-2.0) clona a voz escolhida do MLS (referência +
transcrição) e fala frases novas. Confere texto (Whisper) e voz (ECAPA); guarda as aprovadas
em 16 kHz para o aluno. Para por tempo. Uso: professor.py VOZ PARTE"""
import json, os, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch, librosa
from num2words import num2words
v, parte = int(sys.argv[1]), int(sys.argv[2]); LIMITE = float(os.environ.get('LIMITE_MIN', '265')) * 60
T0 = time.time(); torch.set_num_threads(os.cpu_count() or 4)
E = f'vozes/escolha/v{v}'; OUT = f'/tmp/prof/v{v}p{parte}'; os.makedirs(OUT, exist_ok=True)
PROVA = open('vozes/frase-prova.txt', encoding='utf-8').read().strip()
proprias = [l.strip() for l in open('vozes/frases-proprias.txt', encoding='utf-8') if l.strip()]
wiki = [l.strip() for l in open('vozes/escolha/frases-wiki.txt', encoding='utf-8') if l.strip() and not any(x in l for x in ['  ', ' .', ' ,', '...', ' e .', '()'])]
# 10 frases próprias ficam fora do treino (avaliação do aluno)
teste = proprias[-10:]; proprias = proprias[:-10]
lista = proprias[parte::4] + wiki[v * 900 + parte * 225: v * 900 + (parte + 1) * 225]
if parte == 0: lista = [PROVA] + teste + lista

from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
def ouvir(y16): s, _ = asr.transcribe(y16, language='pt', beam_size=5); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='/tmp/ecapa')
def emb(y): e = enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e / np.linalg.norm(e)
refs = [librosa.load(f'{E}/{n}.wav', sr=16000)[0] for n in ['ref', 'original', 'extra2', 'extra3'] if os.path.exists(f'{E}/{n}.wav')]
centro = np.mean([emb(y) for y in refs], 0); centro /= np.linalg.norm(centro)
def norm(s):
    s = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()), lang='pt_BR') + ' ', s.lower())
    s = unicodedata.normalize('NFKD', s); s = ''.join(c for c in s if not unicodedata.combining(c)); return re.findall(r'[a-z]+', s)
def wer(a, b):
    a, b = norm(a), norm(b); d = np.zeros((len(a) + 1, len(b) + 1), int); d[:, 0] = range(len(a) + 1); d[0, :] = range(len(b) + 1)
    for x in range(1, len(a) + 1):
        for z in range(1, len(b) + 1): d[x, z] = min(d[x - 1, z] + 1, d[x, z - 1] + 1, d[x - 1, z - 1] + (a[x - 1] != b[z - 1]))
    return d[-1, -1] / max(1, len(a))

import preparo  # teste do alinhamento logo no início (falha cedo)
_t = preparo.preparar(f'{E}/ref.wav', ouvir(librosa.load(f'{E}/ref.wav', sr=16000)[0]), 0)
print('autoteste preparo', _t if isinstance(_t, str) else {'palavras': _t['counts'].shape[1], 'quadros': _t['x1'].shape[1], 'contagens': _t['counts'][0].tolist()[:12]}, flush=True)
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device='cpu', optimize=False); sr = m.tts_model.sample_rate
ref = f'{E}/ref.wav'; reftxt = ouvir(librosa.load(ref, sr=16000)[0])  # transcrição em grafia atual (a do MLS é antiga)
print('referencia', reftxt, flush=True)
meta = []; gerado = 0.0; gasto = 0.0
for k, txt in enumerate(lista):
    if time.time() - T0 > LIMITE: break
    torch.manual_seed(1000 + k); t0 = time.time()
    w = np.asarray(m.generate(text=txt, reference_wav_path=ref, prompt_wav_path=ref, prompt_text=reftxt,
                              cfg_value=2.0, inference_timesteps=10), dtype=np.float32)
    g = time.time() - t0
    y16 = librosa.resample(w, orig_sr=sr, target_sr=16000)
    ouvido = ouvir(y16); e = float(wer(txt, ouvido)); s = float(emb(y16) @ centro)
    papel = 'prova' if (parte == 0 and k == 0) else ('teste' if (parte == 0 and k <= 10) else 'treino')
    ok = e <= 0.15 and s >= 0.55 and 0.8 <= len(w) / sr <= 20
    nome = f'{papel}-{k:04d}'
    if papel != 'treino' or ok:
        sf.write(f'{OUT}/{nome}.flac', y16, 16000)
        if papel != 'treino': sf.write(f'{OUT}/{nome}-48k.wav', w, sr)
    meta.append({'arquivo': nome, 'texto': txt, 'papel': papel, 'aprovada': bool(ok), 'erroPalavras': round(e, 3), 'vozSim': round(s, 3),
                 'ouvido': ouvido, 'segAudio': round(len(w) / sr, 2), 'segGerar': round(g, 1)})
    gerado += len(w) / sr; gasto += g
    print(k, papel, ok, round(e, 2), round(s, 3), round(len(w) / sr, 1), round(g, 1), flush=True)
del m; import gc; gc.collect(); desc = {}
for fr in meta:
    if fr['papel'] != 'treino' or not fr['aprovada']: continue
    try: r = preparo.preparar(f"{OUT}/{fr['arquivo']}.flac", fr['texto'], 0)
    except Exception as ex: r = 'erro'; print('erro preparo', fr['arquivo'], ex, flush=True)
    if isinstance(r, str): desc[r] = desc.get(r, 0) + 1
    else: torch.save(r, f"{OUT}/{fr['arquivo']}.pt")
print('preparo', desc, flush=True)
json.dump({'descartesPreparo': desc, 'voz': v, 'parte': parte, 'frases': meta, 'segAudio': round(gerado, 1), 'segGerar': round(gasto, 1),
           'rtf': round(gasto / max(gerado, 1e-6), 2), 'cpus': os.cpu_count()}, open(f'{OUT}/meta.json', 'w'), ensure_ascii=False, indent=1)
