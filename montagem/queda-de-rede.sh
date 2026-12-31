#!/bin/bash
# Prova de internet ruim: no meio da baixa das vozes desliga a rede por 25 s. uso: queda-de-rede.sh pasta_dados relato
f=$1/vozes/pmi/voz-motor.gguf.baixando; tam(){ adb shell "stat -c %s $f 2>/dev/null" | tr -dc 0-9; }
for i in $(seq 1 600); do t=$(tam); if [ "${t:-0}" -gt 60000000 ]; then
  adb shell "svc wifi disable; svc data disable"; echo "rede desligada com $t bytes guardados" >> "$2"; sleep 25; echo "ainda sem rede: $(tam) bytes guardados" >> "$2"
  adb shell "svc wifi enable; svc data enable"; echo "rede religada" >> "$2"; sleep 45; echo "45 s depois: $(tam) bytes (vazio = terminou)" >> "$2"; exit; fi; sleep 0.5; done
echo "queda de rede: a baixa passou antes de medir" >> "$2"
