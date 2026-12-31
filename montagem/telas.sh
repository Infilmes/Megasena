#!/bin/bash
# Grava em vídeo (simctl recordVideo) a execução dos fluxos Maestro de fluxos/: 00-aceite aceita os termos na Conta
# e cada fluxo seguinte abre uma tela pelo "Menu lateral" e toca de verdade os controles dela, fotografando cada grupo.
# Uso: telas.sh <udid> <bundle> <pasta-de-saída> [família]   (família padrão: nome do simulador, ex.: iPhone_16_Pro)
# Saída: video-<família>.mp4, os PNGs, log-<fluxo>.txt e relato.txt (rc de cada fluxo).
set -uo pipefail
udid="$1"; bundle="$2"; out="$3"
raiz="$(pwd)"; aqui="$(cd "$(dirname "$0")" && pwd)"; fluxos="$aqui/fluxos"
mkdir -p "$out"; out="$(cd "$out" && pwd)"; cd "$out"
nome=$(xcrun simctl list devices | grep -F "$udid" | head -1 | sed -E 's/^[[:space:]]*(.*) \([0-9A-Fa-f-]{36}\).*/\1/')
familia="${4:-$(printf '%s' "${nome:-simulador}" | tr -c 'A-Za-z0-9._-' '_' | sed 's/_*$//')}"
marca="$out/.inicio"; : > "$marca"; relato="$out/relato.txt"
{ echo "aparelho: ${nome:-?} ($udid)"; echo "bundle: $bundle"; echo "início: $(date -u)"; } > "$relato"

# Depois de ligar, o iPhone simulado passa minutos se arrumando (carga 200+ em 4 núcleos) e os toques se perdem: espera acalmar.
sudo mdutil -a -i off >/dev/null 2>&1 || true
for i in $(seq 1 40); do c=$(sysctl -n vm.loadavg | awk '{print int($2)}'); [ "$c" -lt 15 ] && break; sleep 30; done
{ echo "carga antes de testar: $(sysctl -n vm.loadavg) (esperou $((i*30)) s)"; ps -Aro pcpu,comm | head -12; } >> "$relato"

# Microfone e reconhecimento de fala liberados de antemão (os fluxos ainda tocam "Allow"/"Permitir" se o diálogo aparecer).
# "speech-recognition" é um dos serviços aceitos por "xcrun simctl privacy" (lista em "xcrun simctl help privacy").
xcrun simctl privacy "$udid" grant microphone "$bundle" >/dev/null 2>&1 || echo "aviso: não consegui liberar o microfone pelo simctl" >> "$relato"
if xcrun simctl help privacy 2>&1 | grep -q 'speech-recognition'; then
  xcrun simctl privacy "$udid" grant speech-recognition "$bundle" >/dev/null 2>&1 || echo "aviso: não consegui liberar o reconhecimento de fala pelo simctl" >> "$relato"
else
  # Sem esse serviço no simctl: grava a permissão no banco do próprio simulador (só teste).
  tcc="$HOME/Library/Developer/CoreSimulator/Devices/$udid/data/Library/TCC/TCC.db"
  sqlite3 "$tcc" "INSERT OR REPLACE INTO access (service,client,client_type,auth_value,auth_reason,auth_version) VALUES ('kTCCServiceSpeechRecognition','$bundle',0,2,2,1);" 2>> "$relato" && echo "fala: permissão gravada no simulador" >> "$relato" || echo "aviso: fala sem permissão" >> "$relato"
fi

