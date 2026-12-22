"""Tradutor do app (opus-mt-ROMANCE-en ONNX INT8, cópia EuMauricio80) com busca em feixe 4."""
import json
from pathlib import Path
import numpy as np, onnxruntime as ort
from transformers import MarianTokenizer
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

def tradutor_atual():
    from huggingface_hub import snapshot_download
    a = snapshot_download('EuMauricio80/pdfanimado-opus-mt-romance-en-onnx', revision='7011a41b3198a2ae617ef441fe0cad39f7404c2f', allow_patterns=['*.json', '*.spm', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_quantized.onnx'])
    for n in ['encoder_model_quantized.onnx', 'decoder_model_quantized.onnx']: (Path(a) / n).write_bytes((Path(a) / 'onnx' / n).read_bytes())
    return tradutor(a, MarianTokenizer.from_pretrained(a))
