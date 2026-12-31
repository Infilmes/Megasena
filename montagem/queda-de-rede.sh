#!/bin/bash
# Prova de internet ruim: no meio da baixa das vozes desliga a rede por 25 s. uso: queda-de-rede.sh pasta_dados relato
# Roda dentro do aparelho (su), porque nesta hora o adb já não é root e a baixa é rápida demais para medir de fora.
cat > /tmp/queda.sh <<'D'
f=$1/vozes/pmi/voz-motor.gguf.baixando; tam(){ stat -c %s $f 2>/dev/null; }
i=0; while [ $i -lt 30000 ]; do t=$(tam); if [ "${t:-0}" -gt 20000000 ]; then
  svc wifi disable; svc data disable; echo "rede desligada com $t bytes guardados"; sleep 25; echo "ainda sem rede: $(tam) bytes guardados"
  svc wifi enable; svc data enable; echo "rede religada"; j=0; while [ $j -lt 180 ] && [ -e $f ]; do n=$(tam); [ $((j%15)) = 0 ] && echo "$j s depois de religar: $n bytes"; sleep 1; j=$((j+1)); done
  [ -e $f.ok ] || ls -la $1/vozes/pmi; ls $1/vozes/pmi/voz-motor.gguf.ok && echo "voz-motor terminou $j s depois de religar"; exit; fi; sleep 0.05; i=$((i+1)); done
echo "queda de rede: nao viu a baixa"
D
adb push /tmp/queda.sh /data/local/tmp/queda.sh >/dev/null 2>&1; adb shell "su 0 sh /data/local/tmp/queda.sh $1" >> "$2" 2>&1
