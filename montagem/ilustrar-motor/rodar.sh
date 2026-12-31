#!/bin/bash
# No emulador: instala o APK, põe os arquivos do motor novo e do tradutor no app (com conferidos.json = SHA-256),
# roda o fluxo 20 e puxa o PNG gerado. Emulador x86_64 (CPU) não é aparelho físico.
set -uo pipefail; mkdir -p "$SAIDA/ilustrar-motor"; exec 9>"$SAIDA/ilustrar-motor/passos.txt"; BASH_XTRACEFD=9; PS4="+\t "; set -x
aqui=$(cd "$(dirname "$0")" && pwd); out="$SAIDA/ilustrar-motor"; mkdir -p "$out"; relato="$out/relato.txt"
( while sleep 45; do { date -u +%T; ps -eo etimes,args --sort=-etimes | grep -E "adb |maestro|rodar|publicar" | grep -v grep | cut -c1-160 | tail -12; free -m | sed -n 2,3p; uptime; tail -c 300 "$out/memoria.txt" 2>/dev/null; } > "$out/agora.txt" 2>&1; bash "$aqui/publicar.sh" vigia; done ) >/dev/null 2>&1 & 
pkg=com.aistudio.pdfanimado.k7m2vx
adb wait-for-device; adb shell getprop ro.build.version.release >> "$relato"; adb shell "cat /proc/meminfo | head -3; grep -m1 flags /proc/cpuinfo" >> "$relato"
adb shell wm size 720x1560; adb shell wm density 280; sleep 3
adb install -r "$SAIDA/pdf-animado-android-x86_64.apk" >> "$relato" 2>&1 || { echo "instalação falhou" >> "$relato"; exit 1; }
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 15; adb shell am force-stop $pkg
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device
dados=/data/user/0/$pkg/files; uid=$(adb shell stat -c %u /data/data/$pkg | tr -d '\r')
adb push "$GITHUB_WORKSPACE/montagem/consentimento-teste.json" $dados/pdfanimado-legal-consent.json >/dev/null
echo '{"idioma":"pt"}' > /tmp/pmi-idioma.json; adb push /tmp/pmi-idioma.json $dados/pmi-idioma.json >/dev/null
adb shell mkdir -p $dados/motor-sdcpp-v1 $dados/tradutor-pt-en-v1
for f in /mnt/m/motor/*; do adb push "$f" $dados/motor-sdcpp-v1/ >/dev/null || echo "push falhou $f" >> "$relato"; done
for f in /mnt/m/tradutor/*; do adb push "$f" $dados/tradutor-pt-en-v1/ >/dev/null; done
adb shell chown -R $uid:$uid $dados; adb shell restorecon -R $dados; adb shell ls -l $dados/motor-sdcpp-v1 $dados/tradutor-pt-en-v1 >> "$relato"
adb unroot >/dev/null 2>&1; sleep 3; adb wait-for-device
command -v maestro >/dev/null || { curl -Ls https://get.maestro.mobile.dev | bash >/dev/null 2>&1; export PATH="$PATH:$HOME/.maestro/bin"; }
adb logcat -c; (adb logcat -b main,system,crash -v time PdfAnimadoImagem:V ReactNativeJS:V AndroidRuntime:E lowmemorykiller:V ActivityManager:I libc:V DEBUG:V crash_dump64:V tombstoned:V linker:W "*:S" > "$out/logcat.txt" &)
( i=0; while true; do sleep 120; i=$((i+1)); adb exec-out screencap -p > "$out/tela-$(printf %03d $i).png" 2>/dev/null; done ) &
telas=$!
( while true; do adb shell "pid=\$(pidof $pkg); [ -n \"\$pid\" ] && grep -E 'VmRSS|RssAnon|RssFile|VmHWM' /proc/\$pid/status | tr '\n' ' '" 2>/dev/null | sed "s/^/$(date +%s) /" >> "$out/memoria.txt"; echo >> "$out/memoria.txt"; sleep 5; done ) &
amostra=$!
t0=$(date +%s)
( sleep 60; while adb shell pidof $pkg >/dev/null; do sleep 5; done; echo "o app fechou sozinho em $(( $(date +%s) - t0 )) s" >> "$relato"; sleep 8; touch /tmp/caiu ) & vigia=$!
maestro test "$aqui/20-ilustrar-motor-novo.yaml" --test-output-dir "$out/maestro" >> "$relato" 2>&1; st=$?
echo "maestro saída $st, $(( $(date +%s) - t0 )) s" >> "$relato"; 
# O robô só toca em Gerar. A imagem é vigiada pelo arquivo no aparelho, e o andamento sai a cada 3 min.
ok=1; for i in $(seq 1 560); do
  n=$(adb shell "su 0 ls $dados/ilustrar-resultados 2>/dev/null" | grep -c '\.json')
  if [ "${n:-0}" -ge 1 ]; then echo "imagem pronta em $(( $(date +%s) - t0 )) s" >> "$relato"; ok=0; break; fi
  [ -e /tmp/caiu ] && break
  if [ $st != 0 ] && [ $i -gt 4 ]; then echo 'o robo nao chegou ao fim do roteiro' >> "$relato"; break; fi
  adb get-state >/dev/null 2>&1 || { echo 'o emulador caiu' >> "$relato"; break; }
  if [ $((i%9)) = 0 ]; then echo "$(( $(date +%s) - t0 )) s: $(tail -2 "$out/memoria.txt" | tr '\n' ' ') $(adb shell "su 0 lsof -p \$(pidof $pkg) 2>/dev/null" | grep -o 'libpdfanimado_imagem[a-z_]*.so' | sort -u | tr '\n' ' ') $(adb shell top -b -n1 -m2 | tail -2 | tr '\n' '|')" >> "$relato"; fi
  sleep 15; done
sleep 6; adb exec-out screencap -p > "$out/20-resultado.png"; st=$ok
kill $amostra $telas $vigia 2>/dev/null
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device
adb shell ls -l /data/tombstones >> "$relato" 2>&1; adb pull /data/tombstones "$out/" >/dev/null 2>&1; rm -f "$out"/tombstones/*.pb
adb shell ls -l $dados/ilustrar-resultados >> "$relato" 2>&1
for f in $(adb shell ls $dados/ilustrar-resultados | tr -d '\r'); do adb pull $dados/ilustrar-resultados/$f "$out/" >/dev/null 2>&1; done
grep -iE "PdfAnimadoImagem|FATAL|AndroidRuntime|lowmemory|Killing" "$out/logcat.txt" | tail -400 > "$out/logcat-filtrado.txt"; tail -c 20000000 "$out/logcat.txt" > "$out/l.tmp" && mv "$out/l.tmp" "$out/logcat.txt"
kill $(jobs -p) 2>/dev/null; pkill -f 'adb logcat'; pkill -f publicar.sh; exit $st
