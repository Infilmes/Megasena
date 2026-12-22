"""Sonda: assinaturas e formas de entrada/saída de enc, dec, cond, x0, final (Z-Image LiteRT, lightbyte, Apache-2.0)."""
import json, sys
from pathlib import Path
from huggingface_hub import hf_hub_download
from ai_edge_litert.interpreter import Interpreter
man = json.load(open('manifesto.json')); rel = {}
for nome in ['enc', 'dec', 'final', 'cond', 'x0']:
    p = hf_hub_download(man['repo'], nome + '.tflite', revision=man['revisao'])
    it = Interpreter(p)
    d = {'principal': {'entradas': [(x['name'], x['shape'].tolist(), str(x['dtype'])) for x in it.get_input_details()],
                       'saidas': [(x['name'], x['shape'].tolist()) for x in it.get_output_details()]},
         'assinaturas': {}}
    for k, v in it.get_signature_list().items():
        r = it.get_signature_runner(k)
        d['assinaturas'][k] = {'entradas': {n: x['shape'].tolist() for n, x in r.get_input_details().items()}, 'saidas': {n: x['shape'].tolist() for n, x in r.get_output_details().items()}}
    rel[nome] = d; print(nome, json.dumps(d), flush=True)
Path('saida').mkdir(exist_ok=True); json.dump(rel, open('saida/sonda.json', 'w'), indent=1)
