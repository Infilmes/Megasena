#!/bin/bash
# Prepara o projeto nativo (mesmos passos do workflow privado pdf-animado-expo-native-apple.yml).
set -euo pipefail
RAIZ=$(pwd)
cd PDF-Animado/mobile-expo
xcode=$(find /Applications -maxdepth 1 -name 'Xcode_26*.app' | sort -V | tail -1)
test -n "$xcode" || { echo 'Xcode 26 with Swift 6.2 is required'; exit 1; }
sudo xcode-select --switch "$xcode/Contents/Developer"
xcodebuild -version; swift --version
npm install --no-audit --no-fund
node patch-expo-jsi-apple.mjs
node "$RAIZ/montagem/patch-onnxruntime-rn.mjs"
node "$RAIZ/montagem/patch-webgpu-variant.mjs"
node --input-type=module <<'NODE'
import {readFileSync,writeFileSync} from 'node:fs';
const path='node_modules/react-native-pdf-jsi/ios/RNPDFPdf/HybridPdfDocument.swift';
const source=readFileSync(path,'utf8');
const before='guard value.isFinite, value.rounded() == value, abs(value) < 1e9 else {';
const after='guard value.isFinite, value.rounded() == value, Swift.abs(value) < 1_000_000_000.0 else {';
if(source.split(after).length===2 && !source.includes(before)) console.log('Upstream PDF guard already corrected');
else { if(source.split(before).length!==2 || source.includes(after)) throw Error('Unexpected PDF JSI source; refusing blind patch');
  writeFileSync(path,source.replace(before,after)); console.log('Applied upstream qualified numeric guard'); }
NODE
npx tsc --noEmit -p . > "$SAIDA/typecheck.log" 2>&1 || echo "tsc com erros (ver typecheck.log)"
npx expo prebuild --platform ios --no-install
bash "$RAIZ/montagem/ort-pod.sh" "$(pwd)/ios"
cd ios && pod install
