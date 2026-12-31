# Amplia o rascunho e põe, só na pele, manchinhas do tamanho de poro (suaves, sem cor), para o acabamento criar textura.
import sys, numpy as np
from PIL import Image, ImageFilter
e, s, forca, raio = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
i = Image.open(e).convert('RGB').resize((768, 1344), Image.LANCZOS); a = np.asarray(i, np.float32); r = np.random.default_rng(7)
y, cb, cr = [np.asarray(c, np.float32) for c in i.convert('YCbCr').split()]
m = ((cr > 135) & (cr < 180) & (cb > 85) & (cb < 128) & (y > 50)).astype(np.uint8) * 255
m = np.asarray(Image.fromarray(m).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(4)), np.float32) / 255
def borra(x):
    f = np.exp(-np.arange(-4, 5) ** 2 / (2 * raio * raio)); f /= f.sum()
    x = np.apply_along_axis(lambda v: np.convolve(v, f, 'same'), 0, x); return np.apply_along_axis(lambda v: np.convolve(v, f, 'same'), 1, x)
g = borra(r.normal(0, 1, y.shape)); g /= g.std()
# Poro é mais escuro que a pele em volta: puxa um pouco para baixo.
g = np.where(g < 0, g * 1.3, g * .7) * forca * m
Image.fromarray(np.clip(a + g[..., None], 0, 255).astype(np.uint8)).save(s)
