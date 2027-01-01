# Ampliação final para 4K com Real-ESRGAN General x4v3 (BSD-3-Clause), variando quanto ele alisa (mistura com a versão sem limpeza).
import sys, time, torch, torch.nn as nn, torch.nn.functional as F, numpy as np
from PIL import Image
class R(nn.Module):
    def __init__(s, n=64, c=32, e=4):
        super().__init__(); s.e = e; s.body = nn.ModuleList([nn.Conv2d(3, n, 3, 1, 1), nn.PReLU(n)])
        for _ in range(c): s.body += [nn.Conv2d(n, n, 3, 1, 1), nn.PReLU(n)]
        s.body.append(nn.Conv2d(n, 3 * e * e, 3, 1, 1)); s.up = nn.PixelShuffle(e)
    def forward(s, x):
        o = x
        for m in s.body: o = m(o)
        return s.up(o) + F.interpolate(x, scale_factor=s.e, mode='nearest')
a, b = [torch.load(f, map_location='cpu')['params'] for f in ('limpo.pth', 'cru.pth')]
for nome in sys.argv[1:]:
    i = Image.open(nome + '.png').convert('RGB'); x = torch.from_numpy(np.asarray(i, np.float32) / 255).permute(2, 0, 1)[None]
    for d in (0.0, 0.5, 1.0):
        m = R().eval(); m.load_state_dict({k: d * a[k] + (1 - d) * b[k] for k in a}); t = time.time(); H, W = x.shape[2:]; out = np.zeros((H * 4, W * 4, 3), np.uint8)
        with torch.no_grad():
            for y0 in range(0, H, 192):
                for x0 in range(0, W, 192):
                    y1, x1 = max(0, y0 - 16), max(0, x0 - 16); p = m(x[:, :, y1:min(H, y0 + 208), x1:min(W, x0 + 208)])[0].permute(1, 2, 0).clamp(0, 1).numpy() * 255
                    h, w = min(192, H - y0) * 4, min(192, W - x0) * 4; oy, ox = (y0 - y1) * 4, (x0 - x1) * 4; out[y0 * 4:y0 * 4 + h, x0 * 4:x0 * 4 + w] = p[oy:oy + h, ox:ox + w].round()
        r = Image.fromarray(out).resize((2160, 2160 * H // W), Image.LANCZOS); r.save(f's/{nome}-{int(d * 10)}.jpg', quality=95, subsampling=0); print(nome, d, r.size, round(time.time() - t, 1), 's', flush=True)
