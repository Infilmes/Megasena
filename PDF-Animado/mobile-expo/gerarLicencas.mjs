// Gera licencasTerceiros.json para a tela Conta > Licenças de terceiros (abre sem internet).
// Percorre as dependências de produção do package.json (e as dependências delas) em node_modules,
// lê nome, versão, licença, autor e o texto LICENSE/NOTICE de cada pacote, e junta textos iguais.
// Inclui avisos que não vêm do npm: Rápido TTS (NOTICE), fonte Poppins (OFL) e modelos de IA.
// Uso: node gerarLicencas.mjs   (rodar de novo sempre que mudar o package.json)
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url));
const repo = resolve(raiz, '..');
const ler = p => readFileSync(p, 'utf8');
const hash = t => createHash('sha256').update(t).digest('hex').slice(0, 16);

function acharPacote(nome, deDir) {
  let d = deDir;
  for (;;) {
    const p = join(d, 'node_modules', nome);
    if (existsSync(join(p, 'package.json'))) return p;
    const cima = dirname(d);
    if (cima === d || !d.startsWith(raiz)) return null;
    d = cima;
  }
}

function textoLicenca(dir) {
  const arquivos = readdirSync(dir).filter(n => /^(licen[cs]e|copying|notice)(\.|-|$)/i.test(n)).sort();
  return arquivos.map(n => ler(join(dir, n)).replace(/\r\n/g, '\n').trim()).filter(Boolean).join('\n\n');
}

function autorDe(pkg) {
  const a = pkg.author;
  if (typeof a === 'string') return a;
  if (a && typeof a.name === 'string') return a.name;
  return '';
}

function licencaDe(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map(l => l.type ?? l).join(' OR ');
  return 'Não informada';
}

const app = JSON.parse(ler(join(raiz, 'package.json')));
const vistos = new Map();
const fila = Object.keys(app.dependencies ?? {}).map(n => [n, raiz]);
while (fila.length) {
  const [nome, de] = fila.shift();
  const dir = acharPacote(nome, de);
  if (!dir) continue; // dependência opcional não instalada nesta plataforma
  const pkg = JSON.parse(ler(join(dir, 'package.json')));
  const chave = pkg.name + '@' + pkg.version;
  if (vistos.has(chave)) continue;
  vistos.set(chave, {dir, pkg});
  for (const d of Object.keys(pkg.dependencies ?? {})) fila.push([d, dir]);
  for (const d of Object.keys(pkg.optionalDependencies ?? {})) fila.push([d, dir]);
}

const textos = {};
const guardar = t => { if (!t) return null; const h = hash(t); textos[h] = t; return h; };
// Pacotes publicados sem arquivo LICENSE: usa o texto padrão da licença declarada, com o titular do package.json.
const MIT = t => 'MIT License\n\nCopyright (c) ' + t + '\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';
const ISC = t => 'ISC License\n\nCopyright (c) ' + t + '\n\nPermission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.';
const APACHE = () => ler(join(repo, 'assets/models/depth-anything-v2-small-4472b736/LICENSE')).trim();
function textoPadrao(pkg) {
  const titular = autorDe(pkg) || ('the ' + pkg.name + ' authors');
  const l = licencaDe(pkg);
  if (/^MIT$/i.test(l)) return '(Texto padrão da licença MIT; o pacote não traz arquivo LICENSE.)\n\n' + MIT(titular);
  if (/^ISC$/i.test(l)) return '(Texto padrão da licença ISC; o pacote não traz arquivo LICENSE.)\n\n' + ISC(titular);
  if (/^Apache-2\.0$/i.test(l)) return '(Texto padrão da licença Apache 2.0; titular: ' + titular + '.)\n\n' + APACHE();
  return '';
}

const pacotes = [...vistos.values()].map(({dir, pkg}) => ({
  nome: pkg.name,
  versao: pkg.version,
  licenca: licencaDe(pkg),
  autor: autorDe(pkg),
  site: typeof pkg.homepage === 'string' ? pkg.homepage : (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? ''),
  texto: guardar(textoLicenca(dir) || textoPadrao(pkg)),
})).sort((a, b) => a.nome.localeCompare(b.nome) || a.versao.localeCompare(b.versao));

