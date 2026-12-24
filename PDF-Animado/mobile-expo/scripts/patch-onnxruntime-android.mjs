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

// 4) backend lia OrtApi.listSupportedBackends ao carregar: sem o módulo nativo, o Proxy lança e derruba o app
//    ("OrtApi is not initialized", run 51378806336). Passa a ler só quando chamado.
trocar(base+'/lib/backend.ts','export const listSupportedBackends = OrtApi.listSupportedBackends;','export const listSupportedBackends = ((...a: any[]) => (OrtApi as any).listSupportedBackends(...a)) as typeof OrtApi.listSupportedBackends; // pdfanimado','backend lib');
trocar(base+'/dist/module/backend.js','export const listSupportedBackends = OrtApi.listSupportedBackends;','export const listSupportedBackends = (...a) => OrtApi.listSupportedBackends(...a); // pdfanimado','backend module');
trocar(base+'/dist/commonjs/backend.js','const listSupportedBackends = exports.listSupportedBackends = _binding.OrtApi.listSupportedBackends;','const listSupportedBackends = exports.listSupportedBackends = (...a) => _binding.OrtApi.listSupportedBackends(...a); // pdfanimado','backend commonjs');

// 5) index registra os backends ao carregar chamando o motor: sem módulo nativo, não registra e segue (sem derrubar).
for(const p of [base+'/lib/index.ts',base+'/dist/module/index.js',base+'/dist/commonjs/index.js']){
 if(!existsSync(p))continue;let s=readFileSync(p,'utf8');
 if(s.includes('pdfanimado: motor ausente')){console.log(p+': já corrigido');continue}
 const m=s.match(/const backends = ([^;]+);/);if(!m)throw Error(p+': chamada de listSupportedBackends não encontrada');
 s=s.replace(m[0],'let backends = []; // pdfanimado: motor ausente não derruba o app\ntry { backends = '+m[1]+'; } catch (e) { console.warn(\'onnxruntime: motor nativo ausente\', e); }');
 writeFileSync(p,s);console.log(p+': corrigido');
}

// 6) Registro do módulo: o React Native 0.88 (sem a arquitetura antiga) não carrega pacotes que só
//    implementam createNativeModules(); o módulo "Onnxruntime" nunca aparecia (null no JS).
//    Passa a ser BaseReactPackage com getModule + ReactModuleInfo (módulo clássico via camada de interop).
{
 const p=base+'/android/src/main/java/ai/onnxruntime/reactnative/OnnxruntimePackage.java';
 if(existsSync(p)&&!readFileSync(p,'utf8').includes('BaseReactPackage')){
  writeFileSync(p,`// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License.
// pdfanimado: BaseReactPackage para o React Native 0.88 sem a arquitetura antiga.
package ai.onnxruntime.reactnative;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import java.util.HashMap;
import java.util.Map;

public class OnnxruntimePackage extends BaseReactPackage {
  @Nullable
  @Override
  public NativeModule getModule(@NonNull String name, @NonNull ReactApplicationContext reactContext) {
    return "Onnxruntime".equals(name) ? new OnnxruntimeModule(reactContext) : null;
  }

  @NonNull
  @Override
  public ReactModuleInfoProvider getReactModuleInfoProvider() {
    return () -> {
      Map<String, ReactModuleInfo> m = new HashMap<>();
      m.put("Onnxruntime", new ReactModuleInfo("Onnxruntime", OnnxruntimeModule.class.getName(), false, true, false, false));
      return m;
    };
  }
}
`);console.log('pacote android: BaseReactPackage');
 } else console.log('pacote android: já corrigido');
}

// 7) Causa real do módulo nulo no Android (investigação de 24/12/2026): o pacote traz unimodule.json com
//    "android". O autolinking do Expo 58 (expo-modules-autolinking, androidResolver.js) trata isso como
//    módulo Expo e, como há build.gradle sem react-native.config.js, PULA o pacote no autolinking do React
//    Native ("they will conflict"). Resultado: a biblioteca nativa compila (libonnxruntimejsi.so estava no APK
//    do run 51465721389), mas OnnxruntimePackage nunca entra no PackageList (a classe nem ficou no dex).
//    Tirar "android" do unimodule.json faz o autolinking do React Native registrar o pacote. iOS fica igual.
{
 const p=base+'/unimodule.json';
 if(existsSync(p)){
  const j=JSON.parse(readFileSync(p,'utf8'));
  if(Array.isArray(j.platforms)&&j.platforms.includes('android')){j.platforms=j.platforms.filter(x=>x!=='android');writeFileSync(p,JSON.stringify(j,null,2)+'\n');console.log('unimodule.json: android retirado (autolinking do React Native registra o pacote)')}
  else console.log('unimodule.json: já corrigido');
 }
}
// 8) install() só pegava Exception: UnsatisfiedLinkError (Error) derrubaria o app. Pega Throwable e registra no logcat.
trocar(base+'/android/src/main/java/ai/onnxruntime/reactnative/OnnxruntimeModule.java','      return true;\n    } catch (Exception e) {\n      return false;\n    }','      android.util.Log.i("PDFAnimadoOrt", "onnxruntime JSI instalado"); // pdfanimado\n      return true;\n    } catch (Throwable e) {\n      android.util.Log.e("PDFAnimadoOrt", "onnxruntime JSI falhou", e); // pdfanimado\n      return false;\n    }','java install Throwable');
