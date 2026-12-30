#!/bin/bash
# Baixa o código do motor de voz (ZONOS3-Mini, MIT) em versão fixa e aplica os remendos do próprio projeto no ggml.
# uso: baixar.sh pasta_destino   (depois: ZONOS_DIR=pasta_destino/servers/ggml)
set -euo pipefail
d=$1; c=9d9dfaae33f8b8303f22966e7b047fb976f261b2; g=a05c9922613c6a2230dbb1d0de679519ecafb4f0
if [ ! -d "$d/.git" ]; then git init -q "$d"; git -C "$d" remote add origin https://github.com/Zyphra/ZONOS3-Mini; fi
git -C "$d" fetch -q --depth 1 origin $c; git -C "$d" checkout -q $c
git -C "$d" submodule update -q --init --depth 1 servers/ggml/ggml
[ "$(git -C "$d/servers/ggml/ggml" rev-parse HEAD)" = $g ] || { echo "ggml diferente do esperado"; exit 1; }
for p in "$d"/servers/ggml/patches/*.patch; do p=$(cd "$(dirname "$p")" && pwd)/$(basename "$p")
  git -C "$d/servers/ggml/ggml" apply --reverse --check "$p" 2>/dev/null || git -C "$d/servers/ggml/ggml" apply "$p"; done
p=$(cd "$(dirname "$0")" && pwd)/economia.patch  # modo econômico da PMI: especialistas lidos direto do arquivo
git -C "$d" apply --reverse --check "$p" 2>/dev/null || git -C "$d" apply "$p"
rm -rf "$d/servers/ggml/tests" "$d/assets" "$d/studio"
echo "motor de voz em $d/servers/ggml"
