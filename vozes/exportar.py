# Exporta o Rápido (42 vozes) para ONNX em 4 partes e confere com o PyTorch.
import torch as _t
if not hasattr(_t.jit, 'script'): _t.jit.script = lambda f: f
import sys, json, os, numpy as np, torch, onnxruntime as ort, soundfile as sf
sys.path.insert(0, 'rapido-src')
from rapido import Rapido, Config
from rapido.frontend import normalize, encode, VOCAB
from rapido.model import word_layout_from_ids, frame_layout
from rapido._dit import rope
from huggingface_hub import hf_hub_download

_e = torch.exp
torch.expm1 = lambda x: _e(x) - 1
torch.Tensor.expm1 = lambda self: _e(self) - 1
PT, S = sys.argv[1], sys.argv[2]; os.makedirs(S, exist_ok=True)
tts = Rapido(Config(model=PT, device='cpu')); m = tts.model.eval(); net = m.net
tts.vae.eval()
for p_ in list(m.parameters()) + list(tts.vae.parameters()): p_.requires_grad_(False)
torch.set_grad_enabled(False)
ck = torch.load(PT, map_location='cpu', weights_only=False)

class Texto(torch.nn.Module):
    def forward(self, ids):
        mask = torch.ones_like(ids, dtype=torch.bool)
        h, dur = net.text_stage(ids, mask); return h, dur

class Condicao(torch.nn.Module):
    def forward(self, h, dur, cw, ws, fw, fp, spk):
        mask = torch.ones_like(cw, dtype=torch.bool)
        c = dur.clamp(min=1e-4) * mask
        done = c.cumsum(-1); word = cw.clamp(min=0)
        total = torch.zeros_like(c).scatter_add_(1, word, c).gather(1, word)
        cp = ((done - (done - c).gather(1, ws) - 0.5 * c) / total.clamp(min=1e-8)).clamp(0.0, 1.0) * mask
        return net.aligner(h, cw, cp, fw, fp, mask, cw.shape[1]) + m.spk(spk)[:, None]

class Velocidade(torch.nn.Module):
    def forward(self, x, cond, t):
        fmask = torch.ones(x.shape[0], x.shape[1], dtype=torch.bool)
        cos, sin = rope(torch.arange(x.shape[1]), net.dh)
        return net.backbone(x, cond, t, fmask, cos, sin)

class Decodificador(torch.nn.Module):
    def forward(self, z):
        return tts.vae.decode(z).reshape(1, -1)

frase = 'Mas e se eu te disser que cada escolha foi preparada por alguém que estudou você antes?'
ids = torch.tensor([encode(normalize(frase))])
cw, ws = word_layout_from_ids(ids, net.stoi)
with torch.inference_mode():
    h, dur = Texto()(ids)
counts = torch.zeros(1, int(cw.max()) + 1).scatter_add_(1, cw, dur).round().clamp(1, 250).long()[0]
fw, fp = frame_layout(counts); fw, fp = fw[None], fp[None]; T = fw.shape[1]
spk = torch.tensor([5])
with torch.inference_mode():
    cond = Condicao()(h, dur, cw, ws, fw, fp, spk)
x = torch.randn(2, T, 64); t = torch.tensor([0.5, 0.5]); z = torch.randn(1, 64, T)

kw = dict(opset_version=17, do_constant_folding=True, dynamo=False)
torch.onnx.export(Texto(), (ids,), f'{S}/texto.onnx', input_names=['ids'], output_names=['h', 'dur'],
                  dynamic_axes={'ids': {1: 'L'}, 'h': {1: 'L'}, 'dur': {1: 'L'}}, **kw)
torch.onnx.export(Condicao(), (h, dur, cw, ws, fw, fp, spk), f'{S}/condicao.onnx',
                  input_names=['h', 'dur', 'cw', 'ws', 'fw', 'fp', 'spk'], output_names=['cond'],
                  dynamic_axes={'h': {1: 'L'}, 'dur': {1: 'L'}, 'cw': {1: 'L'}, 'ws': {1: 'L'}, 'fw': {1: 'T'}, 'fp': {1: 'T'}, 'cond': {1: 'T'}}, **kw)
