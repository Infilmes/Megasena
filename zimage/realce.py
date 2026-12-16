"""Avaliação de aumento de resolução leve e livre: Swin2SR classical x2 (Apache-2.0, caidas/swin2SR-classical-sr-x2-64,
conversão ONNX Xenova) 320 -> 640 px no onnxruntime (CPU), medindo tempo e memória máxima do processo."""
import json, resource, sys, time
from pathlib import Path
import numpy as np, onnxruntime as ort
from PIL import Image
from huggingface_hub import hf_hub_download

pasta, saida = Path(sys.argv[1]), Path(sys.argv[2]); saida.mkdir(exist_ok=True)
rel = {}
for variante in ['model_quantized', 'model']:
    arq = hf_hub_download('Xenova/swin2SR-classical-sr-x2-64', f'onnx/{variante}.onnx')
    rss0 = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    so = ort.SessionOptions(); so.intra_op_num_threads = 4
    s = ort.InferenceSession(arq, so, providers=['CPUExecutionProvider'])
    tempos = []
    for png in sorted(pasta.glob('0*.png')):
        x = np.asarray(Image.open(png).convert('RGB'), np.float32).transpose(2, 0, 1)[None] / 255
        t = time.time(); y = s.run(None, {s.get_inputs()[0].name: x})[0]; tempos.append(time.time() - t)
        img = (np.clip(y[0].transpose(1, 2, 0), 0, 1) * 255 + .5).astype(np.uint8)
        Image.fromarray(img).save(saida / f'{png.stem}-640-{variante}.png')
        if variante == 'model' and len(tempos) >= 2: break
    rel[variante] = {'arquivoMB': round(Path(arq).stat().st_size / 1e6, 1), 'segundosPorImagem': [round(t, 1) for t in tempos], 'maxrssMB': round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024), 'maxrssAntesMB': round(rss0 / 1024), 'saida': [int(v) for v in y.shape]}
    del s
json.dump(rel, open(saida / 'realce.json', 'w'), indent=1); print(json.dumps(rel, indent=1))
