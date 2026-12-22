"""Teste público do motor de imagens: Z-Image Turbo LiteRT 4 bits (lightbyte, Apache-2.0).

Mesmo modelo e mesma quantização que o app baixa (cópia EuMauricio80/pdfanimado-z-image-turbo-litert-int4,
revisão fixa, SHA-256 conferido). Ordem das partes e cronograma iguais ao run.py de lightbyte.
Pedido em português traduzido no runner pelo Marian opus-mt-ROMANCE-en ONNX INT8 (os mesmos arquivos do app).
Mede a memória de cada parte carregada uma de cada vez (como o app faz): RSS e USS (memória privada,
o que mais se aproxima do limite de memória do iOS).
"""
import gc, hashlib, json, os, resource, sys, time
from pathlib import Path
import numpy as np, psutil
from PIL import Image

PEDIDO_PT = 'um farol azul ao entardecer'
ESTILO = 'photorealistic photograph, natural light, sharp detail'  # complemento do estilo "Realista" do app
SEMENTES = [0, 1, 2]
PASSOS = 4
saida = Path(sys.argv[1]); saida.mkdir(parents=True, exist_ok=True)
man = json.load(open(Path(__file__).with_name('manifesto.json')))
proc = psutil.Process()
mem = lambda: proc.memory_full_info()
log = []

# 1) baixar e conferir
from huggingface_hub import hf_hub_download
pasta = None
for a in man['arquivos']:
    p = Path(hf_hub_download(man['repo'], a['nome'], revision=man['revisao']))
    pasta = p.parent
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 24), b''): h.update(b)
    ok = h.hexdigest() == a['sha256'] and p.stat().st_size == a['bytes']
    print(a['nome'], 'SHA-256 ok' if ok else 'DIFERENTE', flush=True)
    if not ok: sys.exit('arquivo não confere: ' + a['nome'])

