"""Alinhamento palavra a palavra (CTC forçado, wav2vec2 pt Apache-2.0) e latentes do AudioVAE
(o mesmo do VoxCPM2 e do Rápido) para o treino do aluno."""
import sys, numpy as np, torch, librosa
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f  # algumas libs trocam torch.jit
sys.path.insert(0, 'rapido-src')
from rapido import Rapido, Config
from rapido.frontend import normalize, encode
from rapido.model import word_layout_from_ids, frame_layout
tts = Rapido(Config(device='cpu')); model = tts.model; vae = tts.vae; net = model.net
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
W2 = 'jonatasgrosman/wav2vec2-large-xlsr-53-portuguese'
proc = Wav2Vec2Processor.from_pretrained(W2); w2v = Wav2Vec2ForCTC.from_pretrained(W2).eval()
voc = proc.tokenizer.get_vocab(); blank = proc.tokenizer.pad_token_id; sep = voc.get('|')
def alinhar(lp, alvo, blank):
    """Viterbi CTC: caminho de tokens por quadro (lp: [T,V] log-prob)."""
    ext = [blank]
    for a in alvo: ext += [a, blank]
    T, S = lp.shape[0], len(ext)
    if T < len(alvo): return None
    e = lp[:, ext]; NEG = -1e30
    D = np.full((T, S), NEG, np.float32); B = np.zeros((T, S), np.int8)
    D[0, 0] = e[0, 0]; D[0, 1] = e[0, 1]
    pode2 = np.array([s >= 2 and ext[s] != blank and ext[s] != ext[s - 2] for s in range(S)])
    for t in range(1, T):
        p0 = D[t - 1]; p1 = np.concatenate([[NEG], p0[:-1]]); p2 = np.concatenate([[NEG, NEG], p0[:-2]])
        p2 = np.where(pode2, p2, NEG)
        st = np.stack([p0, p1, p2]); k = st.argmax(0)
        D[t] = st[k, np.arange(S)] + e[t]; B[t] = k
    s = S - 1 if D[-1, S - 1] >= D[-1, S - 2] else S - 2
    if D[-1, s] < -1e29: return None
    cam = []
    for t in range(T - 1, -1, -1):
        cam.append(ext[s]); s -= int(B[t, s])
    return cam[::-1]
def preparar(f, txt, spk):
    y, _ = librosa.load(f, sr=16000); y, _ = librosa.effects.trim(y, top_db=40)
    y = np.pad(y, (1600, 1600))
    spoken = normalize(txt); ids = torch.tensor([encode(spoken)])
    cw, ws = word_layout_from_ids(ids, net.stoi)
    palavras = spoken.split(' ')
    alvo, dono = [], []
    for wi, p in enumerate(palavras):
        letras = [voc[c] for c in p if c in voc and c != '|']
        if not letras: return 'sem_alinhamento'
        alvo += letras; dono += [wi] * len(letras)
    with torch.inference_mode():
        x = proc(y, sampling_rate=16000, return_tensors='pt').input_values
        lp = torch.log_softmax(w2v(x).logits, -1)
        al = alinhar(lp[0].numpy(), alvo, blank)
        z = vae.encode(torch.tensor(y)[None, None], 16000)[0].T  # [T,64] a 25 Hz
    if al is None: return 'sem_alinhamento'
    Tw = len(al); T = z.shape[0]
    ini = {}; j = 0; prev = blank
    for fr, tok in enumerate(al):  # primeira ocorrência de cada letra-alvo
        if tok != blank and (tok != prev or fr == 0):
            if j < len(alvo):
                ini.setdefault(dono[j], fr); j += 1
        prev = tok
    if len(ini) != len(palavras): return 'sem_alinhamento'
    st = [0] + [round(ini[k] * T / Tw) for k in range(1, len(palavras))] + [T]
    counts = [st[k + 1] - st[k] for k in range(len(palavras))]
    if min(counts) < 1 or max(counts) > 250: return 'contagem'
    if int(cw.max()) + 1 != len(palavras): return 'sem_alinhamento'
    counts = torch.tensor(counts); fw, fp = frame_layout(counts)
    x1 = (z - model.lat_mean) / model.lat_std
    return dict(ids=ids, cw=cw, ws=ws, fw=fw[None], fp=fp[None], counts=counts[None].float(), x1=x1[None], spk=torch.tensor([spk]))

