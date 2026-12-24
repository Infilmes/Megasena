"""Núcleo do Z-Image LiteRT (cópia do run.py de lightbyte, Apache-2.0) + img2img pelo codificador enc (TAEF1, MIT)."""
import gc, hashlib, json, time
from pathlib import Path
import numpy as np
from PIL import Image
from huggingface_hub import hf_hub_download
from ai_edge_litert.interpreter import Interpreter
from tokenizers import Regex, Tokenizer, models, normalizers, pre_tokenizers

man = json.load(open(Path(__file__).with_name('manifesto.json')))
TEXT, START, END, PADDING, SIDE = 160, 151644, 151645, 151643, 20

def baixar():
    pasta = None
    for a in man['arquivos']:
        p = Path(hf_hub_download(man['repo'], a['nome'], revision=man['revisao'])); pasta = p.parent
        h = hashlib.sha256()
        with open(p, 'rb') as f:
            for b in iter(lambda: f.read(1 << 24), b''): h.update(b)
        assert h.hexdigest() == a['sha256'], a['nome']
    return pasta

class Motor:
    def __init__(s, pasta):
        s.pasta = pasta
        bpe = models.BPE.from_file(str(pasta / 'vocab.json'), str(pasta / 'merges.txt'))
        q = Tokenizer(bpe); q.normalizer = normalizers.NFC()
        w = r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
        q.pre_tokenizer = pre_tokenizers.Sequence([pre_tokenizers.Split(Regex(w), 'isolated'), pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False)])
        s.q = q
    def usar(s, nome, *v, sig='serving_default'):
        m = Interpreter(str(s.pasta / f'{nome}.tflite'), num_threads=4); r = m.get_signature_runner(sig)
        o = lambda n: sorted(n, key=lambda x: int(x.rsplit('_', 1)[-1]))
        i_, o_ = o(r.get_input_details()), o(r.get_output_details())
        res = r(**{n: np.ascontiguousarray(x, np.float32) for n, x in zip(i_, v, strict=True)}); res = [res[n] for n in o_]
        del r, m; gc.collect()
        return res if len(res) > 1 else res[0]
    def texto(s, prompt):
        ids = lambda t: s.q.encode(t).ids
        head, tail = [START, *ids('user\n')], [END, *ids('\n'), START, *ids('assistant\n')]
        used = head + ids(prompt)[:TEXT - len(head) - len(tail)] + tail
        tok = np.array(used + [PADDING] * (TEXT - len(used)))
        table = np.memmap(s.pasta / 'embed_i8.bin', np.int8, 'r').reshape(-1, 2560); scale = np.fromfile(s.pasta / 'embed_scale.bin', '<f4')
        t = (table[tok] * scale[tok][:, None])[None]
        for k in range(4): t = s.usar(f'te{k}', t)
        return s.usar('text2', s.usar('words', t, (np.arange(TEXT) < len(used))[None]))
    def gerar(s, prompt, semente=0, passos=4, partida=None, forca=1.0, texto=None):
        text = s.texto(prompt) if texto is None else texto
        eps = np.random.default_rng(semente).standard_normal((1, 400, 64)).astype(np.float32)
        lv = np.linspace(forca if partida is not None else 1, 0, passos + 1); lv = 3 * lv / (1 + 2 * lv)
        pic = ((1 - lv[0]) * partida + lv[0] * eps).astype(np.float32) if partida is not None else eps
        for now, after in zip(lv[:-1], lv[1:]):
            h, st, last = s.usar('cond', pic, np.array([1 - now]))
            h = np.concatenate([s.usar('x0', h, st[:, :8]), text], 1)
            for k in range(6): h = s.usar(f's{k}', h, st[:, 8 + k * 20: 28 + k * 20])
            pic = pic + np.float32(now - after) * s.usar('final', h, last)
        return pic
    def decodificar(s, lat):
        return s.usar('dec', lat, sig='r320')[0]
    def codificar(s, rgb320, deslocamento=128):
        """rgb320 float [320,320,3] 0..1 -> latente [1,400,64]. O enc só aceita 576 px: a imagem vai no meio de uma tela
        de 576 com as bordas espelhadas, e os 20x20 blocos que cobrem a imagem são recortados do resultado (36x36)."""
        d = deslocamento
        tela = np.pad(rgb320, ((d, 576 - 320 - d), (d, 576 - 320 - d), (0, 0)), mode='reflect') if d else np.pad(rgb320, ((0, 256), (0, 256), (0, 0)), mode='reflect')
        lat = s.usar('enc', tela[None].astype(np.float32))  # [1,1296,64]
        b = d // 16
        g = lat.reshape(1, 36, 36, 64)[:, b:b + 20, b:b + 20, :]
        return np.ascontiguousarray(g.reshape(1, 400, 64))

def png(rgb, caminho):
    Image.fromarray((np.clip(rgb, 0, 1) * 255).round().astype(np.uint8)).save(caminho)

def psnr(a, b):
    return float(10 * np.log10(1 / max(1e-12, np.mean((np.clip(a, 0, 1) - np.clip(b, 0, 1)) ** 2))))
