"""Decodifica latentes da grade C x L (lat-*.npy) com o VAE completo do Z-Image (ordem de canal ph,pw,c conferida antes)."""
import glob, sys
from pathlib import Path
import numpy as np, torch
from PIL import Image
from diffusers import AutoencoderKL
from huggingface_hub import snapshot_download
saida, C, L = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
vae = AutoencoderKL.from_pretrained(snapshot_download('Tongyi-MAI/Z-Image-Turbo', allow_patterns=['vae/*']), subfolder='vae', torch_dtype=torch.float32).eval()
for f in glob.glob(str(saida / 'lat-*.npy')):
    g = np.load(f).reshape(-1, 64)[: C * L].reshape(L, C, 2, 2, 16)
    z = torch.from_numpy(np.ascontiguousarray(g.transpose(4, 0, 2, 1, 3).reshape(16, L * 2, C * 2)))[None]
    with torch.no_grad(): img = vae.decode(z / vae.config.scaling_factor + vae.config.shift_factor).sample[0]
    Image.fromarray((((img.clamp(-1, 1) + 1) / 2).permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)).save(f.replace('.npy', '-vae-completo.png'))
    print('ok', f, flush=True)
