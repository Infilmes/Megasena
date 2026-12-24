"""Qualidade: o que borra a imagem do app? Mesmo pedido fictício, mesmo modelo int4 do app, grade 9:16 (15x26).
Compara 4 x 8 passos (passos) e TAEF1 x VAE completo do Z-Image (decodificador), com os mesmos latentes."""
import json, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from gerar_grade_lib import aplicar_grade  # noqa: E402
from zi import Motor, png  # noqa: E402

pasta, saida = Path(sys.argv[1]), Path(sys.argv[2]); saida.mkdir(parents=True, exist_ok=True)
PEDIDO = json.load(open(Path(__file__).with_name('pedido_qualidade.json')))['ingles']
COL, LIN = 15, 26
aplicar_grade(pasta, COL)
m = Motor(pasta)
texto = m.texto(PEDIDO)
rel = {'pedido': PEDIDO, 'grade': [COL, LIN], 'casos': []}

def taef1(lat):
    g = lat.reshape(-1, 64)[: LIN * COL].reshape(LIN, COL, 64)
    y0, x0 = (36 - LIN) // 2, (36 - COL) // 2
    tela = np.pad(g, ((y0, 36 - LIN - y0), (x0, 36 - COL - x0), (0, 0)), mode='reflect')
    return m.usar('dec', tela.reshape(1, 1296, 64), sig='r576')[0][y0 * 16:(y0 + LIN) * 16, x0 * 16:(x0 + COL) * 16]

for passos in (4, 8):
    for semente in (0, 1):
        t = time.time(); lat = m.gerar(PEDIDO, semente=semente, passos=passos, texto=texto)
        nome = f'litert-int4-{passos}passos-s{semente}'
        np.save(saida / f'{nome}.npy', lat)
        png(taef1(lat), saida / f'{nome}-taef1.png')
        rel['casos'].append({'nome': nome, 'segundos': time.time() - t}); print(rel['casos'][-1], flush=True)
json.dump(rel, open(saida / 'litert.json', 'w'), indent=1)
