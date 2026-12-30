#!/bin/bash
# Baixa o whisper.cpp (MIT) em versão fixa: é ele que roda o Parakeet da legenda. uso: baixar.sh pasta_destino
set -euo pipefail
d=$1; c=c331e9ca30b539cb5104150cabd654b6d6cd011c
if [ ! -d "$d/.git" ]; then git init -q "$d"; git -C "$d" remote add origin https://github.com/ggml-org/whisper.cpp; fi
git -C "$d" fetch -q --depth 1 origin $c; git -C "$d" checkout -q $c
rm -rf "$d/examples" "$d/bindings" "$d/samples" "$d/tests" "$d/models"; echo "reconhecedor de fala em $d"
