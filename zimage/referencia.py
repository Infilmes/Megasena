"""run.py de lightbyte/z-image-turbo-litert-int4 (Apache-2.0) com o ruído inicial lido de arquivo."""
import sys
from pathlib import Path
import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image
from tokenizers import Regex, Tokenizer, models, normalizers, pre_tokenizers
def bpe(v, m):
    if hasattr(models.BPE, 'from_file'):
        return models.BPE.from_file(v, m)
    return models.BPE(*models.BPE.read_file(v, m))
TEXT, START, END, PADDING = 160, 151644, 151645, 151643
folder, prompt, ruido, saida = Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
qwen = Tokenizer(bpe(str(folder / 'vocab.json'), str(folder / 'merges.txt')))
qwen.normalizer = normalizers.NFC()
w = r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
qwen.pre_tokenizer = pre_tokenizers.Sequence([pre_tokenizers.Split(Regex(w), 'isolated'), pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False)])
ids = lambda t: qwen.encode(t).ids
head, tail = [START, *ids('user\n')], [END, *ids('\n'), START, *ids('assistant\n')]
used = head + ids(prompt)[:TEXT - len(head) - len(tail)] + tail
tok = np.array(used + [PADDING] * (TEXT - len(used)))
class Part:
    def __init__(s, name, sig='serving_default'):
        s.m = Interpreter(str(folder / f'{name}.tflite'), num_threads=4); s.r = s.m.get_signature_runner(sig)
        o = lambda n: sorted(n, key=lambda x: int(x.rsplit('_', 1)[-1]))
        s.i, s.o = o(s.r.get_input_details()), o(s.r.get_output_details())
    def __call__(s, *v):
        r = s.r(**{n: np.ascontiguousarray(x, np.float32) for n, x in zip(s.i, v, strict=True)}); r = [r[n] for n in s.o]
        return r if len(r) > 1 else r[0]
table = np.memmap(folder / 'embed_i8.bin', np.int8, 'r').reshape(-1, 2560); scale = np.fromfile(folder / 'embed_scale.bin', '<f4')
text = (table[tok] * scale[tok][:, None])[None]
for k in range(4): text = Part(f'te{k}')(text)
text = Part('text2')(Part('words')(text, (np.arange(TEXT) < len(used))[None]))
pic = np.fromfile(ruido, '<f4').reshape(1, 400, 64)
lv = np.linspace(1, 0, 5); lv = 3 * lv / (1 + 2 * lv)
for now, after in zip(lv[:-1], lv[1:]):
    h, st, last = Part('cond')(pic, np.array([1 - now]))
    h = np.concatenate([Part('x0')(h, st[:, :8]), text], 1)
    for k in range(6): h = Part(f's{k}')(h, st[:, 8 + k * 20: 28 + k * 20])
    pic = pic + np.float32(now - after) * Part('final')(h, last)
px = Part('dec', 'r320')(pic)[0]
np.ascontiguousarray(px, np.float32).tofile(saida + '.rgb.bin')
Image.fromarray((px.clip(0, 1) * 255).round().astype(np.uint8)).save(saida + '.png')
print('ok', px.shape)
