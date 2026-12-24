"""Roda uma frase só com onnxruntime (como o app faz) e mede tempo e memória máxima do processo.
Uso: ort_frase.py PASTA_ONNX FALANTE FIOS SAIDA.wav"""
import json, resource, sys, time
import numpy as np, onnxruntime as ort, soundfile as sf
import importlib.util  # só o frontend (sem torch), como no app
_sp = importlib.util.spec_from_file_location('frontend', 'rapido-src/rapido/frontend.py'); _fe = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(_fe)
normalize, encode, VOCAB = _fe.normalize, _fe.encode, _fe.VOCAB
D, spk, fios, saida = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
cfg = json.load(open(f'{D}/rapido.json')); stoi = {c: i for i, c in enumerate(VOCAB)}
so = ort.SessionOptions(); so.intra_op_num_threads = fios; so.inter_op_num_threads = 1
t_abrir = time.time()
o = {n: ort.InferenceSession(f'{D}/{n}.onnx', so, providers=['CPUExecutionProvider']) for n in ['texto', 'condicao', 'velocidade', 'decodificador']}
t_abrir = time.time() - t_abrir
frase = open('vozes/frase-prova.txt', encoding='utf-8').read().strip()
def layout(ids):
    sp = stoi[' ']; txt = ''.join(' ' if i == sp else 'x' for i in ids)
    starts = [i for i, ch in enumerate(txt) if ch != ' ' and (i == 0 or txt[i - 1] == ' ')] or [0]
    b = [0] + starts[1:] + [len(txt)]; cw, ws = [], []
    for w, (a, c) in enumerate(zip(b[:-1], b[1:])): cw += [w] * (c - a); ws += [a] * (c - a)
    return np.array([cw], np.int64), np.array([ws], np.int64)
tempos = []
for rep in range(3):
    t0 = time.time()
    ids = np.array([encode(normalize(frase))], np.int64); cw, ws = layout(ids[0].tolist())
    h, dur = o['texto'].run(None, {'ids': ids})
    W = int(cw.max()) + 1; cnt = np.zeros(W)
    np.add.at(cnt, cw[0], dur[0]); cnt = np.clip(np.round(cnt), 1, 250).astype(np.int64)
    fw = np.repeat(np.arange(W), cnt); st = (np.cumsum(cnt) - cnt)[fw]
    fp = ((np.arange(len(fw)) - st) / cnt[fw]).astype(np.float32)
    cond = o['condicao'].run(None, {'h': h, 'dur': dur, 'cw': cw, 'ws': ws, 'fw': fw[None].astype(np.int64), 'fp': fp[None],
                                    'spk': np.array([spk], np.int64)})[0]
    c2 = np.concatenate([cond, np.zeros_like(cond)]); rng = np.random.default_rng(0)
    x = rng.standard_normal((1, len(fw), 64)).astype(np.float32)
    def v(x, tt):
        r = o['velocidade'].run(None, {'x': np.concatenate([x, x]).astype(np.float32), 'cond': c2, 't': np.full(2, tt, np.float32)})[0]
        return r[1:] + cfg['guia'] * (r[:1] - r[1:])
    ts = np.linspace(0, 1, cfg['passos'] + 1).astype(np.float32)
    for a, b in zip(ts[:-1], ts[1:]): x = x + (b - a) * v(x + (b - a) / 2 * v(x, a), (a + b) / 2)
    lat = x[0] * np.array(cfg['lat_std'], np.float32) + np.array(cfg['lat_mean'], np.float32)
    audio = o['decodificador'].run(None, {'z': lat.T[None].astype(np.float32)})[0].reshape(-1)
    tempos.append(time.time() - t0)
sf.write(saida, audio, 48000)
print(json.dumps({'fios': fios, 'segAbrirModelos': round(t_abrir, 2), 'segPorFrase': [round(t, 2) for t in tempos],
                  'segAudio': round(len(audio) / 48000, 2), 'memoriaMaximaMB': round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)}))
