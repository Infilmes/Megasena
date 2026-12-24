"""Sonda: acha nas partes x0 e s0..s5 (Z-Image Turbo LiteRT 4 bits, Apache-2.0) as tabelas de posição (RoPE)
da grade 20x20 e devolve onde estão no arquivo (deslocamento em bytes, formato), conferindo valor por valor
com a fórmula do Z-Image (eixos 32/48/48, theta 256). Saída: saida/rope.json."""
import json, sys
from pathlib import Path
import numpy as np
import tflite

EIXOS, THETA = (32, 48, 48), 256.0

def angulos(pos):
    cols = []
    for i, d in enumerate(EIXOS):
        f = 1.0 / (THETA ** (np.arange(0, d, 2, dtype=np.float64)[: d // 2] / d))
        cols.append(np.outer(pos[:, i].astype(np.float64), f))
    return np.concatenate(cols, 1).astype(np.float32)  # [N,64]

def pos_img(T, lado=20, colunas=True):
    i = np.arange(lado * lado)
    h, w = (i // lado, i % lado) if colunas else (i % lado, i // lado)
    return np.stack([np.full_like(i, T), h, w], 1)

def pos_txt(t0, n=160):
    i = np.arange(n); return np.stack([t0 + i, 0 * i, 0 * i], 1)

def variantes(A):
    c, s = np.cos(A), np.sin(A)
    base = {'cos': c, 'sin': s, 'menos_sin': -s, 'angulo': A}
    out = {}
    for k, v in base.items():
        out[k + '/plano'] = v.ravel()
        out[k + '/intercalado'] = np.repeat(v, 2, axis=1).ravel()
        out[k + '/dobrado'] = np.concatenate([v, v], 1).ravel()
    out['cos_sin/pares'] = np.stack([c, s], 2).ravel()
    out['cos_sin/metades'] = np.concatenate([c.ravel(), s.ravel()])
    return out

def buffers(dados):
    m = tflite.Model.GetRootAsModel(dados, 0)
    usos = {}
    for g in range(m.SubgraphsLength()):
        sg = m.Subgraphs(g)
        for j in range(sg.TensorsLength()):
            t = sg.Tensors(j)
            usos.setdefault(t.Buffer(), []).append({'sub': g, 'nome': t.Name().decode(), 'forma': t.ShapeAsNumpy().tolist() if t.ShapeLength() else [], 'tipo': t.Type()})
    for b in range(m.BuffersLength()):
        buf = m.Buffers(b)
        o = buf._tab.Offset(4)
        if o:
            ini, n = buf._tab.Vector(o), buf._tab.VectorLen(o)
        else:
            o6, o8 = buf._tab.Offset(6), buf._tab.Offset(8)
            if not o6: continue
            import flatbuffers
            ini = buf._tab.Get(flatbuffers.number_types.Uint64Flags, o6 + buf._tab.Pos)
            n = buf._tab.Get(flatbuffers.number_types.Uint64Flags, o8 + buf._tab.Pos) if o8 else 0
        if n: yield b, int(ini), int(n), usos.get(b, [])

if __name__ == '__main__':
    pasta = Path(sys.argv[1]); saida = Path(sys.argv[2]); saida.mkdir(exist_ok=True, parents=True)
    TIPOS = {0: np.float32, 1: np.float16}
    rel = {}
    for nome in ['x0'] + [f's{k}' for k in range(6)] + ['text2']:
        dados = open(pasta / f'{nome}.tflite', 'rb').read()
        N = 400 if nome == 'x0' else 160 if nome == 'text2' else 560
        achados, suspeitos = [], []
        for b, ini, n, usos in buffers(dados):
            tipos = {u['tipo'] for u in usos}
            if not tipos & {0, 1}: continue
            dt = np.float16 if 1 in tipos and 0 not in tipos else np.float32
            k = n // np.dtype(dt).itemsize
            if k % N or k > N * 256 or k < N * 16: continue
            v = np.frombuffer(dados, dt, k, ini).astype(np.float32)
            info = {'buffer': b, 'deslocamento': ini, 'bytes': n, 'tipo': np.dtype(dt).name, 'usos': usos[:3], 'min': float(v.min()), 'max': float(v.max())}
            melhor = None
            # descobre T (posição temporal das fichas de imagem) e t0 (primeira ficha de texto) por força bruta
            for T in [0, 1, 2, 159, 160, 161, 162, 192, 193, 400, 401, 560, 561]:
                for t0 in ([0] if nome == 'x0' else [0, 1, 160, 161, 401]):
                    for ordem in (['img'] if nome == 'x0' else ['txt'] if nome == 'text2' else ['img_txt', 'txt_img']):
                        if nome == 'text2':
                            if T: break
                            P = pos_txt(t0)
                        elif nome == 'x0': P = pos_img(T)
                        else:
                            a, t = pos_img(T), pos_txt(t0)
                            P = np.concatenate([a, t]) if ordem == 'img_txt' else np.concatenate([t, a])
                        if len(P) != N: continue
                        A = angulos(P)
                        for lay, esperado in variantes(A).items():
                            if esperado.size != v.size: continue
                            d = float(np.max(np.abs(esperado - v)))
                            if melhor is None or d < melhor['dif']:
                                melhor = {'dif': d, 'layout': lay, 'T': T, 't0': t0, 'ordem': ordem}
                        if nome == 'text2': break
            info['melhor'] = melhor
            (achados if melhor and melhor['dif'] < 2e-3 else suspeitos).append(info)
            if not (melhor and melhor['dif'] < 2e-3) and nome in ('x0', 's0') and v.min() >= -1.0001 and v.max() <= 1.0001:
                np.save(saida / f'suspeito-{nome}-{b}.npy', v)
            print(nome, b, ini, n, info['min'], info['max'], melhor, flush=True)
        rel[nome] = {'N': N, 'achados': achados, 'suspeitos': suspeitos[:40]}
        del dados
    json.dump(rel, open(saida / 'rope.json', 'w'), indent=1)
    print(json.dumps({k: [(a['buffer'], a['deslocamento'], a['melhor']) for a in v['achados']] for k, v in rel.items()}, indent=1))
