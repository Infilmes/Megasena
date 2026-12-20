"""Baixa o tradutor PT->EN (EuMauricio80/pdfanimado-opus-mt-romance-en-onnx, revisão fixa), confere o SHA-256 com o
LFS do Hub, grava o manifesto, preenche traducaoModelo.ts e grava fichas de referência do MarianTokenizer original."""
import hashlib, json, re, sys
from pathlib import Path
from huggingface_hub import HfApi, hf_hub_download

REPO, REV = 'EuMauricio80/pdfanimado-opus-mt-romance-en-onnx', '7011a41b3198a2ae617ef441fe0cad39f7404c2f'
OUT, DEST = Path('saida'), Path('tradutor'); OUT.mkdir(exist_ok=True); DEST.mkdir(exist_ok=True)
info = HfApi().model_info(REPO, revision=REV, files_metadata=True)
meta = {s.rfilename: s for s in info.siblings}
arquivos = []
for caminho in ['source.spm', 'vocab.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_quantized.onnx']:
    p = Path(hf_hub_download(REPO, caminho, revision=REV))
    nome = caminho.split('/')[-1]
    (DEST / nome).write_bytes(p.read_bytes())
    sha = hashlib.sha256((DEST / nome).read_bytes()).hexdigest(); tam = (DEST / nome).stat().st_size
    s = meta[caminho]
    hub = s.lfs.sha256 if s.lfs else None
    assert hub is None or hub == sha, (caminho, hub, sha)
    assert s.size is None or s.size == tam, (caminho, s.size, tam)
    arquivos.append({'nome': nome, 'bytes': tam, 'sha256': sha, 'hubLfs': bool(hub)})
json.dump({'origem': REPO, 'revisao': REV, 'arquivos': arquivos}, open(OUT / 'manifesto-tradutor.json', 'w'), indent=1)
ts = Path('zimage/traducaoModelo.ts'); txt = ts.read_text()
lista = '[\n' + ''.join(f"    {{nome: '{a['nome']}', bytes: {a['bytes']}, sha256: '{a['sha256']}'}},\n" for a in arquivos) + '  ]'
if '[/*ARQUIVOS*/]' in txt:
    ts.write_text(txt.replace('[/*ARQUIVOS*/]', lista))
print(json.dumps(arquivos, indent=1))

# referência: MarianTokenizer oficial (sentencepiece + vocab.json) da revisão fixa
from transformers import MarianTokenizer
for n in ['source.spm', 'target.spm', 'vocab.json', 'tokenizer_config.json', 'special_tokens_map.json']:
    hf_hub_download(REPO, n, revision=REV, local_dir='tradutor-ref')
tok = MarianTokenizer.from_pretrained('tradutor-ref')
textos = json.load(open('zimage/pedidos-pt.json'))['textos'] + ['Café  com pão — disse ela… “olá”', 'raposa-vermelha, beija-flor e guarda-chuva!', 'Ação, emoção e coração 123']
json.dump([{'texto': t, 'pecas': tok.spm_source.encode(t, out_type=str)} for t in textos], open(DEST / 'pecas-referencia.json', 'w'), ensure_ascii=False)
json.dump([{'texto': t, 'ids': tok(t).input_ids} for t in textos], open(DEST / 'fichas-referencia.json', 'w'), ensure_ascii=False)
print('fichas de referência', len(textos))