const extra = (p) => ler(join(repo, p)).replace(/\r\n/g, '\n').trim();
const rapido = 'voice_runtime/motor-celular/rapido-onnx';
const profundidade = 'assets/models/depth-anything-v2-small-4472b736';
const zimage = 'assets/models/z-image-turbo-litert-int4-bce7f448';
const outros = [
  {grupo: 'Modelos de IA', nome: 'Rápido TTS v1 (edwixx/rapido-tts) — vozes do Narrar', licenca: 'Apache-2.0', autor: 'Rápido TTS (github.com/anurag12-webster/rapido-tts)', site: 'https://github.com/anurag12-webster/rapido-tts', texto: guardar(extra(rapido + '/NOTICE.md') + '\n\n' + extra(rapido + '/LICENSE-rapido-Apache-2.0.txt'))},
  {grupo: 'Modelos de IA', nome: 'AudioVAE v2 do VoxCPM2 (openbmb/VoxCPM2) — decodificador de áudio das vozes', licenca: 'Apache-2.0', autor: 'OpenBMB', site: 'https://github.com/OpenBMB/VoxCPM', texto: guardar(extra(rapido + '/NOTICE.md') + '\n\n' + extra(rapido + '/LICENSE-rapido-Apache-2.0.txt'))},
  {grupo: 'Modelos de IA', nome: 'Depth Anything V2 Small (onnx-community) — profundidade das ilustrações', licenca: 'Apache-2.0', autor: 'Depth Anything V2 authors; conversão ONNX: onnx-community', site: 'https://github.com/DepthAnything/Depth-Anything-V2', texto: guardar(extra(profundidade + '/LICENSE'))},
  {grupo: 'Modelos de IA', nome: 'Z-Image Turbo (Tongyi-MAI) com Qwen3 4B, versão LiteRT 4 bits (lightbyte) — imagens do Ilustrar', licenca: 'Apache-2.0', autor: 'Alibaba Tongyi Lab; Qwen3 4B: Alibaba Cloud; conversão não oficial: lightbyte', site: 'https://huggingface.co/lightbyte/z-image-turbo-litert-int4', texto: guardar(extra(zimage + '/NOTICE.txt') + '\n\n' + extra(zimage + '/LICENSE.txt'))},
  {grupo: 'Modelos de IA', nome: 'Z-Image Turbo (Tongyi-MAI), versão GGUF (leejet), com Qwen3 4B Instruct 2507, versão GGUF (unsloth) — imagens do Ilustrar', licenca: 'Apache-2.0', autor: 'Alibaba Tongyi Lab; Qwen3 4B: Alibaba Cloud; compactação: leejet e unsloth', site: 'https://huggingface.co/leejet/Z-Image-Turbo-GGUF', texto: guardar(APACHE())},
  {grupo: 'Motores', nome: 'stable-diffusion.cpp e ggml — motor de imagem no aparelho', licenca: 'MIT', autor: 'leejet; The ggml authors', site: 'https://github.com/leejet/stable-diffusion.cpp', texto: guardar(MIT('2023-2026 leejet; The ggml authors'))},
  {grupo: 'Modelos de IA', nome: 'TAEF1 (madebyollin) — decodificador de imagem do Ilustrar', licenca: 'MIT', autor: 'Ollin Boer Bohan', site: 'https://huggingface.co/madebyollin/taef1', texto: guardar(extra(zimage + '/LICENSE-TAESD.txt'))},
  {grupo: 'Modelos de IA', nome: 'Parakeet TDT 0.6B v3 (NVIDIA), versão ggml 4 bits (JoaoZaokk) — legenda e transcrição pela fala', licenca: 'CC-BY-4.0', autor: 'NVIDIA Corporation; conversão e compactação: JoaoZaokk', site: 'https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3', texto: guardar('Parakeet TDT 0.6B v3, © NVIDIA Corporation, usado sob a licença Creative Commons Atribuição 4.0 Internacional (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/\nModificações: convertido para o formato ggml e compactado em 4 bits (q4_0) por JoaoZaokk (https://huggingface.co/JoaoZaokk/parakeet-tdt-0.6b-v3-ggml).\nO modelo é fornecido como está, sem garantias. A NVIDIA não patrocina nem endossa este aplicativo.')},
  {grupo: 'Motores', nome: 'whisper.cpp e ggml — reconhecimento de fala no aparelho', licenca: 'MIT', autor: 'The ggml authors', site: 'https://github.com/ggml-org/whisper.cpp', texto: guardar(MIT('2023-2026 The ggml authors'))},
  {grupo: 'Modelos de IA', nome: 'ZONOS3-Mini (Zyphra), decodificador compactado (shefowl) — vozes no aparelho', licenca: 'Apache-2.0', autor: 'Zyphra; compactação do decodificador: shefowl', site: 'https://huggingface.co/Zyphra/ZONOS3-Mini', texto: guardar(APACHE())},
  {grupo: 'Motores', nome: 'Motor ggml do ZONOS3 — vozes no aparelho', licenca: 'MIT', autor: 'Zyphra; ggml: The ggml authors', site: 'https://github.com/Zyphra/ZONOS3-Mini', texto: guardar(MIT('Zyphra; The ggml authors'))},
  {grupo: 'Fontes', nome: 'Poppins Bold — texto 3D do Criar em 3D', licenca: 'OFL-1.1', autor: 'The Poppins Project Authors', site: 'https://github.com/itfoundry/Poppins', texto: guardar(extra('mobile-expo/assets/cena-fonte-OFL.txt'))},
];

const saida = {gerado: new Date().toISOString().slice(0, 10), total: pacotes.length + outros.length, outros, pacotes, textos};
writeFileSync(join(raiz, 'licencasTerceiros.json'), JSON.stringify(saida));
console.log('licencasTerceiros.json:', pacotes.length, 'pacotes npm +', outros.length, 'avisos;', Object.keys(textos).length, 'textos distintos;', Buffer.byteLength(JSON.stringify(saida)), 'bytes');
const semTexto = pacotes.filter(p => !p.texto).map(p => p.nome + '@' + p.versao);
if (semTexto.length) console.log('Sem arquivo LICENSE no pacote (mostra só o tipo de licença):', semTexto.length);
