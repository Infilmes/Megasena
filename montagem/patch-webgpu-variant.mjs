// react-native-webgpu: no aparelho (iphoneos) o metadata.json não tem "variant". Em macOS recente o plutil
// pode escrever a mensagem de erro na saída padrão, que vira o "variant" lido e reprova o SDK certo.
// Lê o campo opcional só quando o plutil termina com sucesso; mostra o metadata.json se ainda reprovar.
import {readFileSync,writeFileSync} from 'node:fs';
const p='node_modules/react-native-webgpu/scripts/apple-binaries-utils.sh';
let s=readFileSync(p,'utf8');
const antes='  actual_variant=$(json_string "$file" variant 2>/dev/null || true)\n';
const depois='  actual_variant=$(plutil -extract variant raw -expect string -o - "$file" 2>/dev/null) || actual_variant=\'\'\n';
if(s.includes(depois)){console.log('webgpu já corrigido');process.exit(0)}
if(s.split(antes).length!==2) throw Error('apple-binaries-utils.sh inesperado; correção recusada');
s=s.replace(antes,depois);
s=s.replace('    fail "Incorrect SDK metadata in $directory; expected $sdk.','    { cat "$file" >&2; echo "lido: sdk=$actual_sdk platform=$actual_platform variant=[$actual_variant]" >&2; fail "Incorrect SDK metadata in $directory; expected $sdk.');
s=s.replace('Rebuild locally or refresh the pinned release."\n','Rebuild locally or refresh the pinned release."; }\n');
writeFileSync(p,s);console.log('webgpu: variant opcional lido com segurança');
