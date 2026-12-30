#!/bin/bash
# APK Release (assinado com a chave de depuração do modelo Expo), só x86_64 para o emulador.
set -euo pipefail
cd PDF-Animado/mobile-expo
# Vozes novas: código do motor em versão fixa. A variável libera as 11 vozes SÓ nesta montagem de teste (ainda sem aprovação da dona).
bash "../../montagem/voz/baixar.sh" modules/pdfanimado-voz/third_party/zonos
bash "../../montagem/voz/baixar-legenda.sh" modules/pdfanimado-legenda/third_party/whisper
export EXPO_PUBLIC_VOZES_PMI_TESTE=ACEFHIJKLMN
npm install --no-audit --no-fund
npx tsc --noEmit -p . > "$SAIDA/typecheck.log" 2>&1 || echo "tsc com erros (ver typecheck.log)"
npx expo prebuild --platform android --no-install
# PDFium do react-native-pdf-jsi (mesmo arquivo e hash do workflow particular claude-android-run.yml)
curl --fail --location --retry 2 -o "$RUNNER_TEMP/pdfium-r2.zip" https://github.com/126punith/react-native-pdf-jsi/releases/download/pdfium-android-r2/pdfium-android-r2.zip
echo "330913954b8bf09f246fb907aecbc282e164e68c8dd647aab48718a679d19903  $RUNNER_TEMP/pdfium-r2.zip" | sha256sum -c -
unzip -q "$RUNNER_TEMP/pdfium-r2.zip" -d "$RUNNER_TEMP/pdfium-r2"
printf '\npdfJsiPdfiumDir=%s\n' "$RUNNER_TEMP/pdfium-r2" >> android/gradle.properties
export EXPO_USE_PRECOMPILED_MODULES=1
cd android
echo "org.gradle.jvmargs=-Xmx5g -XX:MaxMetaspaceSize=1g" >> gradle.properties
./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon --stacktrace
apk=$(find app/build/outputs/apk/release -name '*.apk' | head -1)
test -n "$apk"; cp "$apk" "$SAIDA/pdf-animado-android-x86_64.apk"; ls -la "$SAIDA"
# Confere que as duas versões das vozes para celular de verdade (arm64) também compilam; não entra no APK do emulador.
./gradlew :pdfanimado-voz:externalNativeBuildRelease -PreactNativeArchitectures=arm64-v8a --no-daemon > "$SAIDA/voz-arm64.log" 2>&1 && echo "vozes arm64: compiladas" || { echo "vozes arm64: FALHOU"; grep -iE "error" "$SAIDA/voz-arm64.log" | head; }
./gradlew :pdfanimado-legenda:externalNativeBuildRelease -PreactNativeArchitectures=arm64-v8a --no-daemon > "$SAIDA/legenda-arm64.log" 2>&1 && echo "legenda arm64: compilada" || { echo "legenda arm64: FALHOU"; grep -iE "error" "$SAIDA/legenda-arm64.log" | head; }
find ../modules/pdfanimado-legenda/android/build ../modules/pdfanimado-voz/android/build -name '*.so' | xargs ls -la || true
