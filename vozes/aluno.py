"""Etapa 3 (aluno): ajuste fino do Rápido TTS (21M, Apache-2.0, o mesmo que já roda no app)
com a fala do professor VoxCPM2. O Rápido usa o mesmo AudioVAE do VoxCPM2, então o aluno
aprende direto os latentes do professor (destilação por dados).
Alinhamento palavra a palavra: CTC forçado com wav2vec2 pt (Apache-2.0), só no treino."""
import torch as _t
if not hasattr(_t.jit, 'script'): _t.jit.script = lambda f: f
import glob, json, os, random, sys, time, copy
import numpy as np, soundfile as sf, torch, torchaudio, librosa
sys.path.insert(0, 'rapido-src')
from rapido import Rapido, Config
from rapido.frontend import normalize, encode

T0 = time.time(); LIMITE = float(os.environ.get('LIMITE_MIN', '250')) * 60
torch.set_num_threads(os.cpu_count() or 4); torch.manual_seed(0); random.seed(0)
ESC = json.load(open('vozes/escolha/escolha.json'))['escolhidas']
SPK = {r['voz']: r['falanteRapido'] for r in ESC}
tts = Rapido(Config(device='cpu')); model = tts.model; vae = tts.vae; net = model.net
_e = torch.exp; torch.expm1 = lambda x: _e(x) - 1  # mesmo ajuste do export

metas = {}; amostras = []; descartes = {}
for mf in sorted(glob.glob('/tmp/art/prof-v*p*/meta.json')):
    d = os.path.dirname(mf); M = json.load(open(mf)); v = M['voz']
    for k, n in M.get('descartesPreparo', {}).items(): descartes[k] = descartes.get(k, 0) + n
    for f in sorted(glob.glob(f'{d}/treino-*.pt')):
        a = torch.load(f, weights_only=False); a['v'] = v; a['spk'] = torch.tensor([SPK[v]]); amostras.append(a)
    metas[f"v{v}p{M['parte']}"] = {'segAudio': M['segAudio'], 'rtf': M['rtf']}
porvoz = {v: [a for a in amostras if a['v'] == v] for v in SPK}
minutos = {v: round(sum(a['x1'].shape[1] for a in porvoz[v]) / 25 / 60, 1) for v in SPK}
print('amostras', {v: len(a) for v, a in porvoz.items()}, 'minutos', minutos, 'descartes', descartes, flush=True)

# ---------- treino ----------
model.train(); vae.eval(); vae.requires_grad_(False)
for p in model.parameters(): p.requires_grad_(True)
ema = copy.deepcopy(model).eval(); [p.requires_grad_(False) for p in ema.parameters()]
opt = torch.optim.AdamW(model.parameters(), lr=3e-5, betas=(0.9, 0.98), weight_decay=0.0)
ACC = 8; passo = 0; hist = []; t_ini = time.time()
EST = '/tmp/aluno/estado.pt'; os.makedirs('/tmp/aluno', exist_ok=True)
if os.path.exists(EST):  # retoma do ponto salvo na etapa anterior
    st = torch.load(EST, weights_only=False); model.load_state_dict(st['model']); ema.load_state_dict(st['ema'])
    opt.load_state_dict(st['opt']); passo = st['passo']; hist = st['hist']; random.setstate(st['rng']); torch.set_rng_state(st['trng'])
    print('retomado no passo', passo, flush=True)
while time.time() - T0 < LIMITE:
    opt.zero_grad(); lf = ld = 0.0
    for _ in range(ACC):
        v = random.choice(list(SPK)); a = random.choice(porvoz[v])
        mask = torch.ones_like(a['ids'], dtype=torch.bool); fmask = torch.ones_like(a['fw'], dtype=torch.bool)
        h, dur = net.text_stage(a['ids'], mask)
        pal = torch.zeros_like(a['counts']).scatter_add_(1, a['cw'], dur)
        l_dur = ((torch.log1p(pal) - torch.log1p(a['counts'])) ** 2).mean()
        cond = model._condition(a['ids'], mask, a['cw'], a['ws'], a['fw'], a['fp'], a['spk'])
        if random.random() < 0.1: cond = torch.zeros_like(cond)
        x1 = a['x1']; x0 = torch.randn_like(x1); t = torch.rand(1)
        xt = (1 - t) * x0 + t * x1
        l_fm = torch.nn.functional.mse_loss(model._velocity(xt, cond, t, fmask), x1 - x0)
        ((l_fm + 0.1 * l_dur) / ACC).backward(); lf += l_fm.item() / ACC; ld += l_dur.item() / ACC
    for g in opt.param_groups: g['lr'] = 3e-5 * min(1.0, (passo + 1) / 100)
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); passo += 1
    with torch.no_grad():
        for pe, pm in zip(ema.parameters(), model.parameters()): pe.mul_(0.998).add_(pm, alpha=0.002)
    hist.append((passo, round(lf, 4), round(ld, 4)))
    if passo % 25 == 0: print('passo', passo, 'fm', round(np.mean([x[1] for x in hist[-25:]]), 4), 'dur', round(np.mean([x[2] for x in hist[-25:]]), 4),
                             'min', round((time.time() - t_ini) / 60, 1), flush=True)
torch.save({'model': model.state_dict(), 'ema': ema.state_dict(), 'opt': opt.state_dict(), 'passo': passo, 'hist': hist,
            'rng': random.getstate(), 'trng': torch.get_rng_state()}, EST)
ck = torch.load(__import__('huggingface_hub').hf_hub_download('edwixx/rapido-tts', 'rapido.pt'), map_location='cpu', weights_only=False)
ck['ema'] = {k: v.detach().clone() for k, v in ema.state_dict().items()}
ck.pop('opt', None); ck.pop('model', None)
ck['ajuste'] = {'origem': 'edwixx/rapido-tts', 'dados': 'fala VoxCPM2 clonando leitores MLS pt (CC-BY-4.0)', 'passos': passo, 'vozes': SPK}
torch.save(ck, '/tmp/aluno/aluno.pt')
json.dump({'passos': passo, 'acumulacao': ACC, 'amostras': {v: len(a) for v, a in porvoz.items()}, 'minutosTreino': minutos,
           'descartes': descartes, 'professor': metas, 'perdas': hist[::10], 'minutosTotais': round((time.time() - T0) / 60, 1)},
          open('/tmp/aluno/treino.json', 'w'), indent=1)
print('fim', passo, flush=True)
