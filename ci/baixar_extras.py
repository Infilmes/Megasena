"""Tradutor PT->EN do app (Marian ONNX INT8, revisão fixa) e ampliador Real-ESRGAN x4v3 (TFLite Qualcomm AI Hub v0.70.0),
com os mesmos tamanhos e SHA-256 que o app confere (traducaoModelo.ts e realceNativo.ts)."""
import hashlib, io, sys, urllib.request, zipfile
from pathlib import Path
from huggingface_hub import hf_hub_download
tr, amp = Path(sys.argv[1]), Path(sys.argv[2]); tr.mkdir(exist_ok=True); amp.mkdir(exist_ok=True)
REV = '7011a41b3198a2ae617ef441fe0cad39f7404c2f'
TR = {'source.spm': (800087, 'baeab21ec00d0b490382b82499ef0348235c5a8e75de28aec8290adf62b007c4'),
      'vocab.json': (1590308, '32c8eeec099b448425a7da4e09ec10acbe424a733780c9bcec2062846f03e706'),
      'onnx/encoder_model_quantized.onnx': (52899741, '13750ba31ee80c88f6bbb28aa03320674c50394efb95f791d5c4f5c8894232bf'),
      'onnx/decoder_model_quantized.onnx': (59842101, '955cc7be5a942ddef39e9721b7abd888837f41ba65983a86eb428b1bbf23e05c')}
for c, (n, s) in TR.items():
    b = Path(hf_hub_download('EuMauricio80/pdfanimado-opus-mt-romance-en-onnx', c, revision=REV)).read_bytes()
    assert len(b) == n and hashlib.sha256(b).hexdigest() == s, c
    (tr / c.split('/')[-1]).write_bytes(b); print('ok', c)
URL = 'https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_general_x4v3/releases/v0.70.0/real_esrgan_general_x4v3-tflite-float.zip'
z = urllib.request.urlopen(URL).read()
assert len(z) == 4539146 and hashlib.sha256(z).hexdigest() == '9201a46c2ed579d81890d54af166dda55bb0fd52082419ea7e4fa43e24032ace'
t = zipfile.ZipFile(io.BytesIO(z)).read('real_esrgan_general_x4v3-tflite-float/real_esrgan_general_x4v3.tflite')
assert len(t) == 4878692 and hashlib.sha256(t).hexdigest() == 'fab7dbebfe253971b8b08c481d56c0bd0d10c89adf1e7b824183b62c9638fbc7'
(amp / 'esrgan.tflite').write_bytes(t); print('ok esrgan')