# Reprodutor: o seletor de arquivos do iOS não é automatizável, então coloca amostras na biblioteca do app
# (Documents/pdfanimado-media-library-v1, formato de mediaLibrary.ts) só se ela ainda estiver vazia.
semear_midia(){
  local amostras="" d dados lib
  for d in "${AMOSTRAS:-}" "$raiz/PDF-Animado/mobile-expo/midiaAmostras" "$aqui/../PDF-Animado/mobile-expo/midiaAmostras"; do
    [ -n "$d" ] && [ -f "$d/rapido.mp4" ] && { amostras="$d"; break; }
  done
  [ -n "$amostras" ] || { echo "mídia: amostras não encontradas (defina AMOSTRAS)"; return; }
  xcrun simctl terminate "$udid" "$bundle" >/dev/null 2>&1 || true
  dados=$(xcrun simctl get_app_container "$udid" "$bundle" data 2>/dev/null) || { echo "mídia: app não instalado"; return; }
  lib="$dados/Documents/pdfanimado-media-library-v1"
  if [ -f "$lib/slot-0.json" ] || [ -f "$lib/slot-1.json" ]; then
    # Biblioteca já existe: só acrescenta o vídeo com fala (legenda pela fala), numa revisão nova, se ainda não estiver lá.
    [ -f "$amostras/fala-pt.mp4" ] || { echo "mídia: biblioteca mantida (sem fala-pt.mp4)"; return; }
    id=$(uuidgen | tr 'A-F' 'a-f'); cp "$amostras/fala-pt.mp4" "$lib/$id.mp4"
    python3 - "$lib" "$id" <<'PY' || rm -f "$lib/$id.mp4"
import json,os,sys
lib,id=sys.argv[1],sys.argv[2];best=None
for i in (0,1):
    p=os.path.join(lib,'slot-%d.json'%i)
    try: v=json.load(open(p))
    except Exception: continue
    if v.get('version')==1 and isinstance(v.get('revision'),int) and v['revision']%2==i and (best is None or v['revision']>best['revision']): best=v
if best is None: sys.exit(1)
if any(x.get('name')=='amostra-fala.mp4' for x in best['items']): os.remove(os.path.join(lib,id+'.mp4')); print('mídia: biblioteca já tinha amostra-fala.mp4'); sys.exit(0)
best['revision']+=1; best['items'].append({'id':id,'name':'amostra-fala.mp4','kind':'video','file':id+'.mp4'})
open(os.path.join(lib,'slot-%d.json'%(best['revision']%2)),'w').write(json.dumps(best,separators=(',',':')))
print('mídia: amostra-fala.mp4 acrescentada à biblioteca existente')
PY
    return
  fi
  mkdir -p "$lib"
  local itens="" sep="" arq tipo rotulo id ext
  for par in "fala-pt.mp4:video:amostra-fala.mp4" "rapido.mp4:video:amostra-video.mp4" "clip.mov:video:amostra-clipe.mov" "cbr.mp3:audio:amostra-audio.mp3"; do
    IFS=: read -r arq tipo rotulo <<< "$par"; [ -f "$amostras/$arq" ] || continue
    id=$(uuidgen | tr 'A-F' 'a-f'); ext="${arq##*.}"
    cp "$amostras/$arq" "$lib/$id.$ext"
    itens="$itens$sep{\"id\":\"$id\",\"name\":\"$rotulo\",\"kind\":\"$tipo\",\"file\":\"$id.$ext\"}"; sep=","
  done
  printf '{"version":1,"revision":1,"items":[%s]}' "$itens" > "$lib/slot-1.json"
  echo "mídia: biblioteca semeada com amostras de $amostras"
}
semear_midia >> "$relato" 2>&1

video="$out/video-$familia.mp4"
xcrun simctl io "$udid" recordVideo --codec=h264 --force "$video" > "$out/gravacao.log" 2>&1 &
grav=$!; sleep 3

# Aceite dos termos gravado direto nos Documentos do app (o toque na aba Conta falhou em 3 rodadas, conforme o aparelho).
cont="$(xcrun simctl get_app_container "$udid" "$bundle" data 2>/dev/null || true)"
if [ -n "$cont" ] && [ -s "$aqui/consentimento-teste.json" ]; then mkdir -p "$cont/Documents" && cp "$aqui/consentimento-teste.json" "$cont/Documents/pdfanimado-legal-consent.json" && echo "aceite: gravado nos Documentos do app" >> "$relato"; fi
[ -n "$cont" ] && mkdir -p "$cont/Documents" && echo '{"idioma":"pt"}' > "$cont/Documents/pmi-idioma.json"
# Leitor: PDF fictício na biblioteca do app (o seletor de arquivos do iOS não é automatizável) para o teste de assinatura.
if [ -n "$cont" ] && [ -s "$aqui/contrato-teste.pdf" ]; then
  mkdir -p "$cont/Documents/pdfanimado-leitor-v1" && cp "$aqui/contrato-teste.pdf" "$cont/Documents/pdfanimado-leitor-v1/contrato-teste.pdf"
  python3 - "$cont/Documents/pdfanimado-leitor-v1" <<'PY' && echo "leitor: contrato de teste na biblioteca" >> "$relato"
