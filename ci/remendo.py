"""Remendo NO LUGAR (para o app aplicar no próprio aparelho, sem novo download): no arquivo original de cada parte,
troca os valores 400->N e 560->N+160 nas formas dos tensores e nas constantes int32 de forma (mesmo tamanho, mesmo
lugar) e aponta as duas tabelas de posição (seno, cosseno) para dados novos acrescentados no FIM do arquivo
(campos uint64 offset/size do Buffer). Reversível: voltar os valores e cortar o fim devolve o arquivo original.
Saída: remendo-<parte>.json com posições absolutas no arquivo original."""
import json, struct, sys
from pathlib import Path
import numpy as np
import tflite
sys.path.insert(0, str(Path(__file__).parent))
from sonda_rope import angulos

def grade_pos(n, N, C):
    i = np.arange(N); img = np.stack([np.full_like(i, 161), i // C, i % C], 1)
    if n == N: return img
    t = np.arange(160); return np.concatenate([img, np.stack([1 + t, 0 * t, 0 * t], 1)])

def achar(raw, N):
    MAPA = {400: N, 560: N + 160}
    m = tflite.Model.GetRootAsModel(raw, 0)
    ed, rope = {}, []
    def buf_ext(bi):
        b = m.Buffers(bi); o4, o6, o8 = b._tab.Offset(4), b._tab.Offset(6), b._tab.Offset(8)
        if o4 and b._tab.VectorLen(o4):  # dados dentro do flatbuffer
            return b._tab.Vector(o4), b._tab.VectorLen(o4), None, None
        if not o6: return None
        off = struct.unpack_from('<Q', raw, b._tab.Pos + o6)[0]; tam = struct.unpack_from('<Q', raw, b._tab.Pos + o8)[0] if o8 else 0
        return off, tam, b._tab.Pos + o6, (b._tab.Pos + o8) if o8 else None
    A20 = {400: angulos(grade_pos(400, 400, 20)), 560: angulos(grade_pos(560, 400, 20))}
    vistos = set()
    for g in range(m.SubgraphsLength()):
        sg = m.Subgraphs(g)
        for j in range(sg.TensorsLength()):
            t = sg.Tensors(j)
            for slot in (4, 18):  # shape, shape_signature
                o = t._tab.Offset(slot)
                if not o: continue
                ini, n = t._tab.Vector(o), t._tab.VectorLen(o)
                for k in range(n):
                    p = ini + 4 * k; v = struct.unpack_from('<i', raw, p)[0]
                    if v in MAPA: ed[p] = (v, MAPA[v])
            e = buf_ext(t.Buffer())
            if not e or t.Buffer() in vistos: continue
            off, tam, pos_off, pos_tam = e
            if t.Type() == 2 and 0 < tam <= 256:
                v = np.frombuffer(raw, np.int32, tam // 4, off)
                for k, x in enumerate(v):
                    if int(x) in MAPA: ed[off + 4 * k] = (int(x), MAPA[int(x)])
                vistos.add(t.Buffer())
            elif t.Type() == 0 and tam in (400 * 256, 560 * 256) and pos_off is not None:
                n = tam // 256; v = np.frombuffer(raw, np.float32, n * 64, off).reshape(n, 64)
                tipo = 'sin' if np.abs(np.sin(A20[n]) - v).max() < 1e-5 else 'cos' if np.abs(np.cos(A20[n]) - v).max() < 1e-5 else None
                if tipo: rope.append({'tipo': tipo, 'n': n, 'campoOffset': pos_off, 'campoSize': pos_tam, 'offsetOriginal': off, 'sizeOriginal': tam}); vistos.add(t.Buffer())
    return {'edicoes': sorted([p, a, b] for p, (a, b) in ed.items()), 'rope': rope, 'tamanhoOriginal': len(raw)}

def aplicar(raw, r, N, C):
    b = bytearray(raw)
    for p, a, novo in r['edicoes']:
        assert struct.unpack_from('<i', b, p)[0] == a; struct.pack_into('<i', b, p, novo)
    for x in sorted(r['rope'], key=lambda x: x['tipo'] != 'sin'):
        n = N if x['n'] == 400 else N + 160
        A = angulos(grade_pos(n, N, C)); dados = (np.sin(A) if x['tipo'] == 'sin' else np.cos(A)).astype(np.float32).tobytes()
        b += b'\0' * ((-len(b)) % 64); off = len(b); b += dados
        struct.pack_into('<Q', b, x['campoOffset'], off); struct.pack_into('<Q', b, x['campoSize'], len(dados))
    return bytes(b)

if __name__ == '__main__':
    src, dst, saida, N, C = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
    raw = src.read_bytes(); r = achar(raw, N)
    json.dump(r, open(saida / f'remendo-{src.stem}.json', 'w'))
    dst.write_bytes(aplicar(raw, r, N, C))
    print(src.stem, 'edições', len(r['edicoes']), 'rope', [(x['tipo'], x['n']) for x in r['rope']], flush=True)
