"""Rodada 3 (Qwen3-TTS 1.7B VoiceDesign, Apache-2.0): descrição curta, sem voz de referência, 12 candidatas por estilo, escolhidas pelo juiz e não só pelo tom."""
import json, os, subprocess, sys, time, glob, unicodedata, re, difflib
import torch
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
import numpy as np, soundfile as sf, librosa
torch.set_num_threads(os.cpu_count() or 4); sys.path.insert(0, 'vozes')
from juiz import Juiz
juiz = Juiz(); alvo = sys.argv[1]
if alvo == 'ouvidas':
    r = {}
    for n in 'locutora-f-3 dormir-f-3 dormir-m-2 conversa-f-3 conversa-m-1 madura-f-3 madura-m-1 locutora-m-1'.split():
        y, _ = librosa.load(f'vozes/estilos/{n[:-2]}/{n}.mp3', sr=16000, mono=True); r[n] = juiz(y); print(n, r[n], flush=True)
    os.makedirs('vozes/estilos2', exist_ok=True); json.dump(r, open('vozes/estilos2/ouvidas.json', 'w'), indent=1); sys.exit()
F = {
 'locutora': 'Atenção, São Paulo! É só neste fim de semana: a loja inteira com cinquenta por cento de desconto. Corre, que acaba no domingo!',
 'dormir': 'Feche os olhos, devagar. A noite chegou mansinha, e lá longe, no alto do morro, uma luzinha ainda está acesa.',
 'conversa': 'Então, deixa eu te contar uma coisa. Ontem eu fui no mercado, esqueci a lista em casa e voltei só com café. Acredita?',
 'madura': 'Boa noite. Esta é uma história sobre escolhas. Algumas nós fazemos em um segundo, e carregamos pela vida inteira.',
}
I = {
 'locutora': ['cheerful, lively and smiling, like someone genuinely excited to share good news; quick natural rhythm; clean studio recording, no music', 'warm, confident and upbeat commercial voice, natural and close to the microphone, not shouting'],
 'dormir': ['very soft, quiet, slow and tender, almost whispering, reading a bedtime story to a child', 'low, calm and intimate, long gentle pauses, relaxing'],
 'conversa': ['casual and relaxed, chatting with a close friend, slightly amused, natural hesitations', 'spontaneous everyday conversation, friendly and natural'],
 'madura': ['mature, firm, calm and confident audiobook narrator, clear diction', 'deep, experienced and serene narrator'],
}
G = {'f': 'Adult Brazilian woman, clearly feminine voice, native Brazilian Portuguese accent from São Paulo, ', 'm': 'Adult Brazilian man, clearly masculine low voice, native Brazilian Portuguese accent from São Paulo, '}
est, gen = alvo.split('-'); frase = F[est]; OUT = f'vozes/estilos3/{alvo}'; os.makedirs(OUT, exist_ok=True)
from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
from qwen_tts import Qwen3TTSModel
m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32)
so = lambda t: re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', t.lower().replace('50%', 'cinquenta por cento')).encode('ascii', 'ignore').decode()).split()
res = []
for k in range(1, 13):
    d = G[gen] + I[est][k % 2]; cfg = (.7, .9)[k % 4 // 2]; sem = 1000 + k * 37
    torch.manual_seed(sem); np.random.seed(sem); t0 = time.time()
    ws, sr = m.generate_voice_design(text=frase, language='Portuguese', instruct=d, temperature=cfg, max_new_tokens=400); w = np.asarray(ws[0], dtype=np.float32); w = w / max(1e-6, np.abs(w).max()) * .89
    y = librosa.resample(w, orig_sr=sr, target_sr=16000); s, _ = asr.transcribe(y, language='pt', beam_size=5); ouvido = ' '.join(x.text.strip() for x in s)
    r = {'arquivo': f'{alvo}-{k}.mp3', 'descricao': d, 'cfg': cfg, 'semente': sem, 'seg': round(len(w) / sr, 2), 'segGerar': round(time.time() - t0, 1), 'texto': round(difflib.SequenceMatcher(None, so(frase), so(ouvido)).ratio(), 3), 'ouvido': ouvido, **juiz(y)}
    r['generoCerto'] = all((r[x] > .8) == (gen == 'f') and (r[x] < .2) == (gen == 'm') for x in ('mulher1', 'mulher2'))
    sf.write('/tmp/t.wav', w, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/t.wav', '-b:a', '192k', f'{OUT}/{alvo}-{k}.mp3'], check=True)
    res.append(r); print(r, flush=True); json.dump(res, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
