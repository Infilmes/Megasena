// download.onnxruntime.ai (origem do pod onnxruntime-c) está fora do ar (microsoft/onnxruntime#34408).
// No prebuild iOS, monta o pod onnxruntime-c a partir do pacote oficial Microsoft.ML.OnnxRuntime do NuGet
// (SHA-512 conferido) em ios/ort-c e aponta o Podfile para ele.
const path = require('path');
const { execFileSync } = require('child_process');
const { withDangerousMod } = require('expo/config-plugins');
module.exports = function withOnnxruntimeCNuGet(config) {
  return withDangerousMod(config, ['ios', async (cfg) => {
    const ios = cfg.modRequest.platformProjectRoot;
    execFileSync('bash', [path.join(__dirname, '..', 'scripts', 'onnxruntime-c-nuget.sh'), ios], { stdio: 'inherit' });
    return cfg;
  }]);
};
