"""Hipótese: aumentar a resolução REUTILIZANDO os mesmos pesos int4 (GPTQ) do app. O grafo LiteRT só tem 400 fichas
porque as formas e as constantes de forma foram fixadas na exportação; os pesos não dependem do número de fichas.
Reescreve formas 400->N e 560->N+160 (tensores, constantes int32/int64 de forma) e as tabelas de posição (RoPE) para
uma grade de C colunas. Relata tudo o que trocou; constantes grandes suspeitas (ex. máscara 560x560) são listadas."""
import json, sys
from pathlib import Path
import numpy as np
from tensorflow.lite.tools import flatbuffer_utils as fu
sys.path.insert(0, str(Path(__file__).parent))
from sonda_rope import angulos

src, dst, N, C = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
MAPA = {400: N, 560: N + 160}
def pos(n):
    i = np.arange(N); img = np.stack([np.full_like(i, 161), i // C, i % C], 1)
    if n == N: return img
    t = np.arange(160); return np.concatenate([img, np.stack([1 + t, 0 * t, 0 * t], 1)])
m = fu.read_model(str(src))
raw = src.read_bytes()
for b in m.buffers:  # dados guardados depois do flatbuffer (offset/size): trazer para dentro
    off, tam = int(getattr(b, 'offset', 0) or 0), int(getattr(b, 'size', 0) or 0)
    if (b.data is None or not len(b.data)) and off > 1 and tam:
        b.data = np.frombuffer(raw[off:off + tam], np.uint8); b.offset = 0; b.size = 0
del raw
rel = {'formas': 0, 'constantes': [], 'rope': [], 'suspeitas': []}
for sg in m.subgraphs:
    usados = {}
    for t in sg.tensors:
        for campo in ('shape', 'shapeSignature'):
            v = getattr(t, campo)
            if v is not None and len(v) and any(int(x) in MAPA for x in v):
                setattr(t, campo, np.array([MAPA.get(int(x), int(x)) for x in v], np.int32)); rel['formas'] += 1
        b = m.buffers[t.buffer]
        if b.data is None or not len(b.data): continue
        dados = np.asarray(b.data, np.uint8)
        nome = t.name.decode() if isinstance(t.name, bytes) else str(t.name)
        if t.type in (2, 4) and dados.size <= 64:  # INT32 / INT64 pequenos: formas, inícios e tamanhos
            dt = np.int32 if t.type == 2 else np.int64
            v = dados.view(dt)
            if any(int(x) in MAPA for x in v):
                novo = np.array([MAPA.get(int(x), int(x)) for x in v], dt)
                rel['constantes'].append({'tensor': nome, 'antes': v.tolist(), 'depois': novo.tolist()})
                b.data = np.frombuffer(novo.tobytes(), np.uint8)
        elif t.type == 0 and dados.size in (400 * 64 * 4, 560 * 64 * 4) and t.buffer not in usados:
            n = dados.size // 256; v = dados.view(np.float32).reshape(n, 64)
            A0 = angulos(np.concatenate([np.stack([np.full(400, 161), np.arange(400) // 20, np.arange(400) % 20], 1)] + ([np.stack([1 + np.arange(160), np.zeros(160, int), np.zeros(160, int)], 1)] if n == 560 else [])))
            tipo = 'sin' if np.abs(np.sin(A0) - v).max() < 1e-5 else 'cos' if np.abs(np.cos(A0) - v).max() < 1e-5 else None
            if tipo:
                A = angulos(pos(N if n == 400 else N + 160))
                b.data = np.frombuffer((np.sin(A) if tipo == 'sin' else np.cos(A)).astype(np.float32).tobytes(), np.uint8)
                usados[t.buffer] = 1; rel['rope'].append({'tensor': nome, 'tipo': tipo, 'n': n})
        elif t.type == 0 and dados.size >= 400 * 400 * 4 and dados.size % (400 * 4) == 0 and dados.size < 50_000_000:
            rel['suspeitas'].append({'tensor': nome, 'bytes': int(dados.size), 'forma': list(map(int, t.shape))})
fu.write_model(m, str(dst))
print(json.dumps({k: (v if k != 'constantes' else v[:12]) for k, v in rel.items()}, indent=1))
json.dump(rel, open(str(dst) + '.json', 'w'), indent=1)
