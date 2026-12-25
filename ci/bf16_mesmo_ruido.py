"""Z-Image-Turbo ORIGINAL bf16 com o MESMO ruído (eps-2304.npy do job int4) e pedido: 320x320 e 576x1024, 8 passos.
O ruído do int4 (fichas [N,64] em ordem ph,pw,c) vira o latente [16, 2L, 2C] do diffusers."""
import gc, json, os, resource, sys, time
from pathlib import Path
import numpy as np, torch
from diffusers import ZImagePipeline, ZImageTransformer2DModel
from huggingface_hub import snapshot_download
eps_arq, saida = Path(sys.argv[1]), Path(sys.argv[2]); saida.mkdir(parents=True, exist_ok=True)
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))[os.environ.get('PEDIDO', 'loira_en')]
PASSOS = int(os.environ.get('PASSOS', '8')); torch.set_num_threads(4)
p = snapshot_download('Tongyi-MAI/Z-Image-Turbo', allow_patterns=['*.json', '*.txt', 'text_encoder/*', 'tokenizer/*', 'transformer/*', 'vae/*', 'scheduler/*'])
pipe = ZImagePipeline.from_pretrained(p, transformer=None, torch_dtype=torch.bfloat16)
with torch.no_grad(): r = pipe.encode_prompt(prompt=PEDIDO, device='cpu', do_classifier_free_guidance=False, max_sequence_length=512)
pe = r[0] if isinstance(r, (tuple, list)) else r
pipe.text_encoder = None; gc.collect()
pipe.transformer = ZImageTransformer2DModel.from_pretrained(p, subfolder='transformer', torch_dtype=torch.bfloat16, low_cpu_mem_usage=True)
eps = np.load(eps_arq)[0]; rel = {'casos': []}
for (L, C) in [(20, 20), (64, 36)]:
    g = eps[:L * C].reshape(L, C, 2, 2, 16); z = torch.from_numpy(np.ascontiguousarray(g.transpose(4, 0, 2, 1, 3).reshape(16, 2 * L, 2 * C)))[None].to(torch.bfloat16)
    t = time.time()
    with torch.no_grad(): img = pipe(prompt_embeds=pe, height=L * 16, width=C * 16, num_inference_steps=PASSOS, guidance_scale=0.0, latents=z).images[0]
    img.save(saida / f'bf16-{C * 16}x{L * 16}-mesmo-ruido.png')
    rel['casos'].append({'tamanho': [C * 16, L * 16], 'segundos': time.time() - t, 'picoGB': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6}); print(rel['casos'][-1], flush=True)
    json.dump(rel, open(saida / 'bf16.json', 'w'), indent=1)
