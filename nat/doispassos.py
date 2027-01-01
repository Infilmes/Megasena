import os, shutil, hashlib, sys
from huggingface_hub import HfApi, hf_hub_download as d
a=HfApi(); o='m'; os.makedirs(o+'/lora',exist_ok=True); achou=None
for r in ['unsloth/Z-Image-GGUF','OleGatoR1/Z-Image-GGUF','jayn7/Z-Image-GGUF','leejet/Z-Image-GGUF']:
    try: i=a.model_info(r)
    except Exception as e: print('sem',r,type(e).__name__); continue
    fs=[s.rfilename for s in i.siblings if s.rfilename.endswith('.gguf')]
    print(r,i.sha,(i.card_data or {}).get('license') if i.card_data else None,fs)
    q=[f for k in ('q4_0','q4_k_m','q4_k_s','q4_k') for f in fs if k in f.lower()]
    if q and not achou: achou=(r,i.sha,q[0])
if not achou: sys.exit('nenhum Z-Image base em 4 bits')
def pega(r,v,c,n):
    p=d(r,c,revision=v,local_dir=o+'/hf'); h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1<<24),b''): h.update(b)
    print('ARQ',r,v,c,os.path.getsize(p),h.hexdigest()); shutil.move(p,o+'/'+n)
pega(*achou,'base.gguf')
r='alibaba-pai/Z-Image-Fun-Lora-Distill'; i=a.model_info(r); print(r,i.sha,i.card_data.get('license'))
pega(r,i.sha,'Z-Image-Fun-Lora-Distill-2-Steps-2603-ComfyUI.safetensors','lora/dois.safetensors')
