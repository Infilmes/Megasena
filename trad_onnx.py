"""Tradutores PT->EN em ONNX INT8 com decodificação em feixe própria (sem optimum), pedidos fictícios:
(a) o atual do app: opus-mt-ROMANCE-en (cópia EuMauricio80, Apache-2.0);
(b) opus-mt-tc-bible-big itc->eng (Apache-2.0) convertido aqui para ONNX INT8 (mesmo formato do (a): encoder + decoder sem cache)."""
import hashlib, json, sys, time
from pathlib import Path
import numpy as np, onnxruntime as ort
from transformers import MarianTokenizer
pedidos = json.load(open('pedidos.json')); out = Path(sys.argv[1]); out.mkdir(exist_ok=True)
def tradutor(pasta, tk, prefixo=''):
    cfg = json.load(open(Path(pasta) / 'config.json'))
    so = ort.SessionOptions(); so.intra_op_num_threads = 2
    enc = ort.InferenceSession(str(Path(pasta) / 'encoder_model_quantized.onnx'), so); dec = ort.InferenceSession(str(Path(pasta) / 'decoder_model_quantized.onnx'), so)
    pad, eos, start = cfg['pad_token_id'], cfg['eos_token_id'], cfg['decoder_start_token_id']
    def f(x, feixe=4):
        e = tk([prefixo + x], return_tensors='np'); ids, m = e['input_ids'].astype(np.int64), e['attention_mask'].astype(np.int64)
        h = enc.run(None, {'input_ids': ids, 'attention_mask': m})[0]
        vivos, prontos = [([start], 0.0)], []
        for _ in range(80):
            B = len(vivos); T = len(vivos[0][0])
            lg = dec.run(None, {'input_ids': np.array([v[0] for v in vivos], np.int64), 'encoder_attention_mask': np.repeat(m, B, 0), 'encoder_hidden_states': np.repeat(h, B, 0)})[0][:, -1]
            lg[:, pad] = -1e9; lp = lg - np.log(np.exp(lg - lg.max(1, keepdims=True)).sum(1, keepdims=True)) - lg.max(1, keepdims=True)
            cand = []
            for b in range(B):
                for v in np.argsort(-lp[b])[:feixe * 2]: cand.append((vivos[b][0] + [int(v)], vivos[b][1] + float(lp[b, v])))
            cand.sort(key=lambda c: -c[1]); vivos = []
            for c in cand:
                (prontos if c[0][-1] == eos else vivos).append(c)
                if len(vivos) == feixe: break
            if len(prontos) >= feixe or not vivos: break
        melhor = max(prontos + vivos, key=lambda c: c[1] / max(1, len(c[0]) - 1))
        return tk.decode(melhor[0], skip_special_tokens=True)
    return f
r = {'pedidos': pedidos}
from huggingface_hub import snapshot_download
a = snapshot_download('EuMauricio80/pdfanimado-opus-mt-romance-en-onnx', revision='7011a41b3198a2ae617ef441fe0cad39f7404c2f', allow_patterns=['*.json', '*.spm', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_quantized.onnx'])
for n in ['encoder_model_quantized.onnx', 'decoder_model_quantized.onnx']: (Path(a) / n).write_bytes((Path(a) / 'onnx' / n).read_bytes())
fa = tradutor(a, MarianTokenizer.from_pretrained(a))
t = time.time(); r['atual-romance-en-int8'] = [fa(x) for x in pedidos]; r['segAtual'] = round((time.time() - t) / len(pedidos), 2)
b = Path(sys.argv[2])
fb = tradutor(b, MarianTokenizer.from_pretrained(b), '>>eng<< ')
t = time.time(); r['grande-tc-bible-int8'] = [fb(x) for x in pedidos]; r['segGrande'] = round((time.time() - t) / len(pedidos), 2)
r['arquivosGrande'] = [{'nome': p.name, 'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(b.iterdir()) if p.is_file()]
for i, x in enumerate(pedidos): print(x, '|', r['atual-romance-en-int8'][i], '|', r['grande-tc-bible-int8'][i], flush=True)
json.dump(r, open(out / 'traducao-onnx.json', 'w'), indent=1, ensure_ascii=False)
