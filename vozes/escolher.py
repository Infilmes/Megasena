"""Etapa 1: escolhe 2 vozes femininas e 2 masculinas do MLS português (CC-BY-4.0) entre os
42 leitores do Rápido TTS (modelo treinado para português do Brasil) pela limpeza da gravação,
guarda as referências e prepara frases novas (próprias + Wikipédia pt, CC-BY-SA-4.0)."""
import io, json, os, random, re, sys
import numpy as np, soundfile as sf, pyarrow.parquet as pq
from huggingface_hub import hf_hub_download

OUT = 'vozes/escolha'; os.makedirs(OUT, exist_ok=True)
FAL = json.load(open('vozes/rapido-falantes.json'))  # ordem do Rápido
GEN = {}
for ln in open(hf_hub_download('facebook/multilingual_librispeech', 'data/mls_portuguese/metainfo.txt', repo_type='dataset'), encoding='utf-8'):
    c = [x.strip() for x in ln.split('|')]
    if len(c) >= 2 and c[0].isdigit(): GEN[c[0]] = c[1]

def medir(y, sr=16000):
    f = int(0.025 * sr); h = int(0.010 * sr)
    if len(y) < f * 10: return None
    fr = np.lib.stride_tricks.sliding_window_view(y, f)[::h]
    db = 10 * np.log10((fr ** 2).mean(1) + 1e-10)
    snr = float(np.percentile(db, 95) - np.percentile(db, 10))
    S = np.abs(np.fft.rfft(y[: sr * 8])) ** 2; fq = np.fft.rfftfreq(min(len(y), sr * 8), 1 / sr)
    alto = float(S[fq > 4000].sum() / (S.sum() + 1e-12))
    clip = float((np.abs(y) > 0.99).mean())
    return snr, alto, clip

est = {s: {'horas': 0.0, 'snr': [], 'alto': [], 'clip': [], 'clips': []} for s in FAL}
for k in range(6):
    p = hf_hub_download('facebook/multilingual_librispeech', f'portuguese/train-0000{k}-of-00006.parquet', repo_type='dataset')
    t = pq.read_table(p); print('colunas', t.column_names, t.num_rows, flush=True)
    spk = [str(x) for x in t.column('speaker_id').to_pylist()]
    dur = t.column('audio_duration').to_pylist(); txt = t.column('transcript').to_pylist()
    aud = t.column('audio')
    for i, s in enumerate(spk):
        if s not in est: continue
        e = est[s]; e['horas'] += dur[i] / 3600
        if len(e['snr']) >= 120: continue
        a = aud[i].as_py(); y, sr = sf.read(io.BytesIO(a['bytes']), dtype='float32')
        m = medir(y, sr)
        if m is None: continue
        e['snr'].append(m[0]); e['alto'].append(m[1]); e['clip'].append(m[2])
        if 9 <= dur[i] <= 16:
            e['clips'].append((m[0], txt[i], a['bytes']))
            e['clips'] = sorted(e['clips'], key=lambda z: -z[0])[:6]

tabela = []
for idx, s in enumerate(FAL):
    e = est[s]
    if not e['snr']: continue
    tabela.append({'falanteRapido': idx, 'leitorMLS': s, 'genero': {'M': 'masculina', 'F': 'feminina'}.get(GEN.get(s), GEN.get(s)),
                   'horas': round(e['horas'], 2), 'snrMediana': round(float(np.median(e['snr'])), 1),
                   'energiaAcima4kHz': round(float(np.median(e['alto'])), 4), 'clipagem': round(float(np.mean(e['clip'])), 5),
                   'clipsAvaliados': len(e['snr'])})
ok = [r for r in tabela if r['horas'] >= 0.4 and r['clipagem'] < 0.001 and r['energiaAcima4kHz'] > 0.005]
escolha = []
for g in ['feminina', 'masculina']:
    escolha += sorted([r for r in ok if r['genero'] == g], key=lambda r: -r['snrMediana'])[:2]
for v, r in enumerate(escolha):
    d = f'{OUT}/v{v}'; os.makedirs(d, exist_ok=True)
    cl = est[r['leitorMLS']]['clips']
    for j, (snr, tx, b) in enumerate(cl[:4]):
        nome = 'ref' if j == 0 else ('original' if j == 1 else f'extra{j}')
        y, sr = sf.read(io.BytesIO(b), dtype='float32'); sf.write(f'{d}/{nome}.wav', y, sr)
        open(f'{d}/{nome}.txt', 'w', encoding='utf-8').write(tx.strip() + '\n')
    r['voz'] = v
json.dump({'todas': tabela, 'escolhidas': escolha,
           'criterio': 'entre os 42 leitores do Rápido; >=0,4 h; sem clipagem; com energia acima de 4 kHz; maior SNR mediana; 2 por gênero (gênero do metainfo.txt oficial)'},
          open(f'{OUT}/escolha.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(escolha, ensure_ascii=False, indent=1))

# Frases da Wikipédia pt (texto moderno com pontuação), sem números nem símbolos
LET = set("abcdefghijklmnopqrstuvwxyzáàâãçéêíóôõúü .,?!;:-'")
p = hf_hub_download('wikimedia/wikipedia', '20231101.pt/train-00001-of-00006.parquet', repo_type='dataset')
t = pq.read_table(p, columns=['text']); random.seed(7); frases = set()
for art in random.sample(t.column('text').to_pylist(), 6000):
    for f in re.split(r'(?<=[.!?])\s+', art.replace('\n', ' ')):
        f = f.strip(); w = f.split()
        if not (6 <= len(w) <= 22) or f[-1] not in '.!?' or not f[0].isupper(): continue
        if any(ch not in LET for ch in f.lower()) or max(len(x) for x in w) > 16: continue
        if sum(1 for x in w if x[:1].isupper()) > 3: continue
        frases.add(f)
frases = sorted(frases); random.shuffle(frases)
open(f'{OUT}/frases-wiki.txt', 'w', encoding='utf-8').write('\n'.join(frases[:4000]) + '\n')
print('frases wiki', len(frases))