# 2) traduzir (português -> inglês) no runner com os MESMOS arquivos ONNX INT8 que o app baixa
#    (EuMauricio80/pdfanimado-opus-mt-romance-en-onnx, cópia de Xenova/opus-mt-ROMANCE-en), decodificação gulosa.
import onnxruntime as ort
from huggingface_hub import snapshot_download
from transformers import MarianTokenizer
t0 = time.time()
TR = snapshot_download('EuMauricio80/pdfanimado-opus-mt-romance-en-onnx', revision='7011a41b3198a2ae617ef441fe0cad39f7404c2f',
                       allow_patterns=['*.json', '*.spm', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_quantized.onnx'])
tk = MarianTokenizer.from_pretrained(TR)
cfg = json.load(open(Path(TR) / 'config.json'))
enc = ort.InferenceSession(str(Path(TR) / 'onnx/encoder_model_quantized.onnx'))
dec = ort.InferenceSession(str(Path(TR) / 'onnx/decoder_model_quantized.onnx'))
x = tk([PEDIDO_PT], return_tensors='np')
ids_, mask_ = x['input_ids'].astype(np.int64), x['attention_mask'].astype(np.int64)
oculto = enc.run(None, {'input_ids': ids_, 'attention_mask': mask_})[0]
saida_ids = [cfg['decoder_start_token_id']]
for _ in range(64):
    log_ = dec.run(None, {'input_ids': np.array([saida_ids], np.int64), 'encoder_attention_mask': mask_, 'encoder_hidden_states': oculto})[0]
    logits = log_[0, -1]; logits[cfg['pad_token_id']] = -1e9
    prox = int(logits.argmax()); saida_ids.append(prox)
    if prox == cfg['eos_token_id']: break
ingles = tk.decode(saida_ids, skip_special_tokens=True)
del enc, dec; gc.collect()
# Reforço do dicionário do app (traducaoPt.reforcar, calculado fora daqui para este pedido): termos importantes
# do pedido que a tradução perdeu entram em inglês no fim. farol -> lighthouse, entardecer -> dusk.
REFORCO = [('lighthouse', 'farol'), ('dusk', 'entardecer')]
faltando = [en for en, pt in REFORCO if pt in PEDIDO_PT and en not in ingles.lower()]
reforcado = ingles.rstrip('. ') + ('. ' + ', '.join(faltando) if faltando else '')
prompt = reforcado.rstrip('. ') + '. ' + ESTILO
print('tradução:', ingles, '| pedido final:', prompt, '| %.1fs' % (time.time() - t0), flush=True)

# 3) gerar (cópia do run.py, com medição de memória por parte)
from ai_edge_litert.interpreter import Interpreter
from tokenizers import Regex, Tokenizer, models, normalizers, pre_tokenizers
TEXT, START, END, PADDING = 160, 151644, 151645, 151643
bpe = models.BPE.from_file(str(pasta / 'vocab.json'), str(pasta / 'merges.txt')) if hasattr(models.BPE, 'from_file') else models.BPE(*models.BPE.read_file(str(pasta / 'vocab.json'), str(pasta / 'merges.txt')))
qwen = Tokenizer(bpe); qwen.normalizer = normalizers.NFC()
w = r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
qwen.pre_tokenizer = pre_tokenizers.Sequence([pre_tokenizers.Split(Regex(w), 'isolated'), pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False)])
ids = lambda t: qwen.encode(t).ids

def usar(nome, *v, sig='serving_default'):
    antes = mem()
    m = Interpreter(str(pasta / f'{nome}.tflite'), num_threads=4); r = m.get_signature_runner(sig)
    o = lambda n: sorted(n, key=lambda x: int(x.rsplit('_', 1)[-1]))
    i_, o_ = o(r.get_input_details()), o(r.get_output_details())
    carregado = mem()
    res = r(**{n: np.ascontiguousarray(x, np.float32) for n, x in zip(i_, v, strict=True)}); res = [res[n] for n in o_]
    depois = mem()
    log.append({'parte': nome, 'arquivoMB': round((pasta / f'{nome}.tflite').stat().st_size / 2**20),
                'ussAntesMB': antes.uss >> 20, 'ussCarregadaMB': carregado.uss >> 20, 'ussDepoisDeRodarMB': depois.uss >> 20,
                'rssDepoisDeRodarMB': depois.rss >> 20})
    del r, m; gc.collect()
    return res if len(res) > 1 else res[0]

head, tail = [START, *ids('user\n')], [END, *ids('\n'), START, *ids('assistant\n')]
used = head + ids(prompt)[:TEXT - len(head) - len(tail)] + tail
tok = np.array(used + [PADDING] * (TEXT - len(used)))
relatorio = {'pedidoPt': PEDIDO_PT, 'traducao': ingles, 'pedidoFinal': prompt, 'passos': PASSOS, 'modelo': man['repo'] + '@' + man['revisao'], 'imagens': []}
for semente in SEMENTES:
    t0 = time.time(); log.clear()
    table = np.memmap(pasta / 'embed_i8.bin', np.int8, 'r').reshape(-1, 2560); scale = np.fromfile(pasta / 'embed_scale.bin', '<f4')
    text = (table[tok] * scale[tok][:, None])[None]
    for k in range(4): text = usar(f'te{k}', text)
    text = usar('text2', usar('words', text, (np.arange(TEXT) < len(used))[None]))
    pic = np.random.default_rng(semente).standard_normal((1, 400, 64)).astype(np.float32)
    lv = np.linspace(1, 0, PASSOS + 1); lv = 3 * lv / (1 + 2 * lv)
    for now, after in zip(lv[:-1], lv[1:]):
        h, st, last = usar('cond', pic, np.array([1 - now]))
        h = np.concatenate([usar('x0', h, st[:, :8]), text], 1)
        for k in range(6): h = usar(f's{k}', h, st[:, 8 + k * 20: 28 + k * 20])
        pic = pic + np.float32(now - after) * usar('final', h, last)
    px = usar('dec', pic, sig='r320')[0]
    nome = f'farol-azul-semente{semente}.png'
    Image.fromarray((px.clip(0, 1) * 255).round().astype(np.uint8)).save(saida / nome)
    seg = time.time() - t0
    pico = max(x['ussDepoisDeRodarMB'] for x in log)
    print(nome, '%.1fs' % seg, 'pico USS %d MB' % pico, flush=True)
    relatorio['imagens'].append({'arquivo': nome, 'semente': semente, 'segundos': round(seg, 1), 'sha256': hashlib.sha256((saida / nome).read_bytes()).hexdigest(),
                                 'picoUssMB': pico, 'memoriaPorParte': list(log) if semente == 0 else None})
relatorio['picoRssProcessoMB'] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss >> 10
relatorio['runner'] = {'nucleos': os.cpu_count(), 'memoriaGB': round(psutil.virtual_memory().total / 2**30, 1)}
json.dump(relatorio, open(saida / 'relatorio.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in relatorio.items() if k != 'imagens'}, ensure_ascii=False))
