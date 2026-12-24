"""Gera com os pesos int4 do app em N fichas (grade C colunas) usando as partes reescritas por cirurgia.py.
Decodifica com o TAEF1 do app em janelas 36x36 (r576) que se sobrepõem. Mede tempo e memória por parte."""
import gc, json, resource, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from zi import Motor, png
pasta, grande, saida, C, L = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
saida.mkdir(parents=True, exist_ok=True); N = C * L
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))['ingles']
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
m = Grande(pasta); texto = m.texto(PEDIDO); rel = {'grade': [C, L], 'fichas': N, 'casos': []}
def dec(lat):
    g = lat.reshape(L, C, 64); out = np.zeros((L * 16, C * 16, 3), np.float32); peso = np.zeros((L * 16, 1, 1), np.float32)
    inis = [0] if L <= 36 else list(np.linspace(0, L - 36, int(np.ceil((L - 36) / 20)) + 1).round().astype(int))
    for k, y in enumerate(inis):
        jan = g[y:y + 36]; x0 = (36 - C) // 2
        tela = np.pad(jan, ((0, 0), (x0, 36 - C - x0), (0, 0)), mode='reflect')
        rgb = m.usar('dec', tela.reshape(1, 1296, 64), sig='r576')[0][:, x0 * 16:(x0 + C) * 16]
        w = np.ones(576, np.float32)
        if k > 0: a = (inis[k - 1] + 36 - y) * 16; w[:a] = np.linspace(0, 1, a)
        if k < len(inis) - 1: b = (y + 36 - inis[k + 1]) * 16; w[576 - b:] = np.minimum(w[576 - b:], np.linspace(1, 0, b))
        out[y * 16:(y + 36) * 16] += rgb * w[:, None, None]; peso[y * 16:(y + 36) * 16] += w[:, None, None]
    return out / np.maximum(peso, 1e-6)
for passos in (4, 8):
    t = time.time(); lat = m.gerar_n(texto, 0, passos)
    png(dec(lat), saida / f'litert-int4-{C * 16}x{L * 16}-{passos}passos-s0.png')
    rel['casos'].append({'passos': passos, 'segundos': time.time() - t}); print(rel['casos'][-1], flush=True)
rel['picoPorParteBytes'] = m.pico
json.dump(rel, open(saida / f'grande-{C}x{L}.json', 'w'), indent=1); print(rel)
