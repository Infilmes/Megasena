#!/bin/bash
# Roda no emulador: instala o APK, semeia aceite e livro de teste, roda os fluxos e grava vídeo de cada um.
set -uo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); out="$SAIDA/telas-android"; mkdir -p "$out"; relato="$out/relato.txt"
pkg=com.aistudio.pdfanimado.k7m2vx
echo "início: $(date -u)" > "$relato"
adb wait-for-device; adb shell getprop ro.build.version.release >> "$relato"
# Tela de celular comum (411x891 dp); a padrão do emulador (320x640) escondia os botões atrás dos campos.
adb shell wm size 720x1560; adb shell wm density 280; sleep 3
adb install -r "$SAIDA/pdf-animado-android-x86_64.apk" >> "$relato" 2>&1 || { echo "instalação falhou" >> "$relato"; exit 1; }
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 15; adb exec-out screencap -p > "$out/primeira-abertura.png" 2>/dev/null; adb shell am force-stop $pkg
# Foto do ícone na lista de apps (icone-na-tela.png)
adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell input swipe 360 1200 360 300 300; sleep 3; adb exec-out screencap -p > "$out/icone-na-tela.png" 2>/dev/null; adb shell input keyevent KEYCODE_HOME
# Documentos do app (Paths.document no Android = files/). Emulador google_apis aceita adb root.
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device
dados=/data/user/0/$pkg/files; uid=$(adb shell stat -c %u /data/data/$pkg | tr -d '\r')
adb shell mkdir -p $dados/pdfanimado-leitor-v1
adb push "$aqui/consentimento-teste.json" $dados/pdfanimado-legal-consent.json >/dev/null && echo "aceite: gravado" >> "$relato"
# Emulador vem em inglês; os roteiros são em português (o 13 troca o idioma pela tela).
echo '{"idioma":"pt"}' > /tmp/pmi-idioma.json; adb push /tmp/pmi-idioma.json $dados/pmi-idioma.json >/dev/null && echo "idioma: português" >> "$relato"
adb push "$aqui/contrato-teste.pdf" $dados/pdfanimado-leitor-v1/contrato-teste.pdf >/dev/null
sha=$(sha256sum "$aqui/contrato-teste.pdf" | cut -d' ' -f1)
printf '{"versao":1,"livros":[{"id":"%s","titulo":"Contrato de teste","arquivo":"file://%s/pdfanimado-leitor-v1/contrato-teste.pdf","capa":null,"paginas":1,"ultimaPagina":0,"abertoEm":"%s"}]}' "$sha" "$dados" "$(date -u +%FT%T.000Z)" > /tmp/biblioteca.json
adb push /tmp/biblioteca.json $dados/pdfanimado-leitor-v1/biblioteca.json >/dev/null && echo "leitor: contrato de teste fictício na biblioteca" >> "$relato"
# Reprodutor: amostras de vídeo e áudio na biblioteca de mídia do app (mesmo formato do teste do iPhone).
am="${GITHUB_WORKSPACE:-.}/PDF-Animado/mobile-expo/midiaAmostras"
if [ -f "$am/rapido.mp4" ]; then
  lib=$dados/pdfanimado-media-library-v1; adb shell mkdir -p $lib; itens=""; sep=""
  for par in "fala-pt.mp4:video:amostra-fala.mp4" "rapido.mp4:video:amostra-video.mp4" "clip.mov:video:amostra-clipe.mov" "cbr.mp3:audio:amostra-audio.mp3"; do
    IFS=: read -r arq tipo rotulo <<< "$par"; [ -f "$am/$arq" ] || continue
    id=$(cat /proc/sys/kernel/random/uuid); ext="${arq##*.}"; adb push "$am/$arq" "$lib/$id.$ext" >/dev/null
    itens="$itens$sep{\"id\":\"$id\",\"name\":\"$rotulo\",\"kind\":\"$tipo\",\"file\":\"$id.$ext\"}"; sep=","
  done
  printf '{"version":1,"revision":1,"items":[%s]}' "$itens" > /tmp/slot-1.json; adb push /tmp/slot-1.json $lib/slot-1.json >/dev/null && echo "mídia: amostras na biblioteca do Reprodutor" >> "$relato"
