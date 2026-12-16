"""Baixa o modelo da cópia pública (EuMauricio80, Apache-2.0), confere SHA-256 com o Hub, gera o manifesto,
inspeciona cada parte no TF Lite 2.17, grava fichas de referência do tokenizador e uma imagem de referência
do run.py original (ai-edge-litert) com ruído fixo, para comparar com o caminho TypeScript."""
import hashlib, json, os, subprocess, sys, time
from pathlib import Path
import numpy as np
from huggingface_hub import HfApi, snapshot_download

REPO = 'EuMauricio80/pdfanimado-z-image-turbo-litert-int4'
OUT = Path('saida'); OUT.mkdir(exist_ok=True)
info = HfApi().model_info(REPO, files_metadata=True)
pasta = Path(snapshot_download(REPO, revision=info.sha, local_dir='modelo'))
USADOS = ['vocab.json', 'merges.txt', 'embed_i8.bin', 'embed_scale.bin'] + [f'te{k}.tflite' for k in range(4)] + ['words.tflite', 'text2.tflite', 'cond.tflite', 'x0.tflite'] + [f's{k}.tflite' for k in range(6)] + ['final.tflite', 'dec.tflite', 'enc.tflite', 'LICENSE.txt', 'NOTICE.txt', 'LICENSE-TAESD.txt']
meta = {s.rfilename: s for s in info.siblings}
arquivos = []
for n in USADOS:
    h = hashlib.sha256()
    with open(pasta / n, 'rb') as f:
        for b in iter(lambda: f.read(1 << 24), b''):
            h.update(b)
    sha, tam = h.hexdigest(), (pasta / n).stat().st_size
    s = meta[n]
    hub = s.lfs.sha256 if s.lfs else None
    assert hub is None or hub == sha, (n, hub, sha)
    assert s.size is None or s.size == tam, (n, s.size, tam)
    arquivos.append({'nome': n, 'bytes': tam, 'sha256': sha, 'hubLfs': bool(hub)})
manifesto = {'versao': 1, 'origem': REPO, 'revisao': info.sha, 'base': 'lightbyte/z-image-turbo-litert-int4', 'arquivos': arquivos}
json.dump(manifesto, open(OUT / 'manifesto.json', 'w'), indent=1)
print('manifesto', info.sha, sum(a['bytes'] for a in arquivos))

# tokenizador de referência (igual ao run.py)
sys.path.insert(0, str(pasta))
from tokenizers import Regex, Tokenizer, models, normalizers, pre_tokenizers
def bpe(v, m):
    if hasattr(models.BPE, 'from_file'):
        return models.BPE.from_file(v, m)
    return models.BPE(*models.BPE.read_file(v, m))
qwen = Tokenizer(bpe(str(pasta / 'vocab.json'), str(pasta / 'merges.txt')))
qwen.normalizer = normalizers.NFC()
words = r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
qwen.pre_tokenizer = pre_tokenizers.Sequence([pre_tokenizers.Split(Regex(words), 'isolated'), pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False)])
textos = ['user\n', '\n', 'assistant\n', 'A lighthouse on a cliff at sunset, oil painting',
          'Um homem no palco como marionete, com uma mão gigante acima controlando os fios.',
          'Ação, emoção e coração: é a saudade que não passa! 123 4567', "It's we'll they'd I'M", 'Café  com\tpão\n\n— disse ela… “olá”',
          'Uma raposa-vermelha na neve, ao amanhecer. photorealistic photograph, natural light', '日本語のテキスト 😀 ñandú']
json.dump([{'texto': t, 'ids': qwen.encode(t).ids} for t in textos], open(pasta / 'tokens-referencia.json', 'w'), ensure_ascii=False)

# imagem de referência do run.py original (ai-edge-litert), com ruído fixo gravado
np.random.default_rng(0).standard_normal((1, 400, 64)).astype(np.float32).tofile(OUT / 'ruido-ref.bin')
t = time.time()
subprocess.run([sys.executable, 'zimage/referencia.py', str(pasta), 'A lighthouse on a cliff at sunset, oil painting', str(OUT / 'ruido-ref.bin'), str(OUT / 'referencia-runpy')], check=True)
print('referencia', time.time() - t)
