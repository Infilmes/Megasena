"""Compara tradutores PT->EN abertos com licença comercial em 30 pedidos de criação (gírias, erros de digitação,
fotografia, moda): recall de termos obrigatórios por pedido, tempo e memória no CPU (2 threads, como um celular)."""
import json, resource, sys, time
from pathlib import Path
import torch
torch.set_num_threads(2)
nome, saida = sys.argv[1], Path(sys.argv[2]); saida.mkdir(parents=True, exist_ok=True)
pedidos = json.load(open(Path(__file__).with_name('pedidos30.json')))
SIS = ('You translate Brazilian Portuguese descriptions of images into natural English for an image generator. '
       'Keep every detail (people, age, clothes, brands, colors, numbers, camera, lens, light, style). '
       'Understand slang and typos. Output only the English description, nothing else.')
if nome.startswith('Qwen'):
    from transformers import AutoModelForCausalLM, AutoTokenizer
    tok = AutoTokenizer.from_pretrained(nome); m = AutoModelForCausalLM.from_pretrained(nome, torch_dtype=torch.bfloat16 if '4B' in nome else torch.float32).eval()
    def tr(t):
        txt = tok.apply_chat_template([{'role': 'system', 'content': SIS}, {'role': 'user', 'content': t}], add_generation_prompt=True, enable_thinking=False, tokenize=False)
        ids = tok(txt, return_tensors='pt').input_ids
        out = m.generate(ids, max_new_tokens=200, do_sample=False)
        return tok.decode(out[0, ids.shape[1]:], skip_special_tokens=True).strip()
elif 'm2m100' in nome:
    from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer
    tok = M2M100Tokenizer.from_pretrained(nome); tok.src_lang = 'pt'; m = M2M100ForConditionalGeneration.from_pretrained(nome).eval()
    def tr(t):
        out = m.generate(**tok(t, return_tensors='pt'), forced_bos_token_id=tok.get_lang_id('en'), num_beams=4, max_new_tokens=256)
        return tok.batch_decode(out, skip_special_tokens=True)[0]
else:
    from transformers import MarianMTModel, MarianTokenizer
    tok = MarianTokenizer.from_pretrained(nome); m = MarianMTModel.from_pretrained(nome).eval()
    def tr(t):
        out = m.generate(**tok(t, return_tensors='pt'), num_beams=4, max_new_tokens=256)
        return tok.batch_decode(out, skip_special_tokens=True)[0]
rel = {'modelo': nome, 'parametros': sum(p.numel() for p in m.parameters()), 'casos': []}; acertos = total = 0; t0 = time.time()
with torch.no_grad():
    for pt, termos in pedidos:
        t = time.time(); en = tr(pt); dt = time.time() - t
        achou = [k for k in termos if k.lower() in en.lower()]
        acertos += len(achou); total += len(termos)
        rel['casos'].append({'pt': pt, 'en': en, 'segundos': dt, 'faltaram': [k for k in termos if k not in achou]})
        print(round(dt, 1), en, flush=True)
rel.update({'recall': acertos / total, 'segundosTotal': time.time() - t0, 'picoGB': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6})
json.dump(rel, open(saida / ('trad-' + nome.replace('/', '_') + '.json'), 'w'), ensure_ascii=False, indent=1)
print('RECALL', rel['recall'], rel['segundosTotal'], rel['picoGB'])
