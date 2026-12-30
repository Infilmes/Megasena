#!/bin/bash
# Compila um motor nativo numa biblioteca só para o pod do módulo, com as peças internas escondidas:
# vozes e legenda levam cada uma o seu ggml, e no iPhone tudo é ligado num programa só.
# uso: ios.sh pasta_do_modulo nome(voz|legenda) prefixo(pv|pl) "-DVAR=caminho" iphonesimulator|iphoneos "arquiteturas"
set -euo pipefail
m=$(cd "$1" && pwd); nome=pdfanimado_$2; pre=$3; var=$4; s=$5; mkdir -p "$m/ios/lib"; partes=()
for a in $6; do b="$RUNNER_TEMP/$2-$s-$a"; mkdir -p "$b/p"
  printf 'cmake_minimum_required(VERSION 3.18)\nproject(t C CXX)\ninclude(%s/cpp/motor.cmake)\n' "$m" > "$b/p/CMakeLists.txt"
  cmake -S "$b/p" -B "$b/b" "$var" -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_SYSTEM_PROCESSOR="$a" -DCMAKE_OSX_SYSROOT="$s" -DCMAKE_OSX_ARCHITECTURES="$a" -DCMAKE_OSX_DEPLOYMENT_TARGET=16.4 -DCMAKE_BUILD_TYPE=Release > /dev/null
  cmake --build "$b/b" -j4 --target ${nome}_motor > "$SAIDA/$2-ios-$a.log" 2>&1 || { grep error "$SAIDA/$2-ios-$a.log" | head -20; exit 1; }
  libtool -static -o "$b/tudo.a" $(find "$b/b" -name '*.a') 2>/dev/null
  alvo="$a-apple-ios16.4"; [ "$s" = iphonesimulator ] && alvo="$alvo-simulator"
  xcrun --sdk "$s" clang -target "$alvo" -r -nostdlib -Wl,-force_load,"$b/tudo.a" -Wl,-exported_symbol,"_${pre}_*" -o "$b/junto.o"
  echo "$a: $(nm -gU "$b/junto.o" | grep -c ' T ') funções visíveis, ggml visível: $(nm -gU "$b/junto.o" | grep -c '_ggml_' || true)"
  nm -gU "$b/junto.o" | grep '_ggml_' | c++filt | head -8 || true
  libtool -static -o "$b/pronto.a" "$b/junto.o"; partes+=("$b/pronto.a")
done
lipo -create "${partes[@]}" -output "$m/ios/lib/lib$nome.a"
cp "$m/cpp/$nome.h" "$m/ios/lib/"; lipo -info "$m/ios/lib/lib$nome.a"
