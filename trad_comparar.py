"""Compara tradutores PT->EN de licença livre em pedidos fictícios (PyTorch, só para medir qualidade):
opus-mt-ROMANCE-en (o atual, Apache-2.0), M2M100 418M (MIT) e opus-mt-tc-bible-big itc->eng (Apache-2.0)."""
import json, sys, time
from transformers import AutoTokenizer, M2M100ForConditionalGeneration, MarianMTModel, MarianTokenizer
pedidos = json.load(open('pedidos.json')); r = {}; tempos = {}
def rodar(nome, f):
    t = time.time(); r[nome] = [f(x) for x in pedidos]; tempos[nome] = round((time.time() - t) / len(pedidos), 2)
tk = MarianTokenizer.from_pretrained('Helsinki-NLP/opus-mt-ROMANCE-en'); m = MarianMTModel.from_pretrained('Helsinki-NLP/opus-mt-ROMANCE-en')
rodar('romance-en', lambda x: tk.batch_decode(m.generate(**tk(x, return_tensors='pt'), num_beams=4), skip_special_tokens=True)[0])
t2 = AutoTokenizer.from_pretrained('facebook/m2m100_418M'); m2 = M2M100ForConditionalGeneration.from_pretrained('facebook/m2m100_418M'); t2.src_lang = 'pt'
rodar('m2m100_418M', lambda x: t2.batch_decode(m2.generate(**t2(x, return_tensors='pt'), forced_bos_token_id=t2.get_lang_id('en'), num_beams=4), skip_special_tokens=True)[0])
n3 = 'Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa'
t3 = MarianTokenizer.from_pretrained(n3); m3 = MarianMTModel.from_pretrained(n3)
rodar('tc-bible-big', lambda x: t3.batch_decode(m3.generate(**t3('>>eng<< ' + x, return_tensors='pt'), num_beams=4), skip_special_tokens=True)[0])
for i, x in enumerate(pedidos): print(x, '|', ' | '.join(f'{k}: {v[i]}' for k, v in r.items()), flush=True)
json.dump({'pedidos': pedidos, 'segundosPorPedido': tempos, **r}, open(sys.argv[1], 'w'), indent=1, ensure_ascii=False)
