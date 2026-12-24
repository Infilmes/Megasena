"""Gera com os pesos int4 do app em N fichas (grade C colunas) usando as partes reescritas por cirurgia.py.
Decodifica com o TAEF1 do app em janelas 36x36 (r576) que se sobrepõem. Mede tempo e memória por parte."""
import gc, json, resource, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from zi import Motor, png
pasta, grande, saida, C, L = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
saida.mkdir(parents=True, exist_ok=True); N = C * L
import os
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))[os.environ.get('PEDIDO', 'ingles')]
PASSOS = [int(x) for x in os.environ.get('PASSOS', '4').split(',')]
SEMENTE = int(os.environ.get('SEMENTE', '0'))
rss = lambda: int(open('/proc/self/status').read().split('VmRSS:')[1].split()[0]) * 1024
class Grande(Motor):
    pico = {}
    def usar(s, nome, *v, sig='serving_default'):
        p = s.pasta
        if nome in ('cond', 'x0', 'final') or nome.startswith('s') and nome[1:].isdigit(): s.pasta = grande
        try: return super().usar(nome, *v, sig=sig)
        finally: s.pasta = p; s.pico[nome] = max(s.pico.get(nome, 0), resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024)
    def gerar_n(s, texto, semente, passos):
        eps = np.random.default_rng(semente).standard_normal((1, N, 64)).astype(np.float32)
        lv = np.linspace(1, 0, passos + 1); lv = 3 * lv / (1 + 2 * lv); pic = eps
        for now, after in zip(lv[:-1], lv[1:]):
            h, st, last = s.usar('cond', pic, np.array([1 - now]))
            h = np.concatenate([s.usar('x0', h, st[:, :8]), texto], 1)
            for k in range(6): h = s.usar(f's{k}', h, st[:, 8 + k * 20: 28 + k * 20])
            pic = pic + np.float32(now - after) * s.usar('final', h, last)
        return pic
m = Grande(pasta); texto = m.texto(PEDIDO); ids = m.q.encode(PEDIDO).ids
rel = {'grade': [C, L], 'fichas': N, 'pedido': PEDIDO, 'fichasDoPedido': len(ids), 'cabem': 160 - 9, 'casos': []}
def janelas(n):
    if n <= 36: return [-((36 - n) // 2)]
    k = int(np.ceil((n - 36) / 20)) + 1
    return [int(round(i * (n - 36) / (k - 1))) for i in range(k)]
def pesos(n, inis):
    P = n * 16; out = []
    for i, s0 in enumerate(inis):
        w = np.ones(P, np.float32); p = np.arange(P) + 0.5
        if i > 0: a, b = s0 * 16, (inis[i - 1] + 36) * 16; w *= np.clip((p - a) / max(1, b - a), 0, 1)
        if i < len(inis) - 1: a, b = inis[i + 1] * 16, (s0 + 36) * 16; w *= 1 - np.clip((p - a) / max(1, b - a), 0, 1)
        out.append(w)
    return out
def refl(i, n):
    p = 2 * (n - 1); k = i % p; return k if k < n else p - k
def dec(lat):
    g = lat.reshape(L, C, 64); out = np.zeros((L * 16, C * 16, 3), np.float32)
    jy, jx = janelas(L), janelas(C); py, px = pesos(L, jy), pesos(C, jx)
    for a, oy in enumerate(jy):
        for b, ox in enumerate(jx):
            ys = [refl(oy + y, L) for y in range(36)]; xs = [refl(ox + x, C) for x in range(36)]
            rgb = m.usar('dec', g[ys][:, xs].reshape(1, 1296, 64), sig='r576')[0]
            for yy in range(L * 16):
                sy = yy - oy * 16
                if 0 <= sy < 576 and py[a][yy] > 0:
                    x0, x1 = max(0, ox * 16), min(C * 16, ox * 16 + 576)
                    out[yy, x0:x1] += py[a][yy] * px[b][x0:x1, None] * rgb[sy, x0 - ox * 16:x1 - ox * 16]
    return out
for passos in PASSOS:
    t = time.time(); lat = m.gerar_n(texto, SEMENTE, passos); np.save(saida / f'lat-{C}x{L}-{passos}.npy', lat)
    png(dec(lat), saida / f'litert-int4-{C * 16}x{L * 16}-{passos}passos-s0.png')
    rel['casos'].append({'passos': passos, 'segundos': time.time() - t}); print(rel['casos'][-1], flush=True)
rel['picoPorParteBytes'] = m.pico
json.dump(rel, open(saida / f'grande-{C}x{L}.json', 'w'), indent=1); print(rel)
