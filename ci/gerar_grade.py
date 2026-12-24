"""Gera em proporção de verdade (9:16 e 16:9) com o MESMO modelo: as 400 fichas de imagem ganham posições
de uma grade W colunas x ceil(400/W) linhas (RoPE reescrita nos arquivos x0 e s0..s5, nos lugares achados pela
sonda), e a imagem é decodificada pelo dec r576 com as bordas latentes espelhadas. Pedidos fictícios."""
import hashlib, json, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from sonda_rope import angulos, variantes  # noqa: E402  (mesma fórmula conferida pela sonda)
from zi import Motor, png  # noqa: E402

pasta, saida = Path(sys.argv[1]), Path(sys.argv[2]); saida.mkdir(exist_ok=True, parents=True)
rope = json.load(open(saida / 'rope.json'))

def posicoes(colunas, T, t0, ordem, nome):
    i = np.arange(400); img = np.stack([np.full_like(i, T), i // colunas, i % colunas], 1)
    if nome == 'x0': return img
    t = np.arange(160); txt = np.stack([t0 + t, 0 * t, 0 * t], 1)
    return np.concatenate([img, txt]) if ordem == 'img_txt' else np.concatenate([txt, img])

def aplicar(colunas):
    for nome in ['x0'] + [f's{k}' for k in range(6)]:
        with open(pasta / f'{nome}.tflite', 'r+b') as f:
            for a in rope[nome]['achados']:
                m = a['melhor']
                v = variantes(angulos(posicoes(colunas, m['T'], m['t0'], m['ordem'], nome)))[m['layout']].astype(a['tipo'])
                assert v.nbytes == a['bytes']
                f.seek(a['deslocamento']); f.write(v.tobytes())

def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 24), b''): h.update(b)
    return h.hexdigest()

man = {a['nome']: a['sha256'] for a in json.load(open(Path(__file__).with_name('manifesto.json')))['arquivos']}
faltam = [n for n in ['x0'] + [f's{k}' for k in range(6)] if not rope[n]['achados']]
rel = {'faltam': faltam}
if faltam:
    json.dump(rel, open(saida / 'grade.json', 'w'), indent=1); print('sem tabela em', faltam); sys.exit(1)

# 1) reescrever a grade 20x20 tem de devolver o arquivo idêntico (prova de que a fórmula é a do arquivo)
aplicar(20)
rel['identico20'] = {n: sha(pasta / f'{n}.tflite') == man[f'{n}.tflite'] for n in ['x0'] + [f's{k}' for k in range(6)]}
print('idêntico com 20 colunas:', rel['identico20'], flush=True)

motor = Motor(pasta)
def decodificar(lat, linhas, colunas):
    g = lat.reshape(-1, 64)[: linhas * colunas].reshape(linhas, colunas, 64)
    y0, x0 = (36 - linhas) // 2, (36 - colunas) // 2
    tela = np.pad(g, ((y0, 36 - linhas - y0), (x0, 36 - colunas - x0), (0, 0)), mode='reflect')
    rgb = motor.usar('dec', tela.reshape(1, 1296, 64), sig='r576')[0]
    return rgb[y0 * 16:(y0 + linhas) * 16, x0 * 16:(x0 + colunas) * 16]

pedidos = [('9x16-farol', 15, 'A blue lighthouse on the coast at dusk, photorealistic photograph, natural light, sharp detail'),
           ('16x9-cafe', 26, 'A cup of coffee on a wooden table, photorealistic photograph, natural light, sharp detail'),
           ('9x16-cafe', 15, 'A cup of coffee on a wooden table, photorealistic photograph, natural light, sharp detail'),
           ('16x9-farol', 26, 'A blue lighthouse on the coast at dusk, photorealistic photograph, natural light, sharp detail')]
rel['imagens'] = []
for nome, colunas, pedido in pedidos:
    aplicar(colunas)
    linhas = 400 // colunas
    t = time.time(); lat = motor.gerar(pedido, semente=0, passos=4)
    rgb = decodificar(lat, linhas, colunas)
    png(rgb, saida / f'{nome}.png')
    rel['imagens'].append({'nome': nome, 'colunas': colunas, 'linhas': linhas, 'px': [colunas * 16, linhas * 16], 'segundos': time.time() - t})
    print(rel['imagens'][-1], flush=True)
aplicar(20)
rel['restaurado'] = {n: sha(pasta / f'{n}.tflite') == man[f'{n}.tflite'] for n in ['x0'] + [f's{k}' for k in range(6)]}
json.dump(rel, open(saida / 'grade.json', 'w'), indent=1)
