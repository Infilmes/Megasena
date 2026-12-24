// Android (Release com R8): o módulo Onnxruntime é achado por reflexão (camada de interop do React Native)
// e a biblioteca nativa registra métodos pelo nome da classe Java. Mantém as classes do onnxruntime intactas.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');
const REGRA = '# pdfanimado: onnxruntime-react-native (reflexão + JNI)\n-keep class ai.onnxruntime.** { *; }\n';
module.exports = function withOnnxruntimeAndroid(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const p = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const s = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
    if (!s.includes('-keep class ai.onnxruntime.**')) fs.writeFileSync(p, s + '\n' + REGRA);
    return cfg;
  }]);
};
