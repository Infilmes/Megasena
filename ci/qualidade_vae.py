"""Decodifica os MESMOS latentes do int4 com o VAE completo do Z-Image (Tongyi-MAI/Z-Image-Turbo/vae, Apache-2.0),
nas duas ordens possíveis de canal das fichas, e escolhe a que confere com o TAEF1 (mesma imagem, mais nítida)."""
import json, sys, glob
from pathlib import Path
import numpy as np, torch
from PIL import Image
from diffusers import AutoencoderKL
from huggingface_hub import snapshot_download
saida = Path(sys.argv[1]); LIN, COL = 26, 15
vp = snapshot_download('Tongyi-MAI/Z-Image-Turbo', allow_patterns=['vae/*'])
vae = AutoencoderKL.from_pretrained(vp, subfolder='vae', torch_dtype=torch.float32).eval()
sf, sh = vae.config.scaling_factor, vae.config.shift_factor
rel = {'scaling': sf, 'shift': sh, 'casos': []}
for f in sorted(glob.glob(str(saida / 'litert-*.npy'))):
    lat = np.load(f).reshape(-1, 64)[: LIN * COL].reshape(LIN, COL, 64)
    ref = np.asarray(Image.open(f.replace('.npy', '-taef1.png')), np.float32) / 255
    melhor = None
    for ordem in ('ph_pw_c', 'c_ph_pw'):
        g = lat.reshape(LIN, COL, 2, 2, 16) if ordem == 'ph_pw_c' else lat.reshape(LIN, COL, 16, 2, 2).transpose(0, 1, 3, 4, 2)
        z = g.transpose(4, 0, 2, 1, 3).reshape(16, LIN * 2, COL * 2)
        with torch.no_grad():
            img = vae.decode(torch.from_numpy(np.ascontiguousarray(z))[None] / sf + sh).sample[0]
        rgb = ((img.clamp(-1, 1) + 1) / 2).permute(1, 2, 0).numpy()
        psnr = float(10 * np.log10(1 / max(1e-12, np.mean((rgb - ref) ** 2))))
        if melhor is None or psnr > melhor[0]: melhor = (psnr, ordem, rgb)
    Image.fromarray((melhor[2] * 255).round().astype(np.uint8)).save(f.replace('.npy', '-vae-completo.png'))
    rel['casos'].append({'arquivo': Path(f).name, 'ordem': melhor[1], 'psnr_vs_taef1': melhor[0]}); print(rel['casos'][-1], flush=True)
json.dump(rel, open(saida / 'vae.json', 'w'), indent=1)
