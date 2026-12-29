"""Juiz automático: mulher/homem (2 classificadores), naturalidade (UTMOS22) e tom. Só avalia; não entra no app."""
import torch, numpy as np, librosa
from transformers import AutoModelForAudioClassification, AutoFeatureExtractor
NOMES = ('alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech', 'prithivMLmods/Common-Voice-Gender-Detection')
class Juiz:
    def __init__(s):
        s.g = [(AutoFeatureExtractor.from_pretrained(n), AutoModelForAudioClassification.from_pretrained(n).eval()) for n in NOMES]
        s.mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
    def __call__(s, y):  # y: 16 kHz mono
        r = {}; y = np.asarray(y, dtype=np.float32)
        with torch.no_grad():
            for i, (fe, m) in enumerate(s.g):
                p = m(**fe(y, sampling_rate=16000, return_tensors='pt')).logits.softmax(-1)[0]
                k = [j for j, n in m.config.id2label.items() if str(n).lower().startswith('f')]
                assert k, m.config.id2label
                r[f'mulher{i+1}'] = round(float(p[int(k[0])]), 3)
            r['natural'] = round(float(s.mos(torch.from_numpy(y)[None], 16000)[0]), 2)
        f0, vz, _ = librosa.pyin(y, fmin=65, fmax=420, sr=16000); f0 = f0[vz & ~np.isnan(f0)]
        r['tom'] = round(float(np.median(f0)), 1) if len(f0) else 0
        return r
