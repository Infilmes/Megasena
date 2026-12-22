"""Prova pública do Telão 3D realista: o motor de imagens Z-Image Turbo LiteRT 4 bits (o mesmo que o app baixa,
SHA-256 conferido em zi.py) gera a FOTO de cada pedido fictício com fundo liso (para recortar o sujeito);
Real-ESRGAN General x4v3 (BSD-3-Clause, TFLite da Qualcomm AI Hub) amplia 320 -> 1280.
A profundidade, o recorte e a cena 3D são feitos depois, fora daqui. Pedidos fictícios, nenhum dado de usuário."""
import io, json, sys, time, zipfile, urllib.request, hashlib
from pathlib import Path
import numpy as np
from PIL import Image
from zi import Motor, baixar, png

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
# mesmo complemento do modo realista do app (telaoRealista.ts: COMPLEMENTO_REALISTA)
SUF = ('photorealistic photograph, real photo, the whole subject visible and centered, plain light gray seamless studio '
       'background, soft natural light, sharp detail, no text, no logo')
PEDIDOS = {
    'pessoa-joinha': ('uma pessoa de cabelo comprido colocando a mão na tela, sorrindo e fazendo sinal de joinha',
                      ['A smiling young woman with long hair leaning toward the camera, one open hand pressed forward toward the camera, '
                       'the other hand giving a thumbs up, upper body',
                       'A smiling person with long flowing hair giving a big thumbs up toward the camera, reaching one hand forward, waist up portrait']),
    'macarrao': ('um prato de macarrão escorrendo para fora da tela do celular',
                 ['A plate of spaghetti with tomato sauce, long noodles hanging over the front edge of the plate and dripping down, front view',
                  'A white plate full of spaghetti with tomato sauce and meatballs, strands of spaghetti spilling down over the rim, front view']),
    'golden': ('um golden retriever pulando para fora da tela',
               ['A golden retriever dog jumping toward the camera in mid-air, front paws stretched forward, happy open mouth, full body',
                'A happy golden retriever leaping forward toward the viewer, full body in mid-air, ears flying']),
}
SEMENTES = [1, 2, 3]
M = Motor(baixar())
rel = {'complemento': SUF, 'sementes': SEMENTES, 'imagens': []}
# Real-ESRGAN (o mesmo arquivo da prova ilustrar-v2)
URL = 'https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_general_x4v3/releases/v0.70.0/real_esrgan_general_x4v3-tflite-float.zip'
z = urllib.request.urlopen(URL).read(); zf = zipfile.ZipFile(io.BytesIO(z))
dados = zf.read([i.filename for i in zf.infolist() if i.filename.endswith('.tflite')][0])
rel['esrgan'] = {'url': URL, 'tfliteSha256': hashlib.sha256(dados).hexdigest()}
from ai_edge_litert.interpreter import Interpreter
it = Interpreter(model_content=dados, num_threads=4); it.allocate_tensors()
ie, oe = it.get_input_details()[0], it.get_output_details()[0]
T = int(ie['shape'][1]); nchw = ie['shape'][1] == 3
if nchw: T = int(ie['shape'][2])
def sr(img):
    H, W, _ = img.shape; S, ov = T, 16; passo = S - 2 * ov
    r_ = np.zeros((H * 4, W * 4, 3), np.float32)
    pad = np.pad(img, ((ov, ov + S), (ov, ov + S), (0, 0)), mode='reflect')
    for y in range(0, H, passo):
        for x in range(0, W, passo):
            b = pad[y:y + S, x:x + S][None].astype(np.float32)
            if nchw: b = b.transpose(0, 3, 1, 2)
            it.set_tensor(ie['index'], b); it.invoke(); r = it.get_tensor(oe['index'])
            r = r[0].transpose(1, 2, 0) if nchw else r[0]
            h, w = min(passo, H - y), min(passo, W - x)
            r_[y * 4:(y + h) * 4, x * 4:(x + w) * 4] = r[ov * 4:(ov + h) * 4, ov * 4:(ov + w) * 4]
    return r_
for chave, (pt, variantes) in PEDIDOS.items():
    for v, en in enumerate(variantes):
        prompt = en + '. ' + SUF; txt = M.texto(prompt)
        for s in SEMENTES:
            t0 = time.time(); rgb = M.decodificar(M.gerar(prompt, semente=s, texto=txt)); nome = f'{chave}-v{v}-s{s}'
            png(rgb, out / (nome + '-320.png')); g = sr(np.clip(rgb, 0, 1)); png(g, out / (nome + '-1280.png'))
            rel['imagens'].append({'arquivo': nome, 'pedidoPt': pt, 'pedidoMotor': prompt, 'semente': s, 'segundos': round(time.time() - t0, 1)})
            print(nome, round(time.time() - t0, 1), 's', flush=True)
json.dump(rel, open(out / 'relatorio.json', 'w'), ensure_ascii=False, indent=1)