torch.onnx.export(Velocidade(), (x, torch.cat([cond, cond]), t), f'{S}/velocidade.onnx',
                  input_names=['x', 'cond', 't'], output_names=['v'],
                  dynamic_axes={'x': {0: 'B', 1: 'T'}, 'cond': {0: 'B', 1: 'T'}, 't': {0: 'B'}, 'v': {0: 'B', 1: 'T'}}, **kw)
torch.onnx.export(Decodificador(), (z,), f'{S}/decodificador.onnx', input_names=['z'], output_names=['audio'],
                  dynamic_axes={'z': {2: 'T'}, 'audio': {1: 'N'}}, **kw)
json.dump({'vocab': VOCAB, 'falantes': [str(s) for s in ck['spk_order']], 'latent_dim': 64, 'taxa': 48000,
           'lat_mean': m.lat_mean.tolist(), 'lat_std': m.lat_std.tolist(), 'passos': 8, 'guia': 4.0,
           'licenca': 'Apache-2.0 (ajuste fino de edwixx/rapido-tts com fala VoxCPM2 Apache-2.0 de leitores MLS pt CC-BY-4.0)'},
          open(f'{S}/rapido.json', 'w'), ensure_ascii=False)

# Conferência: mesmo ruído, mesma voz, PyTorch x ONNX (caminho que o app vai fazer)
o = {n: ort.InferenceSession(f'{S}/{n}.onnx', providers=['CPUExecutionProvider']) for n in ['texto', 'condicao', 'velocidade', 'decodificador']}
def via_onnx(frase, spk_i, seed=0, steps=8, guia=4.0):
    ids = np.array([encode(normalize(frase))], np.int64)
    cw, ws = word_layout_from_ids(torch.tensor(ids), net.stoi)
    h, dur = o['texto'].run(None, {'ids': ids})
    counts = torch.zeros(1, int(cw.max()) + 1).scatter_add_(1, cw, torch.tensor(dur)).round().clamp(1, 250).long()[0]
    fw, fp = frame_layout(counts)
    cond = o['condicao'].run(None, {'h': h, 'dur': dur, 'cw': cw.numpy(), 'ws': ws.numpy(), 'fw': fw[None].numpy(),
                                    'fp': fp[None].numpy(), 'spk': np.array([spk_i], np.int64)})[0]
    c2 = np.concatenate([cond, np.zeros_like(cond)])
    g = torch.Generator(); g.manual_seed(seed); x = torch.randn(1, fw.shape[0], 64, generator=g).numpy()
    def v(x, tt):
        x = x.astype(np.float32); r = o['velocidade'].run(None, {'x': np.concatenate([x, x]), 'cond': c2, 't': np.full(2, tt, np.float32)})[0]
        return r[1:] + guia * (r[:1] - r[1:])
    ts = np.linspace(0, 1, steps + 1).astype(np.float32)
    for a, b in zip(ts[:-1], ts[1:]):
        x = x + (b - a) * v(x + (b - a) / 2 * v(x, a), (a + b) / 2)
    lat = x[0] * m.lat_std.numpy() + m.lat_mean.numpy()
    return o['decodificador'].run(None, {'z': lat.T[None].astype(np.float32)})[0].reshape(-1)
with torch.inference_mode():
    zt = m.generate(torch.tensor(encode(normalize(frase))), steps=8, guidance=4.0, seed=0, speaker=5)
    a_pt = tts.vae.decode(zt.T[None]).float().reshape(-1).numpy()
a_ox = via_onnx(frase, 5)
n = min(len(a_pt), len(a_ox)); dif = float(np.abs(a_pt[:n] - a_ox[:n]).mean()); rms = float(np.sqrt((a_pt ** 2).mean()))
print('CONFERENCIA', len(a_pt), len(a_ox), 'diferenca media', dif, 'rms', rms, flush=True)
sf.write(f'{S}/conferencia-pytorch.wav', a_pt, 48000); sf.write(f'{S}/conferencia-onnx.wav', a_ox, 48000)
for f in sorted(os.listdir(S)): print(f, os.path.getsize(f'{S}/{f}'))
