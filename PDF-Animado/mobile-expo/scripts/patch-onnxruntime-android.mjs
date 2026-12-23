// onnxruntime-react-native no Android com a arquitetura nova do React Native 0.88 (sem "ponte"):
// 1) build.gradle usa VersionNumber, removido no Gradle 9 (bloco só vale para RN < 0.71).
// 2) install() pega o CallInvoker pela CatalystInstance, que não existe sem a ponte: usa o do próprio contexto.
// 3) binding.js chama Module.install() ao importar; se o módulo nativo não vier, o app inteiro caía
//    ("Cannot read property 'install' of null", visto no emulador, run 51362926645). Agora procura também
//    no TurboModuleRegistry e, se não houver módulo, só falha quando a IA for usada, sem derrubar o app.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const base='node_modules/onnxruntime-react-native';
if(!existsSync(base)){console.log('onnxruntime: ausente');process.exit(0)}
function trocar(p,de,para,nome){
 if(!existsSync(p))return;let s=readFileSync(p,'utf8');
 if(s.includes(para)){console.log(nome+': já corrigido');return}
 if(!s.includes(de))throw Error(nome+': trecho original não encontrado, revisar');
 writeFileSync(p,s.replace(de,para));console.log(nome+': corrigido');
}
trocar(base+'/android/build.gradle','if (VersionNumber.parse(REACT_NATIVE_VERSION) < VersionNumber.parse("0.71")) {','if (false) { // RN 0.88: bloco só para < 0.71 (VersionNumber removido no Gradle 9)','gradle VersionNumber');
trocar(base+'/android/src/main/java/ai/onnxruntime/reactnative/OnnxruntimeModule.java','(CallInvokerHolderImpl) getReactApplicationContext().getCatalystInstance().getJSCallInvokerHolder();','(CallInvokerHolderImpl) getReactApplicationContext().getJSCallInvokerHolder(); // sem ponte (RN 0.88)','java CallInvoker');
// O Metro usa o campo "react-native" do pacote (lib/index → lib/binding.ts), não o dist/: corrigir os dois.
trocar(base+'/lib/binding.ts',"import { NativeModules } from 'react-native';","import { NativeModules, TurboModuleRegistry } from 'react-native';",'binding lib import');
trocar(base+'/lib/binding.ts',"export const Module = NativeModules.Onnxruntime;","export const Module = (TurboModuleRegistry.get('Onnxruntime') ?? NativeModules.Onnxruntime) as any; // pdfanimado",'binding lib modulo');
trocar(base+'/lib/binding.ts',"if (typeof globalThis.OrtApi === 'undefined') {\n  Module.install();\n}","if (typeof globalThis.OrtApi === 'undefined' && Module && typeof Module.install === 'function') {\n  try { Module.install(); } catch (e) { console.warn('onnxruntime: install falhou', e); } // pdfanimado\n}",'binding lib install');
for(const f of ['commonjs','module']){
 const p=base+'/dist/'+f+'/binding.js';
 const de=f==='commonjs'
  ?"const Module = exports.Module = _reactNative.NativeModules.Onnxruntime;\nif (typeof globalThis.OrtApi === 'undefined') {\n  Module.install();\n}"
  :"export const Module = NativeModules.Onnxruntime;\nif (typeof globalThis.OrtApi === 'undefined') {\n  Module.install();\n}";
 const para=f==='commonjs'
  ?"const Module = exports.Module = _reactNative.TurboModuleRegistry.get('Onnxruntime') ?? _reactNative.NativeModules.Onnxruntime; // pdfanimado\nif (typeof globalThis.OrtApi === 'undefined' && Module && typeof Module.install === 'function') {\n  try { Module.install(); } catch (e) { console.warn('onnxruntime: install falhou', e); }\n}"
  :"export const Module = TurboModuleRegistry.get('Onnxruntime') ?? NativeModules.Onnxruntime; // pdfanimado\nif (typeof globalThis.OrtApi === 'undefined' && Module && typeof Module.install === 'function') {\n  try { Module.install(); } catch (e) { console.warn('onnxruntime: install falhou', e); }\n}";
 trocar(p,de,para,'binding '+f);
 if(f==='module'){let s=readFileSync(p,'utf8');if(!s.includes('TurboModuleRegistry }')&&!/import \{[^}]*TurboModuleRegistry/.test(s)){s=s.replace(/import \{ NativeModules \} from 'react-native';/,"import { NativeModules, TurboModuleRegistry } from 'react-native';");writeFileSync(p,s)}}
}
