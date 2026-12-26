"""Etapa 4: mesma frase nova em (a) gravação original do conjunto, (b) professor, (c) aluno,
(d) Rápido atual (antes do ajuste); medidas de texto (Whisper), voz (ECAPA), tempo e memória."""
import torch as _t
if not hasattr(_t.jit, 'script'): _t.jit.script = lambda f: f
import glob, json, os, re, subprocess, sys, time, unicodedata, hashlib
import numpy as np, soundfile as sf, torch, librosa
from num2words import num2words
sys.path.insert(0, 'rapido-src')
from rapido import Rapido, Config
from rapido.frontend import encode
PROVA = open('vozes/frase-prova.txt', encoding='utf-8').read().strip()
ESC = json.load(open('vozes/escolha/escolha.json'))['escolhidas']
OUT = 'vozes/aluno'; os.makedirs(OUT, exist_ok=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
def ouvir(y16): s, _ = asr.transcribe(y16, language='pt', beam_size=5); return ' '.join(x.text.strip() for x in s)
from speechbrain.inference.speaker import EncoderClassifier
enc = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='/tmp/ecapa')
def emb(y): e = enc.encode_batch(torch.tensor(y)[None].float()).squeeze().detach().numpy(); return e / np.linalg.norm(e)
def norm(s):
    s = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()), lang='pt_BR') + ' ', s.lower())
    s = unicodedata.normalize('NFKD', s); s = ''.join(c for c in s if not unicodedata.combining(c)); return re.findall(r'[a-z]+', s)
def wer(a, b):
    a, b = norm(a), norm(b); d = np.zeros((len(a) + 1, len(b) + 1), int); d[:, 0] = range(len(a) + 1); d[0, :] = range(len(b) + 1)
    for x in range(1, len(a) + 1):
        for z in range(1, len(b) + 1): d[x, z] = min(d[x - 1, z] + 1, d[x, z - 1] + 1, d[x - 1, z - 1] + (a[x - 1] != b[z - 1]))
    return d[-1, -1] / max(1, len(a))
def mp3(y, sr, f):
    sf.write('/tmp/t.wav', y, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '160k', f], check=True)
def medir(y, sr, txt, centro):
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000) if sr != 16000 else y
    o = ouvir(y16); return {'erroPalavras': round(float(wer(txt, o)), 3), 'vozSim': round(float(emb(y16) @ centro), 3), 'ouvido': o}

torch.set_grad_enabled(False)  # sem isto o decodificador guardava o grafo e a memória estourava (runner desligado)
base = Rapido(Config(device='cpu', cpu_threads=4)); aluno = Rapido(Config(model='/tmp/aluno/aluno.pt', device='cpu', cpu_threads=4))
proprias = [l.strip() for l in open('vozes/frases-proprias.txt', encoding='utf-8') if l.strip()]; teste = proprias[-10:]
res = {'frase': PROVA, 'vozes': []}
for r in ESC:
    v, spk = r['voz'], r['falanteRapido']; E = f'vozes/escolha/v{v}'; d = f'{OUT}/v{v}'; os.makedirs(d, exist_ok=True)
    refs = [librosa.load(f'{E}/{n}.wav', sr=16000)[0] for n in ['ref', 'original', 'extra2', 'extra3'] if os.path.exists(f'{E}/{n}.wav')]
    centro = np.mean([emb(y) for y in refs], 0); centro /= np.linalg.norm(centro)
    yo, so = sf.read(f'{E}/original.wav', dtype='float32'); mp3(yo, so, f'{d}/a-original-do-conjunto.mp3')
    item = {'voz': v, 'leitorMLS': r['leitorMLS'], 'genero': r['genero'], 'falanteRapido': spk,
            'originalTexto': open(f'{E}/original.txt', encoding='utf-8').read().strip()}
    pf = glob.glob(f'/tmp/art/prof-v{v}p0/prova-*-48k.wav')
    if pf:
        yp, sp = sf.read(pf[0], dtype='float32'); mp3(yp, sp, f'{d}/b-professor-voxcpm2.mp3'); item['professor'] = medir(yp, sp, PROVA, centro)
    for nome, m in [('c-aluno-celular', aluno), ('d-rapido-atual', base)]:
        z = m.model.generate(torch.tensor(encode(m.normalize(PROVA))), steps=8, guidance=4.0, seed=0, speaker=spk)
        y = m.vae.decode(z.T[None]).float().reshape(-1).detach().numpy()
        mp3(y, 48000, f'{d}/{nome}.mp3'); item[nome] = medir(y, 48000, PROVA, centro)
        ts = []
        for fr in teste:
            z = m.model.generate(torch.tensor(encode(m.normalize(fr))), steps=8, guidance=4.0, seed=0, speaker=spk)
            yy = m.vae.decode(z.T[None]).float().reshape(-1).detach().numpy(); ts.append(medir(yy, 48000, fr, centro))
        item[nome]['teste10'] = {'erroPalavrasMedio': round(float(np.mean([t['erroPalavras'] for t in ts])), 3), 'vozSimMedia': round(float(np.mean([t['vozSim'] for t in ts])), 3)}
    tf = sorted(glob.glob(f'/tmp/art/prof-v{v}p0/teste-*.flac'))
    if tf:
        M = {f['arquivo']: f['texto'] for f in json.load(open(f'/tmp/art/prof-v{v}p0/meta.json'))['frases']}
        ts = [medir(librosa.load(f, sr=16000)[0], 16000, M[os.path.basename(f)[:-5]], centro) for f in tf]
        item.setdefault('professor', {})['teste10'] = {'erroPalavrasMedio': round(float(np.mean([t['erroPalavras'] for t in ts])), 3), 'vozSimMedia': round(float(np.mean([t['vozSim'] for t in ts])), 3)}
    item['vozSimOriginal'] = round(float(emb(librosa.resample(yo, orig_sr=so, target_sr=16000) if so != 16000 else yo) @ centro), 3)
    res['vozes'].append(item); print(json.dumps(item, ensure_ascii=False), flush=True)
    json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)

# tempo no CPU (PyTorch) do aluno, 4 fios e 1 fio
spk0 = ESC[0]['falanteRapido']; vel = {}
for fios in [4, 1]:
    torch.set_num_threads(fios); tt = []
    for _ in range(3):
        t0 = time.time(); z = aluno.model.generate(torch.tensor(encode(aluno.normalize(PROVA))), steps=8, guidance=4.0, seed=0, speaker=spk0)
        y = aluno.vae.decode(z.T[None]).float().reshape(-1); tt.append(time.time() - t0)
    vel[f'pytorch_{fios}fios'] = {'segPorFrase': [round(t, 2) for t in tt], 'segAudio': round(len(y) / 48000, 2)}
res['velocidadePyTorch'] = vel; json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(vel), flush=True)
