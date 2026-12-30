#!/bin/bash
# Compila o motor de voz numa biblioteca só para o pod PdfAnimadoVoz.
# uso: ios.sh pasta_mobile-expo iphonesimulator|iphoneos "arquiteturas"   (o app do simulador é montado para x86_64 e arm64)
set -euo pipefail
m=$(cd "$1/modules/pdfanimado-voz" && pwd); s=$2; mkdir -p "$m/ios/lib"; partes=()
for a in $3; do b="$RUNNER_TEMP/voz-$s-$a"; mkdir -p "$b/p"
  printf 'cmake_minimum_required(VERSION 3.18)\nproject(t C CXX)\ninclude(%s/cpp/motor.cmake)\n' "$m" > "$b/p/CMakeLists.txt"
  cmake -S "$b/p" -B "$b/b" -DZONOS_DIR="$m/third_party/zonos/servers/ggml" -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_SYSTEM_PROCESSOR="$a" -DCMAKE_OSX_SYSROOT="$s" -DCMAKE_OSX_ARCHITECTURES="$a" -DCMAKE_OSX_DEPLOYMENT_TARGET=16.4 -DCMAKE_BUILD_TYPE=Release > /dev/null
  cmake --build "$b/b" -j4 --target pdfanimado_voz_motor > "$SAIDA/voz-ios-$a.log" 2>&1 || { grep error "$SAIDA/voz-ios-$a.log" | head -20; exit 1; }
  libtool -static -o "$b/voz.a" $(find "$b/b" -name '*.a') 2>/dev/null; partes+=("$b/voz.a")
done
lipo -create "${partes[@]}" -output "$m/ios/lib/libpdfanimado_voz.a"
cp "$m/cpp/pdfanimado_voz.h" "$m/ios/lib/"; lipo -info "$m/ios/lib/libpdfanimado_voz.a"
