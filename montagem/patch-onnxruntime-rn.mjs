// onnxruntime-react-native 1.24.3 usa RCTCxxBridge (arquitetura antiga), que o React Native 0.88 não tem mais.
// Troca por RCTTurboModuleWithJSIBindings: o RN entrega o runtime JSI quando o módulo é criado
// (antes de binding.js testar globalThis.OrtApi). A API JS do pacote fica igual.
import {readFileSync,writeFileSync} from 'node:fs';
const p='node_modules/onnxruntime-react-native/ios/OnnxruntimeModule.mm';
let s=readFileSync(p,'utf8');
if(s.includes('installJSIBindingsWithRuntime')){console.log('onnxruntime RN já corrigido');process.exit(0)}
if(!s.includes('RCTCxxBridge')||!s.includes('#import <jsi/jsi.h>')) throw Error('OnnxruntimeModule.mm inesperado; correção recusada');
s=s.replace('#import <jsi/jsi.h>','#import <jsi/jsi.h>\n#import <ReactCommon/RCTTurboModuleWithJSIBindings.h>\n\n@interface OnnxruntimeModule () <RCTTurboModule, RCTTurboModuleWithJSIBindings>\n@end');
const a=s.indexOf('RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(install)'), b=s.indexOf('- (void)dealloc');
if(a<0||b<a) throw Error('OnnxruntimeModule.mm inesperado');
s=s.slice(0,a)+`- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::ObjCTurboModule>(params);
}

- (void)installJSIBindingsWithRuntime:(facebook::jsi::Runtime &)runtime
                          callInvoker:(const std::shared_ptr<facebook::react::CallInvoker> &)callInvoker {
  env = onnxruntimejsi::install(runtime, callInvoker);
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(install) {
  return env ? @true : @false;
}

`+s.slice(b);
writeFileSync(p,s);console.log('onnxruntime RN: RCTCxxBridge -> RCTTurboModuleWithJSIBindings');
