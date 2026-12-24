"""Teste curto do caminho do aluno: monta /tmp/art com as gravações do próprio MLS (4 por voz)
no formato do professor, para conferir preparo, treino, avaliação e exportação antes do lote real."""
import json, os, glob, torch
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
import preparo
for v in range(4):
    E = f'vozes/escolha/v{v}'; d = f'/tmp/art/prof-v{v}p0'; os.makedirs(d, exist_ok=True); fr = []
    for k, n in enumerate(['ref', 'original', 'extra2', 'extra3']):
        if not os.path.exists(f'{E}/{n}.wav'): continue
        txt = open(f'{E}/{n}.txt', encoding='utf-8').read().strip()
        r = preparo.preparar(f'{E}/{n}.wav', txt, 0); print(v, n, r if isinstance(r, str) else (r['counts'].shape, r['x1'].shape), flush=True)
        if not isinstance(r, str): torch.save(r, f'{d}/treino-{k:04d}.pt')
        fr.append({'arquivo': f'treino-{k:04d}', 'texto': txt, 'papel': 'treino', 'aprovada': True})
    json.dump({'voz': v, 'parte': 0, 'frases': fr, 'segAudio': 0, 'rtf': 0, 'descartesPreparo': {}}, open(f'{d}/meta.json', 'w'))
