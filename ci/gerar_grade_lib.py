"""Troca as tabelas de posição (RoPE) de x0 e s0..s5 para uma grade de W colunas (lugares achados pela sonda, run 51585258388)."""
import numpy as np
from sonda_rope import angulos
LUGAR = {'x0': (177945184, 400), **{f's{k}': (444858368, 560) for k in range(6)}}
def aplicar_grade(pasta, colunas):
    for nome, (d, n) in LUGAR.items():
        i = np.arange(400); img = np.stack([np.full_like(i, 161), i // colunas, i % colunas], 1)
        P = img if n == 400 else np.concatenate([img, np.stack([1 + np.arange(160), 0 * np.arange(160), 0 * np.arange(160)], 1)])
        A = angulos(P)
        with open(pasta / f'{nome}.tflite', 'r+b') as f:
            f.seek(d); f.write(np.sin(A).astype(np.float32).tobytes() + np.cos(A).astype(np.float32).tobytes())
