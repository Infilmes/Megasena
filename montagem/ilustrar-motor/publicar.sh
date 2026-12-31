#!/bin/bash
# Publica o andamento no ramo ilustrar-prova-saida (sem APK).
d=$(mktemp -d); cp -r "$SAIDA/ilustrar-motor" "$d/" 2>/dev/null; cd "$d"; echo "run $GITHUB_RUN_ID $1 $(date -u +%T)" > RUN.txt
git init -q; git checkout -q -b x; git add .; git -c user.name=ci -c user.email=ci@users.noreply.github.com commit -qm "$1"; git push -q -f "https://x-access-token:$TOK@github.com/$GITHUB_REPOSITORY" x:ilustrar-prova-saida; rm -rf "$d"
