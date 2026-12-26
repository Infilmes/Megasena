"""Roda um comando e amostra /proc/<pid>/status a cada 0,2 s: pico de RssAnon (memória própria, a que conta no
iOS/Android), RssFile (páginas do arquivo mapeado, que o sistema pode descartar) e VmHWM; marca as etapas pelo log."""
import json, subprocess, sys, threading, time
saida, cmd = sys.argv[1], sys.argv[2:]
p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
t0 = time.time(); amostras = []; etapas = []; linhas = []
def ler():
    for l in p.stdout:
        linhas.append(l)
        for k in ('encode_prompt completed', 'sample completed', 'vae_decode completed', 'loading tensors completed'):
            if k in l: etapas.append({'t': round(time.time() - t0, 1), 'evento': k, 'linha': l.strip()[:160]})
th = threading.Thread(target=ler); th.start()
while p.poll() is None:
    try:
        st = dict(x.split(':', 1) for x in open(f'/proc/{p.pid}/status').read().splitlines() if ':' in x)
        kb = lambda k: int(st.get(k, '0 kB').split()[0])
        amostras.append((round(time.time() - t0, 1), kb('RssAnon'), kb('RssFile'), kb('VmRSS')))
    except Exception: pass
    time.sleep(0.2)
th.join()
pico = lambda i: max((a[i] for a in amostras), default=0) / 1e6
fases = []
ini = 0
for e in etapas:
    seg = [a for a in amostras if ini <= a[0] <= e['t']]
    fases.append({'ate': e['evento'], 'picoRssAnonGB': round(max((a[1] for a in seg), default=0) / 1e6, 2), 'picoRssFileGB': round(max((a[2] for a in seg), default=0) / 1e6, 2), 'segundos': round(e['t'] - ini, 1)}); ini = e['t']
rel = {'cmd': ' '.join(cmd)[:300], 'saida': p.returncode, 'segundos': round(time.time() - t0, 1), 'picoRssAnonGB': round(pico(1), 2), 'picoRssFileGB': round(pico(2), 2), 'picoVmRSSGB': round(pico(3), 2), 'fases': fases}
json.dump(rel, open(saida + '.json', 'w'), indent=1); open(saida + '.log', 'w').writelines(linhas)
print(json.dumps(rel, indent=1)); sys.exit(p.returncode)
