"""Roda uma parte .tflite por vez com o intérprete do TensorFlow Lite 2.17 (mesma versão do
TensorFlowLiteC 2.17.0 usado pelo react-native-fast-tflite no iPhone). Entradas e saídas na ordem
de índice do subgrafo 0, exatamente como o fast-tflite faz. Protocolo: uma linha JSON por pedido."""
import gc, json, resource, sys, time
import numpy as np
import tensorflow as tf

def rss():
    for l in open('/proc/self/status'):
        if l.startswith('VmRSS:'):
            return int(l.split()[1]) * 1024
    return 0

atual = None
pico = {}
for linha in sys.stdin:
    p = json.loads(linha)
    try:
        if p['op'] == 'carregar':
            atual = None; gc.collect()
            t = time.time()
            dados = open(p['arquivo'], 'rb').read()  # como o fast-tflite: arquivo inteiro na memória
            it = tf.lite.Interpreter(model_content=dados, num_threads=p.get('threads', 4))
            it.allocate_tensors()
            atual = (it, dados, p['nome'])
            fmt = lambda d: {'nome': d['name'], 'forma': [int(x) for x in d['shape']], 'tipo': np.dtype(d['dtype']).name, 'indice': int(d['index'])}
            r = {'entradas': [fmt(d) for d in it.get_input_details()], 'saidas': [fmt(d) for d in it.get_output_details()], 'segundos': time.time() - t, 'rss': rss()}
        elif p['op'] == 'rodar':
            it, _, nome = atual
            t = time.time()
            for d, arq in zip(it.get_input_details(), p['entradas'], strict=True):
                it.set_tensor(d['index'], np.fromfile(arq, '<f4').reshape(d['shape']).astype(d['dtype']))
            it.invoke()
            saidas = []
            for i, d in enumerate(it.get_output_details()):
                arq = p['saida'] + f'.{i}.bin'
                np.ascontiguousarray(it.get_tensor(d['index']), np.float32).tofile(arq)
                saidas.append(arq)
            r = {'saidas': saidas, 'segundos': time.time() - t, 'rss': rss()}
            pico[nome] = max(pico.get(nome, 0), r['rss'])
        elif p['op'] == 'liberar':
            atual = None; gc.collect(); r = {'rss': rss()}
        elif p['op'] == 'pico':
            r = {'porParte': pico, 'maxrss': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024}
        else:
            r = {'erro': 'op desconhecida'}
    except Exception as e:  # noqa
        r = {'erro': repr(e)}
    print(json.dumps(r), flush=True)
