# Abre cada tela principal pelo menu lateral (rótulos de acessibilidade reais do app) e fotografa.
import json, subprocess, sys, time, os
udid, bundle, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
def sh(*a, check=True):
    return subprocess.run(list(a), capture_output=True, text=True, check=check)
def shot(name):
    sh('xcrun', 'simctl', 'io', udid, 'screenshot', f'{out}/{name}.png')
def elementos():
    r = sh('idb', 'ui', 'describe-all', '--udid', udid, '--json', check=False)
    try:
        d = json.loads(r.stdout)
    except Exception:
        d = [json.loads(l) for l in r.stdout.splitlines() if l.strip().startswith('{')]
    return d if isinstance(d, list) else [d]
def tocar(rotulo):
    for e in elementos():
        if (e.get('AXLabel') or '').strip() == rotulo:
            f = e['frame']
            sh('idb', 'ui', 'tap', '--udid', udid, str(int(f['x'] + f['width'] / 2)), str(int(f['y'] + f['height'] / 2)))
            return True
    return False
def reabrir():
    sh('xcrun', 'simctl', 'terminate', udid, bundle, check=False)
    sh('xcrun', 'simctl', 'launch', udid, bundle)
    time.sleep(9)
telas = ['Leitor', 'Reprodutor de áudio e vídeo', 'Criar meu e-book', 'Criar meu PDF Animado', 'Ilustrar',
         'Criar em 3D', 'Animar', 'Vozes', 'Conta']
relato = {}
reabrir(); shot('00-Estudio')
with open(f'{out}/00-Estudio-elementos.json', 'w') as f: json.dump(elementos(), f, ensure_ascii=False, indent=1)
for i, t in enumerate(telas, 1):
    reabrir()
    if not tocar('Menu lateral'):
        relato[t] = 'menu lateral não encontrado'; continue
    time.sleep(2)
    if not tocar(t):
        relato[t] = 'item do menu não encontrado'; shot(f'{i:02d}-menu-sem-{t}'); continue
    time.sleep(6)
    nome = f'{i:02d}-' + t.replace(' ', '_').replace('/', '-')
    shot(nome)
    with open(f'{out}/{nome}-elementos.json', 'w') as f: json.dump(elementos(), f, ensure_ascii=False, indent=1)
    vivo = sh('xcrun', 'simctl', 'spawn', udid, 'launchctl', 'list', check=False).stdout
    relato[t] = 'capturada' + ('' if bundle in vivo else ' (APP FECHOU depois do toque)')
json.dump(relato, open(f'{out}/relato-telas.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(relato, ensure_ascii=False, indent=1))
