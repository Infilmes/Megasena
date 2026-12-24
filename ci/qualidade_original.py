"""Z-Image-Turbo ORIGINAL (Tongyi-MAI, Apache-2.0, pesos bf16) no CPU do runner, mesmo pedido fictício:
240x416 (o tamanho que o app desenha hoje) e 576x1024, 9 passos, guidance 0, como o ensaio original (EXECUTION.json).
Serve para separar o que é tamanho e o que é quantização int4. Mede tempo e memória."""
import gc, inspect, json, resource, sys, time
from pathlib import Path
import torch
from diffusers import ZImagePipeline
from huggingface_hub import snapshot_download
saida = Path(sys.argv[1]); saida.mkdir(parents=True, exist_ok=True)
tamanhos = [tuple(map(int, t.split('x'))) for t in sys.argv[2].split(',')]
import os
PASSOS = int(os.environ.get('PASSOS', '9')); SEMENTE = int(os.environ.get('SEMENTE', '0'))
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))[__import__('os').environ.get('PEDIDO', 'ingles')]
torch.set_num_threads(4)
p = snapshot_download('Tongyi-MAI/Z-Image-Turbo', allow_patterns=['*.json', '*.txt', 'text_encoder/*', 'tokenizer/*', 'transformer/*', 'vae/*', 'scheduler/*'])
pico = lambda: resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6
rel = {'pedido': PEDIDO, 'casos': []}
pipe = ZImagePipeline.from_pretrained(p, transformer=None, torch_dtype=torch.bfloat16)
print('encode_prompt', inspect.signature(pipe.encode_prompt), flush=True)
print('call', inspect.signature(pipe.__call__), flush=True)
with torch.no_grad():
    r = pipe.encode_prompt(prompt=PEDIDO, device='cpu', do_classifier_free_guidance=False, max_sequence_length=512)
pe = r[0] if isinstance(r, (tuple, list)) else r
rel['memoriaTextoGB'] = pico()
pipe.text_encoder = None; gc.collect()
from diffusers import ZImageTransformer2DModel
pipe.transformer = ZImageTransformer2DModel.from_pretrained(p, subfolder='transformer', torch_dtype=torch.bfloat16, low_cpu_mem_usage=True)
gc.collect()
for w, h in tamanhos:
    t = time.time()
    with torch.no_grad():
        img = pipe(prompt_embeds=pe, height=h, width=w, num_inference_steps=PASSOS, guidance_scale=0.0, generator=torch.Generator('cpu').manual_seed(SEMENTE)).images[0]
    img.save(saida / f'original-bf16-{w}x{h}-{PASSOS}passos-{__import__("os").environ.get("PEDIDO","ingles")}.png')
    rel['casos'].append({'tamanho': [w, h], 'segundos': time.time() - t, 'picoGB': pico()}); print(rel['casos'][-1], flush=True)
    json.dump(rel, open(saida / f'original.json', 'w'), indent=1)
