#!/bin/bash
# Um único fluxo Maestro por aparelho: aceita os termos na Conta (libera as telas de criação) e abre cada tela
# principal pelo menu lateral (rótulos de acessibilidade reais), fotografando cada uma.
set -uo pipefail
udid="$1"; bundle="$2"; out="$3"; mkdir -p "$out"; cd "$out"
telas=("Leitor" "Reprodutor de áudio e vídeo" "Criar meu e-book" "Criar meu PDF Animado" "Ilustrar" "Criar em 3D" "Animar" "Vozes" "Conta")
{
printf 'appId: %s\n---\n' "$bundle"
printf -- '- launchApp:\n    stopApp: true\n- waitForAnimationToEnd:\n    timeout: 10000\n- takeScreenshot: "00-Estudio"\n'
printf -- '- tapOn:\n    text: "Menu lateral"\n    optional: true\n- tapOn:\n    text: "Conta"\n    optional: true\n- waitForAnimationToEnd:\n    timeout: 5000\n'
printf -- '- scrollUntilVisible:\n    element: "☐.*"\n    timeout: 20000\n    optional: true\n- tapOn:\n    text: "☐.*"\n    optional: true\n'
printf -- '- scrollUntilVisible:\n    element: "Concordar e continuar"\n    timeout: 10000\n    optional: true\n- tapOn:\n    text: "Concordar e continuar"\n    optional: true\n- waitForAnimationToEnd:\n    timeout: 5000\n- takeScreenshot: "00b-Conta-aceite"\n'
i=0
for t in "${telas[@]}"; do
  i=$((i+1)); n=$(printf '%02d-%s' "$i" "$(echo "$t" | tr ' /' '__')")
  printf -- '- launchApp:\n    stopApp: true\n- waitForAnimationToEnd:\n    timeout: 10000\n- tapOn:\n    text: "Menu lateral"\n    optional: true\n- waitForAnimationToEnd:\n    timeout: 3000\n- scrollUntilVisible:\n    element: "%s"\n    timeout: 6000\n    optional: true\n- tapOn:\n    text: "%s"\n    optional: true\n- waitForAnimationToEnd:\n    timeout: 10000\n- takeScreenshot: "%s"\n' "$t" "$t" "$n"
done
} > fluxo.yaml
MAESTRO_DRIVER_STARTUP_TIMEOUT=300000 maestro --device "$udid" test --test-output-dir "$out/maestro" fluxo.yaml > fluxo.log 2>&1; rc=$?
find "$out/maestro" "$out" -maxdepth 4 -name '*.png' -newer fluxo.yaml ! -path "$out/[0-9]*" -exec cp {} "$out/" \; 2>/dev/null
find . -maxdepth 1 -name '*.png' | sort > relato.txt; echo "maestro rc=$rc" >> relato.txt
rm -rf "$out/maestro"
cat relato.txt
