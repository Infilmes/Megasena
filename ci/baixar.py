"""Baixa as 24 partes da cópia pública (revisão fixa) e confere o SHA-256 de cada uma."""
import hashlib, json, sys
from pathlib import Path
from huggingface_hub import hf_hub_download
man = json.load(open(Path(__file__).with_name('manifesto.json'))); destino = Path(sys.argv[1])
for a in man['arquivos']:
    p = Path(hf_hub_download(man['repo'], a['nome'], revision=man['revisao'], local_dir=destino))
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 24), b''): h.update(b)
    assert h.hexdigest() == a['sha256'] and p.stat().st_size == a['bytes'], a['nome']
    print('ok', a['nome'], a['bytes'], flush=True)
