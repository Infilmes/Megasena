# Amplia o rascunho e põe um grão fino, para o acabamento ter de onde criar textura (poros).
import sys, numpy as np
from PIL import Image
e, s, forca = sys.argv[1], sys.argv[2], float(sys.argv[3])
i = Image.open(e).convert('RGB').resize((768, 1344), Image.LANCZOS); a = np.asarray(i, np.float32); r = np.random.default_rng(7)
g = r.normal(0, forca, a.shape[:2] + (1,)) + r.normal(0, forca * .3, a.shape)
Image.fromarray(np.clip(a + g, 0, 255).astype(np.uint8)).save(s)
