"""Isolar defeitos (olhos tortos, falhas de pele) e testar alta resolução em mosaico com o motor int4 do app.
1) mesmo ruído (eps.npy) para int4 20x20 (sem remendo de posições) e int4 36x64 (com remendo) -> latentes salvos
   (o job bf16 usa o MESMO ruído e pedido no Z-Image original: diferença = quantização / remendo).
2) mosaico: imagem 576x1024 -> ampliada 2x (Lanczos) -> ladrilhos 576x576 sobrepostos -> enc (TAEF1) -> img2img
   força baixa com o int4 remendado para 1296 fichas -> dec -> junção com rampas -> 1152x2048.
Mede tempo e pico de memória por etapa."""
import json, os, resource, sys, time
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
from zi import Motor, png
orig, d2304, d1296, saida = map(Path, sys.argv[1:5]); saida.mkdir(parents=True, exist_ok=True)
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))[os.environ.get('PEDIDO', 'loira_en')]
SEM, PASSOS, FORCA, PASSOS_H = int(os.environ.get('SEMENTE', '7')), int(os.environ.get('PASSOS', '8')), float(os.environ.get('FORCA', '0.35')), int(os.environ.get('PASSOS_H', '4'))
pico = lambda: resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6
GRANDES = {'cond', 'x0', 'final'} | {f's{k}' for k in range(6)}
class M(Motor):
    dir = None
    def usar(s, nome, *v, sig='serving_default'):
        p = s.pasta
        if nome in GRANDES and s.dir: s.pasta = s.dir
        try: return super().usar(nome, *v, sig=sig)
        finally: s.pasta = p
    def gerar_n(s, texto, eps, passos, partida=None, forca=1.0):
        lv = np.linspace(forca if partida is not None else 1, 0, passos + 1); lv = 3 * lv / (1 + 2 * lv)
        pic = ((1 - lv[0]) * partida + lv[0] * eps).astype(np.float32) if partida is not None else eps
        for now, after in zip(lv[:-1], lv[1:]):
            h, st, last = s.usar('cond', pic, np.array([1 - now]))
            h = np.concatenate([s.usar('x0', h, st[:, :8]), texto], 1)
            for k in range(6): h = s.usar(f's{k}', h, st[:, 8 + k * 20: 28 + k * 20])
            pic = pic + np.float32(now - after) * s.usar('final', h, last)
        return pic
m = M(orig); texto = m.texto(PEDIDO); rel = {'pedido': PEDIDO, 'semente': SEM, 'passos': PASSOS, 'etapas': []}
def etapa(nome, t0): rel['etapas'].append({'etapa': nome, 'segundos': round(time.time() - t0, 1), 'picoGB': round(pico(), 2)}); print(rel['etapas'][-1], flush=True); json.dump(rel, open(saida / 'hires.json', 'w'), indent=1)
def refl(i, n): p = 2 * (n - 1); k = i % p; return k if k < n else p - k
def dec_grade(lat, L, C):  # TAEF1 r576 em janelas 36x36 com rampas (igual ao app)
    g = lat.reshape(L, C, 64); out = np.zeros((L * 16, C * 16, 3), np.float32); w = np.zeros((L * 16, C * 16, 1), np.float32)
    ys = [0] if L <= 36 else list(np.linspace(0, L - 36, int(np.ceil((L - 36) / 20)) + 1).round().astype(int))
    xs = [0] if C <= 36 else list(np.linspace(0, C - 36, int(np.ceil((C - 36) / 20)) + 1).round().astype(int))
    for oy in ys:
        for ox in xs:
            jan = g[[refl(oy + y, L) for y in range(36)]][:, [refl(ox + x, C) for x in range(36)]]
            rgb = m.usar('dec', jan.reshape(1, 1296, 64), sig='r576')[0]
            hh, ww = min(36, L) * 16, min(36, C) * 16
            r = rgb[:hh, :ww]; py = np.minimum(np.arange(hh) + 1, hh - np.arange(hh)).clip(1, 128)[:, None, None]; px = np.minimum(np.arange(ww) + 1, ww - np.arange(ww)).clip(1, 128)[None, :, None]
            out[oy * 16:oy * 16 + hh, ox * 16:ox * 16 + ww] += r * py * px; w[oy * 16:oy * 16 + hh, ox * 16:ox * 16 + ww] += py * px
    return out / w
# 1) mesmo ruído: 20x20 (sem remendo) e 36x64 (remendo)
eps = np.random.default_rng(SEM).standard_normal((1, 2304, 64)).astype(np.float32); np.save(saida / 'eps-2304.npy', eps)
t = time.time(); m.dir = None; lat = m.gerar_n(texto, eps[:, :400], PASSOS); np.save(saida / 'lat-20x20.npy', lat)
png(m.usar('dec', lat, sig='r320')[0], saida / 'int4-320x320-taef1.png'); etapa('int4 320x320 sem remendo', t)
t = time.time(); m.dir = d2304; lat = m.gerar_n(texto, eps, PASSOS); np.save(saida / 'lat-36x64.npy', lat)
base = np.clip(dec_grade(lat, 64, 36), 0, 1); png(base, saida / 'int4-576x1024-taef1.png'); etapa('int4 576x1024 remendo', t)
# 2) mosaico 2x
t = time.time(); m.dir = d1296
up = np.asarray(Image.fromarray((base * 255).round().astype(np.uint8)).resize((1152, 2048), Image.LANCZOS), np.float32) / 255
H, W, T = 2048, 1152, 576; ys = [0, 368, 736, 1104, 1472]; xs = [0, 288, 576]
out = np.zeros((H, W, 3), np.float32); wt = np.zeros((H, W, 1), np.float32)
rampa = np.minimum(np.arange(T) + 1, T - np.arange(T)).clip(1, 96).astype(np.float32)
for i, y in enumerate(ys):
    for j, x in enumerate(xs):
        tile = up[y:y + T, x:x + T]
        lt = m.usar('enc', tile[None].astype(np.float32))  # [1,1296,64]
        e2 = np.random.default_rng(1000 + SEM * 31 + i * 7 + j).standard_normal((1, 1296, 64)).astype(np.float32)
        r = m.gerar_n(texto, e2, PASSOS_H, partida=lt, forca=FORCA)
        rgb = m.usar('dec', r, sig='r576')[0]
        wy = rampa.copy(); wx = rampa.copy()
        if i == 0: wy[:T // 2] = 96
        if i == len(ys) - 1: wy[T // 2:] = 96
        if j == 0: wx[:T // 2] = 96
        if j == len(xs) - 1: wx[T // 2:] = 96
        ww = (wy[:, None] * wx[None, :])[..., None]
        out[y:y + T, x:x + T] += rgb * ww; wt[y:y + T, x:x + T] += ww
        print('ladrilho', i, j, round(time.time() - t), flush=True)
png(np.clip(out / wt, 0, 1), saida / f'int4-1152x2048-mosaico-forca{int(FORCA * 100)}.png'); png(up, saida / 'lanczos-1152x2048.png')
etapa(f'mosaico 15 ladrilhos 576x576, força {FORCA}, {PASSOS_H} passos', t)
