"""Pedidos curtos cobertos pelo dicionário (regra nova do app: o dicionário manda): farol, prato de feijoada."""
import json, sys
from pathlib import Path
from zi import Motor, baixar, png
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
E = 'photorealistic photograph, natural light, sharp detail'
itens = [{'pt': 'farol', 'pedidoFinal': 'lighthouse. ' + E}, {'pt': 'prato de feijoada', 'pedidoFinal': 'plate, feijoada, Brazilian black bean stew with pork. ' + E}]
M = Motor(baixar())
for i, it in enumerate(itens):
    it['arquivo'] = f'curto-{i + 1}.png'; png(M.decodificar(M.gerar(it['pedidoFinal'], semente=1)), out / it['arquivo'])
json.dump(itens, open(out / 'curtos.json', 'w'), indent=1, ensure_ascii=False)
