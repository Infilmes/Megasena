#!/bin/bash
# Compila o motor de voz numa biblioteca só para o pod PdfAnimadoVoz. uso: ios.sh pasta_mobile-expo iphonesimulator|iphoneos arquitetura
set -euo pipefail
m=$(cd "$1/modules/pdfanimado-voz" && pwd); s=$2; a=$3; b="$RUNNER_TEMP/voz-$s"; mkdir -p "$b/p" "$m/ios/lib"
printf 'cmake_minimum_required(VERSION 3.18)\nproject(t C CXX)\ninclude(%s/cpp/motor.cmake)\n' "$m" > "$b/p/CMakeLists.txt"
cmake -S "$b/p" -B "$b/b" -DZONOS_DIR="$m/third_party/zonos/servers/ggml" -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT="$s" -DCMAKE_OSX_ARCHITECTURES="$a" -DCMAKE_OSX_DEPLOYMENT_TARGET=16.4 -DCMAKE_BUILD_TYPE=Release > /dev/null
cmake --build "$b/b" -j4 --target pdfanimado_voz_motor > "$SAIDA/voz-ios.log" 2>&1 || { grep error "$SAIDA/voz-ios.log" | head -20; exit 1; }
libtool -static -o "$m/ios/lib/libpdfanimado_voz.a" $(find "$b/b" -name '*.a') 2>/dev/null
cp "$m/cpp/pdfanimado_voz.h" "$m/ios/lib/"; ls -la "$m/ios/lib"
