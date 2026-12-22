"""12 pedidos fictícios em português -> tradutor do app (opus-mt-ROMANCE-en ONNX INT8, feixe 4) + reforço do dicionário
(termos calculados pelo dicionário do app e entregues em reforco.json; mesma regra: termo ausente na tradução entra no fim)
-> Z-Image (estilo Realista), semente 1. Imagens reais, uma por pedido."""
import json, re, sys, time
from pathlib import Path
from trad_onnx_lib import tradutor_atual
from zi import Motor, baixar, png
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ESTILO = 'photorealistic photograph, natural light, sharp detail'
itens = json.load(open('reforco.json')); f = tradutor_atual()
def contem(en, termo):
    e = ' ' + re.sub(r'[^a-z0-9 -]', ' ', en.lower()) + ' '
    return all(re.search(r'(^|[^a-z])' + re.escape(w) + r'(s|es)?(?=$|[^a-z])', e) for w in re.sub(r'[^a-z0-9 -]', ' ', termo.lower()).split())
for it in itens:
    tr = f(it['pt']); falta = [t for t in it['termos'] if not contem(tr, t)]
    it['traducao'] = tr; it['faltando'] = falta
    it['pedidoFinal'] = (tr.rstrip('. ') + ('. ' + ', '.join(falta) if falta else '')) + '. ' + ESTILO
    print(it['pt'], '=>', it['pedidoFinal'], flush=True)
M = Motor(baixar())
for i, it in enumerate(itens):
    t = time.time(); arq = f'{i + 1:02d}.png'
    png(M.decodificar(M.gerar(it['pedidoFinal'], semente=1)), out / arq); it['arquivo'] = arq; it['segundos'] = round(time.time() - t, 1)
    json.dump(itens, open(out / 'pedidos.json', 'w'), indent=1, ensure_ascii=False)
