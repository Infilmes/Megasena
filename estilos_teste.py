"""Cada estilo novo do 'Ver mais' = modificadores em inglês somados ao pedido. Gera 1 imagem por estilo (semente fixa)."""
import json, sys, time
from pathlib import Path
from zi import Motor, baixar, png
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
cfg = json.load(open('estilos.json')); M = Motor(baixar()); rel = []
for i, (nome, mod) in enumerate(cfg['estilos']):
    t = time.time(); p = cfg['assunto'] + '. ' + mod
    arq = f'{i + 1:02d}-{nome.lower().replace(" ", "-").replace("ó", "o").replace("á", "a")}.png'
    png(M.decodificar(M.gerar(p, semente=21)), out / arq)
    rel.append({'estilo': nome, 'modificador': mod, 'pedido': p, 'arquivo': arq, 'segundos': round(time.time() - t, 1)}); print(rel[-1], flush=True)
json.dump(rel, open(out / 'estilos.json', 'w'), indent=1, ensure_ascii=False)
