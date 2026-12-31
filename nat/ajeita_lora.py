# Poe os nomes do ajuste (LoRA) no formato que o motor reconhece.
import re,sys,collections
from safetensors.torch import load_file,save_file
p=sys.argv[1]; d=load_file(p); print('ANTES',len(d),[(k,tuple(v.shape)) for k,v in list(d.items())[:8]])
s={}
for k,v in d.items():
    n=re.sub(r'^(base_model\.model\.|model\.diffusion_model\.|diffusion_model\.|transformer\.|unet\.|pipe\.dit\.|dit\.)+','',k)
    n=n.replace('.lora_A.default.','.lora_A.').replace('.lora_B.default.','.lora_B.')
    for a,b in (('.lora_down.','.lora_A.'),('.lora_up.','.lora_B.'),('.lora.down.','.lora_A.'),('.lora.up.','.lora_B.')): n=n.replace(a,b)
    s['diffusion_model.'+n]=v.contiguous().clone()
print('DEPOIS',list(s)[:8]); print(collections.Counter(k.rsplit('.',2)[-2] for k in s))
save_file(s,p)
