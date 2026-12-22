"""Prova: (1) enc+dec ida e volta, (2) Editar = img2img sobre a imagem gerada, (3) imagem de referência -> imagem,
(4) Aprimorar = Real-ESRGAN General x4v3 (BSD-3-Clause, TFLite da Qualcomm AI Hub) em blocos de 128 px."""
import io, json, sys, time, zipfile, urllib.request, resource
from pathlib import Path
import numpy as np
from PIL import Image
from zi import Motor, baixar, png, psnr
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
rel = {}
M = Motor(baixar())
t0 = time.time()
# base fictícia
base_prompt = 'A grey cat sitting on a wooden chair in a sunny kitchen. photorealistic photograph, natural light, sharp detail'
lat = M.gerar(base_prompt, semente=7); rgb = M.decodificar(lat); png(rgb, out / '01-base-gato.png')
rel['base'] = {'pedido': base_prompt, 'segundos': round(time.time() - t0, 1)}
# 1) ida e volta
ida = {}
for nome, d, esc in [('meio128', 128, 1.0), ('canto', 0, 1.0), ('meio128-menos1a1', 128, 2.0)]:
    x = rgb if esc == 1.0 else rgb * 2 - 1
    l2 = M.codificar(x, d) if True else None
    r2 = M.decodificar(l2)
    ida[nome] = {'psnrImagem': round(psnr(r2, rgb), 2), 'psnrLatenteVsOriginal': round(float(10*np.log10(np.var(lat)/max(1e-12,np.mean((l2-lat)**2)))), 2)}
    png(r2, out / f'02-ida-volta-{nome}.png')
rel['idaEVolta'] = ida; print(json.dumps(ida), flush=True)
melhor = max(ida, key=lambda k: ida[k]['psnrImagem']); d, esc = {'meio128': (128, 1.0), 'canto': (0, 1.0), 'meio128-menos1a1': (128, 2.0)}[melhor]
rel['codificacaoEscolhida'] = melhor
cod = lambda img: M.codificar(img if esc == 1.0 else img * 2 - 1, d)
# 2) Editar: mesma imagem, texto novo
edit_prompt = 'A grey cat wearing a small red hat, sitting on a wooden chair in a sunny kitchen. photorealistic photograph, natural light, sharp detail'
partida = cod(rgb); txt = M.texto(edit_prompt); rel['editar'] = []
for f in [0.45, 0.6, 0.75]:
    t = time.time(); r = M.decodificar(M.gerar(edit_prompt, semente=11, partida=partida, forca=f, texto=txt)); n = f'03-editar-chapeu-forca{int(f*100)}.png'; png(r, out / n)
    rel['editar'].append({'arquivo': n, 'forca': f, 'psnrContraBase': round(psnr(r, rgb), 2), 'segundos': round(time.time() - t, 1)})
# 3) referência: desenho simples -> foto
ref_prompt = 'A simple flat cartoon drawing of a small house with a red roof and a round green tree, white background'
ref = M.decodificar(M.gerar(ref_prompt, semente=3)); png(ref, out / '04-referencia-desenho.png')
p2 = 'A realistic photograph of a small house with a red roof and a big tree at golden sunset'
txt2 = M.texto(p2); pr = cod(ref); rel['referencia'] = []
for f in [0.6, 0.8]:
    r = M.decodificar(M.gerar(p2, semente=5, partida=pr, forca=f, texto=txt2)); n = f'05-referencia-para-foto-forca{int(f*100)}.png'; png(r, out / n)
    rel['referencia'].append({'arquivo': n, 'forca': f})
r = M.decodificar(M.gerar(p2, semente=5, texto=txt2)); png(r, out / '05-sem-referencia-comparacao.png')
# 4) Aprimorar: Real-ESRGAN General x4v3 (Qualcomm AI Hub, TFLite float, entrada 128x128)
URL = 'https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_general_x4v3/releases/v0.70.0/real_esrgan_general_x4v3-tflite-float.zip'
z = urllib.request.urlopen(URL).read(); Path(out / 'esrgan').mkdir(exist_ok=True)
zf = zipfile.ZipFile(io.BytesIO(z)); rel['esrgan'] = {'url': URL, 'zipBytes': len(z), 'arquivos': [(i.filename, i.file_size) for i in zf.infolist()]}
import hashlib; rel['esrgan']['zipSha256'] = hashlib.sha256(z).hexdigest()
nome = [i.filename for i in zf.infolist() if i.filename.endswith('.tflite')][0]
dados = zf.read(nome); rel['esrgan']['tflite'] = {'nome': nome, 'bytes': len(dados), 'sha256': hashlib.sha256(dados).hexdigest()}
for i in zf.infolist():
    if not i.filename.endswith('.tflite') and i.file_size < 200000: (out / 'esrgan' / Path(i.filename).name).write_bytes(zf.read(i))
from ai_edge_litert.interpreter import Interpreter
it = Interpreter(model_content=dados, num_threads=4); it.allocate_tensors()
ie, oe = it.get_input_details()[0], it.get_output_details()[0]
rel['esrgan']['entrada'] = [ie['shape'].tolist(), str(ie['dtype'])]; rel['esrgan']['saida'] = [oe['shape'].tolist(), str(oe['dtype'])]
print('esrgan', rel['esrgan'], flush=True)
T = int(ie['shape'][1]); nchw = False
if ie['shape'][1] == 3: T = int(ie['shape'][2]); nchw = True
def sr(img):
    H, W, _ = img.shape; S, ov = T, 16; passo = S - 2 * ov
    out_ = np.zeros((H * 4, W * 4, 3), np.float32)
    pad = np.pad(img, ((ov, ov + S), (ov, ov + S), (0, 0)), mode='reflect')
    for y in range(0, H, passo):
        for x in range(0, W, passo):
            bloco = pad[y:y + S, x:x + S][None].astype(np.float32)
            if nchw: bloco = bloco.transpose(0, 3, 1, 2)
            it.set_tensor(ie['index'], bloco); it.invoke(); r = it.get_tensor(oe['index'])
            r = r[0].transpose(1, 2, 0) if nchw else r[0]
            h, w = min(passo, H - y), min(passo, W - x)
            out_[y * 4:(y + h) * 4, x * 4:(x + w) * 4] = r[ov * 4:(ov + h) * 4, ov * 4:(ov + w) * 4]
    return out_
for nome_, img in [('gato', rgb), ('casa', r)]:
    t = time.time(); g = sr(img); seg = time.time() - t
    png(g, out / f'06-aprimorar-{nome_}-1280.png')
    Image.fromarray((np.clip(img, 0, 1) * 255).round().astype(np.uint8)).resize((1280, 1280), Image.BICUBIC).save(out / f'06-ampliar-comum-{nome_}-1280.png')
    rel.setdefault('aprimorar', []).append({'imagem': nome_, 'segundos': round(seg, 2), 'saida': list(g.shape)})
# 9:16: recorte 180x320 -> 720x1280
c = rgb[:, 70:250]; g = sr(c); png(g, out / '07-aprimorar-9x16-720x1280.png'); rel['aprimorar916'] = list(g.shape)
rel['maxrssMB'] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss >> 10
json.dump(rel, open(out / 'motor.json', 'w'), indent=1, ensure_ascii=False); print(json.dumps(rel, ensure_ascii=False))
