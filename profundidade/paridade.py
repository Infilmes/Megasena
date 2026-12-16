"""Paridade do Depth Anything V2 Small: ONNX INT8 (o mesmo arquivo do app) x ONNX FP32 x PyTorch FP32 (referencia), em CPU.
Imagens publicas do COCO val2017. Mesmo tensor de entrada (pre-processamento PIL de depth_local.py) para os tres."""
import hashlib, json, urllib.request, pathlib, numpy as np, onnxruntime as ort, torch
from PIL import Image
from huggingface_hub import hf_hub_download
from transformers import AutoModelForDepthEstimation
REV = "4472b7362082ad9968fee890ca0f1e5aca36b93d"
INT8_SHA = "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d"
out = pathlib.Path("saida"); out.mkdir(exist_ok=True)
imgs = {"gatos": "000000039769", "esquiadora": "000000000785", "tenis": "000000001000", "rua": "000000000139"}
def sha(p): return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
q = hf_hub_download("onnx-community/depth-anything-v2-small", "onnx/model_quantized.onnx", revision=REV)
f = hf_hub_download("onnx-community/depth-anything-v2-small", "onnx/model.onnx", revision=REV)
assert sha(q) == INT8_SHA, sha(q)
so = ort.SessionOptions(); so.intra_op_num_threads = 2
sq = ort.InferenceSession(q, so, providers=["CPUExecutionProvider"]); sf = ort.InferenceSession(f, so, providers=["CPUExecutionProvider"])
tm = AutoModelForDepthEstimation.from_pretrained("depth-anything/Depth-Anything-V2-Small-hf").eval()
def prep(rgb):
    w, h = rgb.size; s = max(518 / w, 518 / h)
    mw, mh = max(14, round(w * s / 14) * 14), max(14, round(h * s / 14) * 14)
    x = np.asarray(rgb.resize((mw, mh), Image.Resampling.BICUBIC), dtype=np.float32) / 255
    x = (x - np.array([.485, .456, .406], np.float32)) / np.array([.229, .224, .225], np.float32)
    return np.ascontiguousarray(x.transpose(2, 0, 1)[None])
def align(a, b):  # escala e deslocamento minimos quadrados (profundidade relativa)
    A = np.stack([a.ravel(), np.ones(a.size)], 1); k, c = np.linalg.lstsq(A, b.ravel(), rcond=None)[0]; return a * k + c
def met(a, ref):
    al = align(a, ref); r = ref.ravel(); x = al.ravel(); m = r > 1e-3
    absrel = float(np.mean(np.abs(x[m] - r[m]) / r[m])); d = np.maximum(x[m] / r[m], r[m] / np.maximum(x[m], 1e-6))
    na = (a - a.min()) / np.ptp(a); nr = (ref - ref.min()) / np.ptp(ref)
    return {"pearson": float(np.corrcoef(a.ravel(), ref.ravel())[0, 1]), "absRel": absrel, "delta1": float(np.mean(d < 1.25)), "maxAbsNorm": float(np.abs(na - nr).max()), "meanAbsNorm": float(np.abs(na - nr).mean())}
rel = {"onnxruntime": ort.__version__, "torch": torch.__version__, "int8Sha256": sha(q), "fp32OnnxSha256": sha(f), "revision": REV, "imagens": {}}
for nome, cid in imgs.items():
    p = out / f"{nome}.jpg"; urllib.request.urlretrieve(f"http://images.cocodataset.org/val2017/{cid}.jpg", p)
    rgb = Image.open(p).convert("RGB"); x = prep(rgb)
    yq = sq.run(["predicted_depth"], {"pixel_values": x})[0][0]; yf = sf.run(["predicted_depth"], {"pixel_values": x})[0][0]
    with torch.no_grad(): yt = tm(pixel_values=torch.from_numpy(x)).predicted_depth[0].numpy()
    for k, v in {"x": x, "int8": yq, "fp32onnx": yf, "torch": yt}.items(): v.astype("<f4").tofile(out / f"{nome}.{k}.f32")
    rel["imagens"][nome] = {"coco": cid, "jpgSha256": sha(p), "entrada": list(x.shape), "saida": list(yq.shape),
        "int8_vs_torch": met(yq, yt), "fp32onnx_vs_torch": met(yf, yt), "int8_vs_fp32onnx": met(yq, yf)}
(out / "paridade.json").write_text(json.dumps(rel, indent=1)); print(json.dumps(rel, indent=1))
