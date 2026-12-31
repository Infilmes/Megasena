#!/bin/bash
# Prepara o projeto nativo (mesmos passos do workflow privado pdf-animado-expo-native-apple.yml).
set -euo pipefail
RAIZ=$(pwd)
cd PDF-Animado/mobile-expo
xcode=$(find /Applications -maxdepth 1 -name 'Xcode_26*.app' | sort -V | tail -1)
test -n "$xcode" || { echo 'Xcode 26 with Swift 6.2 is required'; exit 1; }
sudo xcode-select --switch "$xcode/Contents/Developer"
xcodebuild -version; swift --version
# Vozes novas: código do motor em versão fixa. A variável libera as 11 vozes SÓ nesta montagem de teste (ainda sem aprovação da dona).
bash "../../montagem/voz/baixar.sh" modules/pdfanimado-voz/third_party/zonos
bash "../../montagem/voz/baixar-legenda.sh" modules/pdfanimado-legenda/third_party/whisper
bash "../../montagem/voz/baixar-imagem.sh" modules/pdfanimado-imagem/third_party/stable-diffusion.cpp
m=$PWD/modules
bash ../../montagem/voz/ios.sh modules/pdfanimado-voz voz pv "-DZONOS_DIR=$m/pdfanimado-voz/third_party/zonos/servers/ggml" iphonesimulator "x86_64 arm64"
bash ../../montagem/voz/ios.sh modules/pdfanimado-legenda legenda pl "-DFALA_DIR=$m/pdfanimado-legenda/third_party/whisper" iphonesimulator "x86_64 arm64"
bash ../../montagem/voz/ios.sh modules/pdfanimado-imagem imagem pa "-DSD_DIR=$m/pdfanimado-imagem/third_party/stable-diffusion.cpp" iphonesimulator "x86_64 arm64"
npm install --no-audit --no-fund
grep -q 'Swift.abs(value) < 1_000_000_000.0' node_modules/react-native-pdf-jsi/ios/RNPDFPdf/HybridPdfDocument.swift  # postinstall do projeto aplicou as correções
grep -q installJSIBindingsWithRuntime node_modules/onnxruntime-react-native/ios/OnnxruntimeModule.mm
npx tsc --noEmit -p . > "$SAIDA/typecheck.log" 2>&1 || echo "tsc com erros (ver typecheck.log)"
npx expo prebuild --platform ios --no-install
grep -q "pod 'onnxruntime-c'" ios/Podfile  # plugin withOnnxruntimeCNuGet
cd ios && pod install
