import hashlib, shutil, sys, os
from huggingface_hub import hf_hub_download as d
M=[('leejet/Z-Image-Turbo-GGUF','c61c0e422dc8b541b7548cf33a4ef8302b0f8085','z_image_turbo-Q3_K.gguf','z_image_turbo-Q3_K.gguf','4b44bdaa7814f20d7cf144e3939bd93aa32f50660204dd0c2aea5c5376232980'),
('unsloth/Qwen3-4B-Instruct-2507-GGUF','a06e946bb6b655725eafa393f4a9745d460374c9','Qwen3-4B-Instruct-2507-Q3_K_M.gguf','Qwen3-4B-Instruct-2507-Q3_K_M.gguf','9c6e0763577125a994a9bea0bbd7a737ac4498b8a6a4e0f788727553af1806c9'),
('Tongyi-MAI/Z-Image-Turbo','f332072aa78be7aecdf3ee76d5c247082da564a6','vae/diffusion_pytorch_model.safetensors','z_image_vae.safetensors','f5b59a26851551b67ae1fe58d32e76486e1e812def4696a4bea97f16604d40a3')]
o=sys.argv[1]; os.makedirs(o,exist_ok=True)
for r,v,c,n,s in M:
    p=d(r,c,revision=v,local_dir=o+'/hf'); h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1<<24),b''): h.update(b)
    assert h.hexdigest()==s,n; shutil.move(p,o+'/'+n)

X=[('leejet/Z-Image-Turbo-GGUF','z_image_turbo-Q4_0.gguf','z_image_turbo-Q4_0.gguf'),('madebyollin/taef1','diffusion_pytorch_model.safetensors','taef1.safetensors')]
if len(sys.argv)>2:
  for r,c,n in X:
    p=d(r,c,local_dir=o+'/hf'); h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1<<24),b''): h.update(b)
    print(n,os.path.getsize(p),h.hexdigest()); shutil.move(p,o+'/'+n)

from huggingface_hub import HfApi
print('REV taef1', HfApi().model_info('madebyollin/taef1').sha)

for f in [x for x in os.environ.get('MAIS','').split() if x]:
  shutil.move(d('leejet/Z-Image-Turbo-GGUF',f,local_dir=o+'/hf'),o+'/'+f)