fi
adb shell chown -R $uid:$uid $dados; adb shell restorecon -R $dados
adb unroot >/dev/null 2>&1; sleep 3; adb wait-for-device
command -v maestro >/dev/null || { curl -Ls https://get.maestro.mobile.dev | bash >/dev/null 2>&1; export PATH="$PATH:$HOME/.maestro/bin"; }
filtro=$(cat "$aqui/fluxos-filtro" 2>/dev/null || echo .)
# Os fluxos trazem o nome do app do iPhone como padrão (e esse padrão vence o -e). Cópia com o nome Android.
fl=$(mktemp -d); cp -r "$aqui/fluxos/." "$fl/"; grep -rl 'com.aistudio.pdfanimado.ios' "$fl" | xargs sed -i "s/com.aistudio.pdfanimado.ios/$pkg/g"
# No Android, hideKeyboard sem teclado aberto vira o botão Voltar e tira o app da tela (run 51388525817, 05 no passo 25);
# e um toque no rodapé (92%) cai na barra de navegação. Na cópia Android esses passos saem.
python3 - "$fl" <<'PY'
import sys,glob,re
for p in glob.glob(sys.argv[1]+'/**/*.yaml',recursive=True):
    s=open(p).read();n=re.sub(r'- hideKeyboard:\n(    optional: true\n)?','',s);n=re.sub(r'      - tapOn:\n          point: "50%,9[0-9]%"\n          optional: true\n','',n)
    # Telas PMI rolam por inteiro: cada busca tenta primeiro o sentido do roteiro e depois o contrário.
    def dois(m):
        b=m.group(0);d=re.search(r'direction: (UP|DOWN)',b)
        if not d:return b
        ida=re.sub(r'timeout: \d+','timeout: 25000',b)
        if 'optional: true' not in ida:ida=ida.rstrip('\n')+'\n    optional: true\n'
        volta=b.replace(d.group(0),'direction: '+('DOWN' if d.group(1)=='UP' else 'UP'));t=re.search(r'timeout: (\d+)',volta)
        if t:volta=volta.replace(t.group(0),'timeout: '+str(max(45000,int(t.group(1)))))
        return ida+volta
    n=re.sub(r'^- scrollUntilVisible:\n(?:    .*\n)+',dois,n,flags=re.M)
    if n!=s:open(p,'w').write(n)
PY
# Logcat do app gravado durante os fluxos (o Maestro enche o buffer e o "logcat -d" do fim saía vazio, run 51585209805).
adb logcat -c 2>/dev/null; adb logcat -v time ReactNativeJS:V PDFAnimadoOrt:V onnxruntime:V AndroidRuntime:E DEBUG:V libc:F '*:S' > "$out/logcat-app.txt" 2>&1 & logpid=$!
echo "memória do aparelho: $(adb shell grep MemTotal /proc/meminfo)" >> "$relato"
echo "--- fluxos" >> "$relato"
for f in "$fl"/*.yaml; do n=$(basename "$f" .yaml); echo "$n" | grep -Eq "$filtro" || continue
  # Emulador caído (run 52403977656): anota e para, em vez de esperar horas.
  [ "$(timeout 20 adb get-state 2>/dev/null)" = device ] || { echo "$n: EMULADOR CAIU antes deste roteiro" >> "$relato"; break; }
  adb shell screenrecord --time-limit 180 /sdcard/$n.mp4 & rec=$!
  rodar() { lim=1500; case "$n" in 1[456]-*|04-*) lim=3000;; esac
  case "$n" in 14-*) bash "$(dirname "$0")/queda-de-rede.sh" "$dados" "$relato" & ;; esac
  timeout -k 20 $lim maestro test -e APP_ID=$pkg --test-output-dir "$out/$n" "$f" > "$out/log-$n.txt" 2>&1; rc=$?; }
  rodar
  # Ferramenta de toque caiu sem reprovar passo nenhum: repete uma vez e deixa anotado.
  if [ $rc -ne 0 ] && ! grep -q "FAILED" "$out/log-$n.txt"; then echo "$n tentativa 1 rc=$rc (queda da ferramenta)" >> "$relato"; timeout 20 adb shell "dumpsys meminfo | grep -E 'Free RAM|Used RAM'" >> "$relato"; cp "$out/log-$n.txt" "$out/queda-$n.txt"; sleep 10; rodar; fi
  timeout 20 adb shell pkill -INT screenrecord 2>/dev/null; timeout 5 tail --pid=$rec -f /dev/null; kill $rec 2>/dev/null; sleep 2; timeout 120 adb pull /sdcard/$n.mp4 "$out/$n.mp4" >/dev/null 2>&1; timeout 20 adb shell rm -f /sdcard/$n.mp4
  echo "$n rc=$rc" >> "$relato"; [ $rc -ne 0 ] && grep -m2 "FAILED" "$out/log-$n.txt" >> "$relato"
done
# Narrações feitas pelo app (WAV de verdade, para conferir o som fora do emulador).
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device; timeout 120 adb pull $dados/narracoes "$out/narracoes" >/dev/null 2>&1; timeout 120 adb pull $dados/videos "$out/videos" >/dev/null 2>&1; timeout 60 adb pull $dados/vozes/pmi/amostras "$out/amostras" >/dev/null 2>&1; adb shell ls -la $dados/vozes/pmi >> "$relato" 2>&1; python3 - "$out/narracoes" >> "$relato" <<'PY'
# O cabeçalho de cada narração tem de dizer o tamanho certo (run 52682653212: dizia zero).
import sys,glob,os,struct
for f in glob.glob(sys.argv[1]+'/*.wav'):
    d=open(f,'rb').read(); n=struct.unpack('<I',d[40:44])[0]; print('WAV','ok' if n==len(d)-44 and n>0 else 'QUEBRADO',round(n/88200,2),'s',os.path.basename(f))
PY
 adb shell dumpsys meminfo $pkg 2>/dev/null | grep -m1 TOTAL >> "$relato"
kill $logpid 2>/dev/null; timeout 60 adb logcat -d -s ReactNativeJS:V AndroidRuntime:E PDFAnimadoOrt:V onnxruntime:V > "$out/logcat.txt" 2>&1
echo "fim: $(date -u)" >> "$relato"; cat "$relato"
