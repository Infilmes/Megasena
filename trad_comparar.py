"""Compara tradutores PT->EN de licença livre em pedidos fictícios. ONNX INT8 já publicados (o que o app baixaria):
opus-mt-ROMANCE-en (o atual, Apache-2.0, Xenova) e M2M100 418M (MIT, Xenova); e opus-mt-tc-bible-big itc->eng (Apache-2.0, PyTorch)."""
import json, sys, time, traceback
pedidos = json.load(open('pedidos.json')); r = {}; tempos = {}
def rodar(nome, carregar):
    t = time.time()
    try:
        f = carregar(); r[nome] = [f(x) for x in pedidos]
    except Exception:
        r[nome] = ['ERRO: ' + traceback.format_exc()[-800:]] * len(pedidos); print(nome, r[nome][0], flush=True)
    tempos[nome] = round((time.time() - t) / len(pedidos), 2)
def onnx(repo, prefixo='', forcar=None, src=None):
    def c():
        from optimum.onnxruntime import ORTModelForSeq2SeqLM
        from transformers import AutoTokenizer
        tk = AutoTokenizer.from_pretrained(repo)
        if src: tk.src_lang = src
        m = ORTModelForSeq2SeqLM.from_pretrained(repo, subfolder='onnx', encoder_file_name='encoder_model_quantized.onnx', decoder_file_name='decoder_model_quantized.onnx', use_cache=False, use_merged=False)
        kw = {'forced_bos_token_id': tk.convert_tokens_to_ids(forcar)} if forcar else {}
        return lambda x: tk.batch_decode(m.generate(**tk(prefixo + x, return_tensors='pt'), num_beams=4, max_new_tokens=80, **kw), skip_special_tokens=True)[0]
    return c
def torch_marian(repo, prefixo):
    def c():
        from transformers import MarianMTModel, MarianTokenizer
        tk = MarianTokenizer.from_pretrained(repo); m = MarianMTModel.from_pretrained(repo, use_safetensors=True)
        return lambda x: tk.batch_decode(m.generate(**tk(prefixo + x, return_tensors='pt'), num_beams=4, max_new_tokens=80), skip_special_tokens=True)[0]
    return c
rodar('romance-en-int8 (atual)', onnx('Xenova/opus-mt-ROMANCE-en'))
rodar('m2m100_418M-int8', onnx('Xenova/m2m100_418M', forcar='__en__', src='pt'))
rodar('tc-bible-big', torch_marian('Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa', '>>eng<< '))
for i, x in enumerate(pedidos): print(x, '|', ' | '.join(f'{k}: {v[i][:120]}' for k, v in r.items()), flush=True)
json.dump({'pedidos': pedidos, 'segundosPorPedido': tempos, **r}, open(sys.argv[1], 'w'), indent=1, ensure_ascii=False)
