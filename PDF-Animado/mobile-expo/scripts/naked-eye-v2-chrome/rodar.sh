#!/bin/sh
# Provas do Naked Eye v2 no Chrome sem tela (WebGPU por SwiftShader, só processador).
# Uso: sh rodar.sh <pasta de saída>   (cena fictícia)  |  ENTRADA=<pasta de profundidade.ts> CASO=<nome> sh rodar.sh <saída>
set -e
cd "$(dirname "$0")"
SAIDA="${1:-$(pwd)/saida}"
PORTA=${PORTA:-8766} node server.mjs "$SAIDA" & SRV=$!
sleep 1
timeout ${TEMPO:-1500} google-chrome --headless=new --no-sandbox --enable-unsafe-webgpu --enable-features=Vulkan --use-vulkan=swiftshader --use-webgpu-adapter=swiftshader --disable-vulkan-surface --window-size=540,960 --enable-logging=stderr --v=0 "http://127.0.0.1:${PORTA:-8766}/${CASO:+?caso=$CASO}" >"$SAIDA/chrome-${CASO:-ficticia}.log" 2>&1 & CH=$!
wait $SRV || true
kill $CH 2>/dev/null || true