import json,os,sys,hashlib,datetime
d=sys.argv[1];pdf=os.path.join(d,'contrato-teste.pdf');bib=os.path.join(d,'biblioteca.json')
try: lista=json.load(open(bib)).get('livros',[])
except Exception: lista=[]
i=hashlib.sha256(open(pdf,'rb').read()).hexdigest()
lista=[x for x in lista if x.get('id')!=i]
lista.insert(0,{'id':i,'titulo':'Contrato de teste','arquivo':'file://'+pdf,'capa':None,'paginas':1,'ultimaPagina':0,'abertoEm':datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%S.000Z')})
json.dump({'versao':1,'livros':lista},open(bib,'w'))
PY
fi
# Telas PMI rolam por inteiro: cópia dos roteiros que procura nos dois sentidos (run 52447842777).
fl=$(mktemp -d); cp -r "$fluxos/." "$fl/"; fluxos="$fl"
python3 - "$fl" <<'PY'
import sys,glob,re,os
for p in glob.glob(sys.argv[1]+'/**/*.yaml',recursive=True):
    s=open(p).read();n=s
    lado=os.path.basename(p).startswith('02')
    # Telas PMI rolam por inteiro: cada busca tenta primeiro o sentido do roteiro e depois o contrário.
    def dois(m):
        b=m.group(0).rstrip('\n')+'\n'+('' if 'speed:' in m.group(0) else '    speed: 75\n');d=re.search(r'direction: (UP|DOWN)',b)
        if not d:return b
        alvo=re.search(r'^      ((?:text|id): .*)$',b,re.M)
        if lado and alvo and '3d-viewport' not in b:
            # Criar em 3D: o arrasto do Maestro parte do centro, em cima do Viewport, e gira a cena em vez de rolar. Rola pela margem.
            def rola(de,ate,n):return '- repeat:\n    while:\n      notVisible:\n        '+alvo.group(1)+'\n    times: '+str(n)+'\n    commands:\n      - swipe:\n          start: "98%, '+de+'%"\n          end: "98%, '+ate+'%"\n          duration: 350\n'
            desce,sobe=('78','38'),('38','78')
            x,y=(desce,sobe) if d.group(1)=='DOWN' else (sobe,desce)
            return rola(*x,8)+rola(*y,14)
        ida=re.sub(r'timeout: \d+','timeout: 25000',b)
        if 'optional: true' not in ida:ida=ida.rstrip('\n')+'\n    optional: true\n'
        volta=b.replace(d.group(0),'direction: '+('DOWN' if d.group(1)=='UP' else 'UP'));t=re.search(r'timeout: (\d+)',volta)
        if t:volta=volta.replace(t.group(0),'timeout: 40000')
        # Só a ida centraliza: na volta, centralizar tirava da tela o que já estava achado (run 52523161953).
        volta=re.sub(r'    centerElement: true\n','',volta)
        return ida+volta
    n=re.sub(r'^- scrollUntilVisible:\n(?:    .*\n)+',dois,n,flags=re.M)
    # O Maestro refaz as permissões ao abrir o app e deixava a fala negada (run 52569864600).
    if os.path.basename(p).startswith('04'):n=re.sub(r'^- launchApp:\n','- launchApp:\n    permissions: { all: allow, speech: allow }\n',n,flags=re.M)
    if n!=s:open(p,'w').write(n)
PY
echo "--- fluxos" >> "$relato"
# Raio X: a cada 40 s mede o app; se o fio do JavaScript passar de 85% de uso, guarda onde ele está
# (run 52555682653: Áudio/Voz ficou uns 5 min travado no iPhone).
raiox(){ mkdir -p "$out/raiox"; while sleep 40; do
  pid=$(xcrun simctl spawn "$udid" launchctl list 2>/dev/null | grep "UIKitApplication:$bundle" | awk '{print $1}' | grep -E '^[0-9]+$' | head -1); [ -n "$pid" ] || continue
  h=$(date -u +%H%M%S); echo "$h $(ps -o %cpu=,rss=,state= -p "$pid") carga $(sysctl -n vm.loadavg)" >> "$out/raiox/uso.txt"
  c=$(ps -o %cpu= -p "$pid" | cut -d. -f1 | tr -d ' ')
  [ "${c:-0}" -ge 85 ] && [ "$(ls "$out/raiox" | wc -l)" -lt 40 ] && sample "$pid" 2 -file "$out/raiox/$h.txt" >/dev/null 2>&1
done; }
raiox & rx=$!; trap 'kill $rx 2>/dev/null' EXIT
for f in "$fluxos"/[0-9]*.yaml; do
  n=$(basename "$f" .yaml)
  if [ -s "$aqui/fluxos-filtro" ] && ! echo "$n" | grep -Eq "$(cat "$aqui/fluxos-filtro")"; then continue; fi
  # 08-telao cria 3 cenas (ilustra no aparelho) e 04 espera a legenda pela fala: limite maior.
  lim=3300; case "$n" in 08-*) lim=4200;; 04-*) lim=3600;; 1[456]-*) lim=5400;; 17-*) lim=9000;; esac
  rodar() {
  MAESTRO_DRIVER_STARTUP_TIMEOUT=300000 perl -e 'alarm shift; exec @ARGV' "$lim" maestro --device "$udid" test -e APP_ID="$bundle" \
    --test-output-dir "$out/maestro/$n" "$f" > "$out/log-$n.txt" 2>&1; rc=$?; }
  rodar
  # Ferramenta caiu sem nenhum passo do app reprovado (nada marcado FAILED): repete uma vez e deixa registrado.
  if [ $rc -ne 0 ] && ! grep -q 'FAILED' "$out/log-$n.txt"; then echo "$n tentativa 1 rc=$rc (queda da ferramenta, sem passo reprovado)" >> "$relato"; cp "$out/log-$n.txt" "$out/queda-$n.txt"
    # A ferramenta não conseguiu ligar (run 52725097570, grupo f): reinicia o simulador e tenta de novo.
    for v in 2 3; do xcrun simctl shutdown "$udid" >/dev/null 2>&1; sleep 5; xcrun simctl boot "$udid" >/dev/null 2>&1; perl -e 'alarm shift; exec @ARGV' 600 xcrun simctl bootstatus "$udid" >/dev/null 2>&1; sleep 20; rodar
      { [ $rc -eq 0 ] || grep -q 'FAILED' "$out/log-$n.txt"; } && break; echo "$n tentativa $v rc=$rc (queda da ferramenta)" >> "$relato"; done; fi
  case "$n" in 16-*) mkdir -p "$out/videos"; cp "$(xcrun simctl get_app_container "$udid" "$bundle" data 2>/dev/null)"/Documents/videos/*.mp4 "$out/videos/" 2>/dev/null; ls -la "$out/videos" >> "$relato";; esac
  echo "$n rc=$rc" >> "$relato"
  sqlite3 "$HOME/Library/Developer/CoreSimulator/Devices/$udid/data/Library/TCC/TCC.db" "SELECT service,auth_value FROM access WHERE client='$bundle';" 2>/dev/null | tr '\n' ' ' >> "$out/permissoes.txt"; echo "<- depois de $n" >> "$out/permissoes.txt"
  [ $rc -ne 0 ] && grep -E 'FAILED|Failed|Error|❌' "$out/log-$n.txt" | tail -3 | sed 's/^/    /' >> "$relato"
done

kill -INT "$grav" 2>/dev/null; wait "$grav" 2>/dev/null

# takeScreenshot grava na pasta de artefatos (versões novas) ou na pasta atual/dos fluxos (antigas): junta tudo aqui.
find "$out/maestro" "$fluxos" -name '*.png' -newer "$marca" -exec mv -f {} "$out/" \; 2>/dev/null
rm -rf "$out/maestro" "$marca"
echo "--- fotos" >> "$relato"; find "$out" -maxdepth 1 -name '*.png' -exec basename {} \; | sort >> "$relato"
echo "--- vídeo" >> "$relato"
if [ -s "$video" ]; then echo "$(basename "$video") $(du -h "$video" | cut -f1)" >> "$relato"; else echo "vídeo não gerado (ver gravacao.log)" >> "$relato"; fi
echo "fim: $(date -u)" >> "$relato"
cat "$relato"
