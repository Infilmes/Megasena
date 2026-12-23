#!/bin/bash
# Grava a saída num ramo próprio "saida-<run>-<job>" (sem disputar o ramo montar-ios). Partes de 45 MB.
set -uo pipefail
nome="$1"; ramo="saida-${GITHUB_RUN_ID}-$nome"
cd "$SAIDA" || exit 1
find . -type f -size +45M -print0 | while IFS= read -r -d "" f; do split -b 45m -d "$f" "$f.parte-" && rm "$f"; done
rm -rf .git; git init -q -b "$ramo"
git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A && git commit -q -m "saida $nome ($GITHUB_RUN_ID)"
url=$(git -C "$GITHUB_WORKSPACE" remote get-url origin)
auth=$(git -C "$GITHUB_WORKSPACE" config --get-all http.https://github.com/.extraheader || true)
for t in 1 2 3 4 5; do git -c http.extraheader="$auth" push -q -f "$url" "HEAD:refs/heads/$ramo" && { echo "publicado em $ramo"; exit 0; }; sleep 10; done
exit 1
