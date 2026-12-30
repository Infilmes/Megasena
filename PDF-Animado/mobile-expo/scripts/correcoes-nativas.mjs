// Correções de compilação iOS em dependências (rodam depois do npm install; cada uma é idempotente
// e recusa aplicar se o arquivo de origem mudou). Ver PDF-Animado/artifacts/montagem-ios/LEIA-ME.md.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const run=f=>execFileSync(process.execPath,[f],{stdio:'inherit'});
if(!existsSync('node_modules')){console.log('sem node_modules; nada a corrigir');process.exit(0)}
if(existsSync('node_modules/expo-modules-jsi')) run('patch-expo-jsi-apple.mjs');
if(existsSync('node_modules/onnxruntime-react-native')) run('scripts/patch-onnxruntime-rn.mjs');
if(existsSync('node_modules/onnxruntime-react-native')) run('scripts/patch-onnxruntime-android.mjs');
if(existsSync('node_modules/react-native-webgpu/scripts/apple-binaries-utils.sh')) run('scripts/patch-webgpu-variant.mjs');
if(existsSync('node_modules/react-native-fast-tflite')) run('scripts/patch-fast-tflite-mmap.mjs');
// react-native-pdf-jsi: abs() ambíguo no Swift 6.2 (correção do próprio projeto upstream).
const pdf='node_modules/react-native-pdf-jsi/ios/RNPDFPdf/HybridPdfDocument.swift';
if(existsSync(pdf)){
  const s=readFileSync(pdf,'utf8');
  const before='guard value.isFinite, value.rounded() == value, abs(value) < 1e9 else {';
  const after='guard value.isFinite, value.rounded() == value, Swift.abs(value) < 1_000_000_000.0 else {';
  if(s.includes(after)&&!s.includes(before)) console.log('pdf-jsi já corrigido');
  else { if(s.split(before).length!==2) throw Error('pdf-jsi inesperado; correção recusada'); writeFileSync(pdf,s.replace(before,after)); console.log('pdf-jsi: Swift.abs'); }
}
// react-native-pdf-jsi (Android): se a página muda de tamanho enquanto é desenhada, o desenho velho é descartado e a fila
// recusa o novo pedido (mesma chave ainda rodando): a página fica branca até alguém tocar. Pede outro desenho nesse caso.
const visor='node_modules/react-native-pdf-jsi/android/src/main/java/org/wonday/pdf/viewer/PdfViewerView.kt';
if(existsSync(visor)){
  const s=readFileSync(visor,'utf8');
  const antes='if (version != layoutVersion || target != handle) {\n                    pool.give(bitmap)\n';
  const depois=antes+'                    if (target == handle) postInvalidateOnAnimation()\n';
  if(s.includes(depois)) console.log('pdf-jsi Android: página branca já corrigida');
  else { if(s.split(antes).length!==2) throw Error('pdf-jsi Android inesperado; correção recusada'); writeFileSync(visor,s.replace(antes,depois)); console.log('pdf-jsi Android: página branca'); }
}
