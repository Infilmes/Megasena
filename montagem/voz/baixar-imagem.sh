#!/bin/bash
# Baixa o código do motor de imagem (stable-diffusion.cpp, MIT) em versão fixa. uso: baixar.sh pasta_destino
set -euo pipefail
d=$1; c=0a45f1ec4c4dde81ac8fe1b231bed42756498649
[ -d "$d/.git" ] || { git init -q "$d"; git -C "$d" remote add origin https://github.com/leejet/stable-diffusion.cpp; }
git -C "$d" fetch -q --depth 1 origin $c; git -C "$d" checkout -q $c; git -C "$d" submodule update -q --init --recursive --depth 1
rm -rf "$d/assets" "$d/docs"; echo "motor de imagem em $d"
