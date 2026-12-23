// onnxruntime-react-native (Android): o build.gradle usa VersionNumber, que o Gradle 9 removeu.
// O bloco só vale para React Native < 0.71; aqui é 0.88, então a condição vira falsa.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const p='node_modules/onnxruntime-react-native/android/build.gradle';
if(!existsSync(p)){console.log('onnxruntime android: ausente');process.exit(0)}
let s=readFileSync(p,'utf8');
const a='if (VersionNumber.parse(REACT_NATIVE_VERSION) < VersionNumber.parse("0.71")) {';
if(!s.includes(a)){console.log('onnxruntime android já corrigido');process.exit(0)}
s=s.replace(a,'if (false) { // RN 0.88: bloco só para < 0.71 (VersionNumber removido no Gradle 9)');
if(s.includes('VersionNumber.'))throw Error('onnxruntime android: outro uso de VersionNumber, revisar');
writeFileSync(p,s);console.log('onnxruntime android: VersionNumber removido');
