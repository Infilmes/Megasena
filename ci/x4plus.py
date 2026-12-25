"""Real-ESRGAN x4plus (BSD-3-Clause, xinntao) em PyTorch, arquitetura RRDBNet escrita aqui (23 blocos, 64 canais),
pesos oficiais RealESRGAN_x4plus.pth da release v0.1.0. Aplica na imagem 576x1024 do int4 (VAE completo) -> 2304x4096."""
import sys, time, resource, urllib.request, hashlib
from pathlib import Path
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image
class RDB(nn.Module):
    def __init__(s, nf=64, gc=32):
        super().__init__()
        for i in range(5): setattr(s, f'conv{i + 1}', nn.Conv2d(nf + i * gc, gc if i < 4 else nf, 3, 1, 1))
    def forward(s, x):
        f = [x]
        for i, c in enumerate([s.conv1, s.conv2, s.conv3, s.conv4, s.conv5]):
            y = c(torch.cat(f, 1))
            if i < 4: y = F.leaky_relu(y, 0.2); f.append(y)
        return y * 0.2 + x
class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1, s.rdb2, s.rdb3 = RDB(), RDB(), RDB()
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * 0.2 + x
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.conv_first = nn.Conv2d(3, 64, 3, 1, 1); s.body = nn.Sequential(*[RRDB() for _ in range(23)])
        s.conv_body = nn.Conv2d(64, 64, 3, 1, 1); s.conv_up1 = nn.Conv2d(64, 64, 3, 1, 1); s.conv_up2 = nn.Conv2d(64, 64, 3, 1, 1)
        s.conv_hr = nn.Conv2d(64, 64, 3, 1, 1); s.conv_last = nn.Conv2d(64, 3, 3, 1, 1)
    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f)); a = lambda t: F.leaky_relu(t, 0.2)
        f = a(s.conv_up1(F.interpolate(f, scale_factor=2, mode='nearest'))); f = a(s.conv_up2(F.interpolate(f, scale_factor=2, mode='nearest')))
        return s.conv_last(a(s.conv_hr(f)))
url = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth'
b = urllib.request.urlopen(url).read(); print('pesos', len(b), hashlib.sha256(b).hexdigest())
Path('/tmp/x4.pth').write_bytes(b); sd = torch.load('/tmp/x4.pth', map_location='cpu', weights_only=True); sd = sd.get('params_ema', sd)
n = Net(); n.load_state_dict(sd, strict=True); n.eval(); torch.set_num_threads(4)
for k in sd: assert k in n.state_dict(), k
ent, sai = sys.argv[1], sys.argv[2]
x = torch.from_numpy(np.asarray(Image.open(ent).convert('RGB'), np.float32) / 255).permute(2, 0, 1)[None]
t = time.time(); out = torch.zeros(1, 3, x.shape[2] * 4, x.shape[3] * 4); T, M = 192, 16
with torch.no_grad():
    for y in range(0, x.shape[2], T):
        for xx in range(0, x.shape[3], T):
            y0, x0 = max(0, y - M), max(0, xx - M); y1, x1 = min(x.shape[2], y + T + M), min(x.shape[3], xx + T + M)
            r = n(x[:, :, y0:y1, x0:x1])
            out[:, :, y * 4:min(x.shape[2], y + T) * 4, xx * 4:min(x.shape[3], xx + T) * 4] = r[:, :, (y - y0) * 4:(y - y0 + min(T, x.shape[2] - y)) * 4, (xx - x0) * 4:(xx - x0 + min(T, x.shape[3] - xx)) * 4]
Image.fromarray((out[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)).save(sai)
print('x4plus', round(time.time() - t, 1), 's pico', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6, 'GB')
