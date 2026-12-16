#!/bin/bash
# Abre cada tela principal pelo menu lateral (rótulos de acessibilidade reais) com Maestro e fotografa.
set -uo pipefail
udid="$1"; bundle="$2"; out="$3"; mkdir -p "$out"; cd "$out"
telas=("Leitor" "Reprodutor de áudio e vídeo" "Criar meu e-book" "Criar meu PDF Animado" "Ilustrar" "Criar em 3D" "Animar" "Vozes" "Conta")
printf 'appId: %s\n---\n- launchApp:\n    stopApp: true\n- waitForAnimationToEnd:\n    timeout: 8000\n- takeScreenshot: "00-Estudio"\n' "$bundle" > f0.yaml
maestro --device "$udid" test f0.yaml > f0.log 2>&1 && echo "Estúdio: capturada" >> relato.txt || echo "Estúdio: FALHOU (f0.log)" >> relato.txt
i=0
for t in "${telas[@]}"; do
  i=$((i+1)); n=$(printf '%02d-%s' "$i" "$(echo "$t" | tr ' /' '__')")
  printf 'appId: %s\n---\n- launchApp:\n    stopApp: true\n- waitForAnimationToEnd:\n    timeout: 8000\n- tapOn: "Menu lateral"\n- waitForAnimationToEnd:\n    timeout: 3000\n- tapOn: "%s"\n- waitForAnimationToEnd:\n    timeout: 8000\n- takeScreenshot: "%s"\n' "$bundle" "$t" "$n" > f$i.yaml
  if maestro --device "$udid" test f$i.yaml > f$i.log 2>&1; then
    vivo=$(xcrun simctl spawn "$udid" launchctl list 2>/dev/null | grep -c "$bundle" || true)
    echo "$t: capturada$([ "$vivo" = 0 ] && echo ' (APP FECHOU)')" >> relato.txt
  else echo "$t: FALHOU (f$i.log)" >> relato.txt; xcrun simctl io "$udid" screenshot "$n-falha.png" || true; fi
done
cat relato.txt
