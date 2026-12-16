#!/bin/bash
# Grava a saída no próprio ramo (download de artefatos não é acessível ao agente). Partes de 45 MB.
set -uo pipefail
dest="saida/$1"; rm -rf "$dest"; mkdir -p "$dest"
cd "$SAIDA"
for f in $(find . -type f -size +45M); do split -b 45m -d "$f" "$f.parte-" && rm "$f"; done
cd - >/dev/null
cp -R "$SAIDA"/. "$dest"/
git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add saida && git commit -q -m "saida $1 (${GITHUB_RUN_ID})" || exit 0
for t in $(seq 1 15); do git pull -q --rebase origin montar-ios && git push -q origin HEAD:montar-ios && exit 0; git rebase --abort 2>/dev/null; sleep $((RANDOM%20+5)); done
exit 1
