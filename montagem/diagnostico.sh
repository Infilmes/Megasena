#!/bin/bash
# Leva o app até "PDF importado" e tira a árvore de peças do Android (posição e tamanho de cada uma).
set -uo pipefail
python3 - <<'PY'
p='montagem/fluxos/01-pdf-animado.yaml';s=open(p).read();m='- takeScreenshot: 01-pdf-animado-pdf-importado\n';open(p,'w').write(s[:s.index(m)+len(m)])
PY
echo '^01' > montagem/fluxos-filtro
timeout 900 bash montagem/telas-android.sh
timeout 30 adb shell wm size > "$SAIDA/tela.txt"; timeout 30 adb shell wm density >> "$SAIDA/tela.txt"
timeout 60 adb shell dumpsys activity com.aistudio.pdfanimado.k7m2vx > "$SAIDA/arvore.txt" 2>&1
timeout 30 adb exec-out screencap -p > "$SAIDA/agora.png"
exit 0
