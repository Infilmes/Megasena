#!/bin/bash
set -uo pipefail
r="$SAIDA/relato.txt"; pkg=com.aistudio.pdfanimado.k7m2vx
vivo(){ [ "$(timeout 20 adb get-state 2>/dev/null)" = device ]; }
foto(){ sleep 1.5; timeout 30 adb exec-out screencap -p > "$SAIDA/$1.png" 2>/dev/null; if vivo; then echo "$1 ok $(date +%T)" >> "$r"; else echo "$1 CAIU $(date +%T)" >> "$r"; exit 0; fi; }
adb install -r "$RUNNER_TEMP/app.apk" >> "$r" 2>&1
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device; d=/data/user/0/$pkg/files; u=$(adb shell stat -c %u /data/data/$pkg | tr -d '\r')
adb shell mkdir -p $d; adb push montagem/consentimento-teste.json $d/pdfanimado-legal-consent.json >/dev/null; adb shell chown -R $u:$u $d; adb shell restorecon -R $d
adb logcat -c; adb logcat -v time > "$SAIDA/logcat.txt" 2>&1 &
T=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); W=${T%x*}; H=${T#*x}; echo "tela $T" >> "$r"
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 14; foto 00-inicio
for i in 1 2 3 4 5 6 7 8; do timeout 20 adb shell input swipe $((W/2)) $((H*6/10)) $((W/2)) $((H*5/10)) 500; foto "0$i-rola"; done
timeout 20 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb pull /sdcard/u.xml "$SAIDA/u.xml" >/dev/null 2>&1; foto 09-arvore
timeout 20 adb shell screenrecord --time-limit 5 /sdcard/v.mp4; foto 10-gravou
for i in 1 2 3; do timeout 20 adb shell input swipe $((W/2)) $((H*7/10)) $((W/2)) $((H*2/10)) 200; done; foto 11-rapido
echo fim >> "$r"; pkill -f "adb logcat"; exit 0
