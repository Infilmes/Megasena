// Parte das 42 vozes do Rápido que não depende do aparelho: lista de arquivos, somas SHA-256,
// remontagem do decodificador, numeração das vozes e a fila "toca uma frase enquanto gera a próxima".
// Conferida por node --test (vozesRapidoLogica.test.ts) contra a pasta real do modelo.

/** Cópia fiel de PDF-Animado/voice_runtime/motor-celular/rapido-onnx/SHA256SUMS (o teste garante). */
export const SHA256SUMS = `c738898261f1eaadc1e08a40626ebba290a86a78938a0a259e80d307bdacf780  condicao.onnx
d64cb4a05450d9715e0fad4014f9b91ad14124bf1c9331f4442e6096457086d4  decodificador.onnx
c6a75e2e0171a819d8bd60d991976e052a0c91de1d31f2c9a6c9bf3b2aee4482  texto.onnx
0eaa6955e3741d3e63d80ab1691e3178f861302e069069e9d709ced2a561a167  velocidade.onnx
f049fa6c2a7ec8a70abe5576f9a36f3c195cbed4abef50966227a24ad60e8972  rapido.json
`;

/** Partes em que o decodificador foi dividido no repositório (90 MB cada). */
export const PARTES_DECODIFICADOR = ['decodificador.onnx.parte-00', 'decodificador.onnx.parte-01'];
export const MODELOS = ['texto', 'condicao', 'velocidade', 'decodificador'] as const;
export const TOTAL_VOZES = 42;
/**
 * Endereço público dos arquivos do modelo (só o modelo Rápido ONNX, Apache-2.0, com LICENSE e NOTICE):
 * ramo vozes-rapido-v1 do repositório público Infilmes/Megasena, fixado no commit para não mudar depois.
 * Conferido em 16/12/2026 baixando de volta: SHA-256 iguais ao SHA256SUMS acima.
 */
export const ORIGEM_PADRAO_VOZES = 'https://raw.githubusercontent.com/Infilmes/Megasena/98daf7a0c448f819a10ebf454b897efb3559e603';
/** EXPO_PUBLIC_VOZES_RAPIDO_URL, se a montagem definir; senão o endereço público acima. */
export const origemDasVozes = (env: string | undefined) => (env ?? '').trim() || ORIGEM_PADRAO_VOZES;
export const FRASE_AMOSTRA = 'Olá! Esta é a minha voz. Posso ler em voz alta os seus textos, sem internet.';

/** Lê um arquivo no formato do sha256sum ("hash  nome"). */
export function lerSomas(texto: string): Map<string, string> {
  const somas = new Map<string, string>();
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (m) somas.set(m[2].trim(), m[1].toLowerCase());
  }
  return somas;
}

export type Plano = {
  /** Arquivos a baixar, na ordem (menores primeiro). */
  baixar: string[];
  /** Arquivos finais que precisam ser montados juntando partes. */
  montar: { destino: string; partes: string[] }[];
  /** Arquivo final -> SHA-256 esperado. */
  conferir: [string, string][];
};

/** Monta o plano de instalação: tudo o que está em SHA256SUMS; o que vem em partes é baixado em partes. */
export function planoInstalacao(somas: Map<string, string>, partes: Record<string, string[]> = { 'decodificador.onnx': PARTES_DECODIFICADOR }): Plano {
  const baixar: string[] = [], montar: Plano['montar'] = [];
  const nomes = [...somas.keys()].sort((a, b) => Number(a in partes) - Number(b in partes) || a.localeCompare(b));
  for (const nome of nomes) {
    if (partes[nome]) { baixar.push(...partes[nome]); montar.push({ destino: nome, partes: [...partes[nome]] }); }
    else baixar.push(nome);
  }
  for (const m of MODELOS) if (!somas.has(m + '.onnx')) throw Error(`SHA256SUMS sem ${m}.onnx`);
  if (!somas.has('rapido.json')) throw Error('SHA256SUMS sem rapido.json');
  return { baixar, montar, conferir: [...somas.entries()] };
}

/** Endereço de um arquivo na origem configurada (pasta servida por http/https). */
export function urlArquivo(origem: string, nome: string): string {
  const base = origem.trim();
  if (!/^https?:\/\//i.test(base)) throw Error('Origem das vozes precisa começar com http:// ou https://');
  const [semConsulta, consulta] = base.split('?');
  return semConsulta.replace(/\/+$/, '') + '/' + encodeURIComponent(nome) + (consulta ? '?' + consulta : '');
}

export const mesmaSoma = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Fios de processamento conforme o aparelho: poucos núcleos → 2, demais → 4. */
export function fiosParaAparelho(nucleos: number | undefined): number {
  if (!nucleos || nucleos <= 4) return 2;
  return 4;
}

/** Voz 1..42 por dentro; o modelo numera os falantes a partir de 0 (Voz 1 = falante 0). */
export function falanteDaVoz(voz: number): number {
  if (!Number.isInteger(voz) || voz < 1 || voz > TOTAL_VOZES) throw Error(`Escolha uma voz de 1 a ${TOTAL_VOZES}.`);
  return voz - 1;
}
export type GeneroVoz = 'feminina' | 'masculina';
export type FichaVoz = {voz: number; nome: string; genero: GeneroVoz; leitorMLS: string};
/**
 * Nome brasileiro de cada uma das 42 vozes (só o nome na tela; o arquivo e o número da voz não mudam).
 * Gênero: cada falante do Rápido (rapido.json "falantes", na ordem) é um leitor do Multilingual LibriSpeech
 * português; o gênero vem do metainfo.txt oficial do conjunto (facebook/multilingual_librispeech,
 * data/mls_portuguese/metainfo.txt, coluna GENDER, consultado em 24/12/2026): 16 femininas e 26 masculinas.
 * Nomes: primeiro os pedidos pela proprietária (referencias/avaliacao-vozes/NOMES-E-AVATARES-CRITERIOS.json),
 * depois os candidatos dessa lista e outros nomes brasileiros comuns; evitados Antônio, João, Josefi, Stella, Lis,
 * Frederico (narração aprovada do livro) e Leonardo (outra voz do projeto). Voz 1 = Mariana, como no layout aprovado.
 * Timbre (grave, suave…) não foi medido: não aparece no nome.
 */
export const VOZES: readonly FichaVoz[] = [
  {voz:1,nome:'Mariana',genero:'feminina',leitorMLS:'2961'},
  {voz:2,nome:'Débora',genero:'feminina',leitorMLS:'12249'},
  {voz:3,nome:'Tiago',genero:'masculina',leitorMLS:'9351'},
  {voz:4,nome:'Lorenzo',genero:'masculina',leitorMLS:'10107'},
  {voz:5,nome:'Marcelo',genero:'masculina',leitorMLS:'4367'},
  {voz:6,nome:'Daniel',genero:'masculina',leitorMLS:'5677'},
  {voz:7,nome:'Miguel',genero:'masculina',leitorMLS:'9217'},
  {voz:8,nome:'Arthur',genero:'masculina',leitorMLS:'7028'},
  {voz:9,nome:'Heitor',genero:'masculina',leitorMLS:'12865'},
  {voz:10,nome:'Raquel',genero:'feminina',leitorMLS:'5888'},
  {voz:11,nome:'Gabriel',genero:'masculina',leitorMLS:'10296'},
  {voz:12,nome:'Marisa',genero:'feminina',leitorMLS:'10250'},
  {voz:13,nome:'Lucas',genero:'masculina',leitorMLS:'6207'},
  {voz:14,nome:'Rafael',genero:'masculina',leitorMLS:'2959'},
  {voz:15,nome:'Bruno',genero:'masculina',leitorMLS:'9485'},
  {voz:16,nome:'Gustavo',genero:'masculina',leitorMLS:'12428'},
  {voz:17,nome:'Felipe',genero:'masculina',leitorMLS:'5705'},
  {voz:18,nome:'Luana',genero:'feminina',leitorMLS:'10199'},
  {voz:19,nome:'Gisele',genero:'feminina',leitorMLS:'9958'},
  {voz:20,nome:'Alice',genero:'feminina',leitorMLS:'8680'},
  {voz:21,nome:'Helena',genero:'feminina',leitorMLS:'5103'},
  {voz:22,nome:'Matheus',genero:'masculina',leitorMLS:'6601'},
  {voz:23,nome:'Laura',genero:'feminina',leitorMLS:'3718'},
  {voz:24,nome:'Valentina',genero:'feminina',leitorMLS:'13196'},
  {voz:25,nome:'Henrique',genero:'masculina',leitorMLS:'4341'},
  {voz:26,nome:'Manuela',genero:'feminina',leitorMLS:'533'},
  {voz:27,nome:'Samuel',genero:'masculina',leitorMLS:'6700'},
  {voz:28,nome:'Caio',genero:'masculina',leitorMLS:'4783'},
  {voz:29,nome:'Júlia',genero:'feminina',leitorMLS:'4000'},
  {voz:30,nome:'Pedro',genero:'masculina',leitorMLS:'7407'},
  {voz:31,nome:'Rodrigo',genero:'masculina',leitorMLS:'3976'},
  {voz:32,nome:'Isabela',genero:'feminina',leitorMLS:'4778'},
  {voz:33,nome:'Beatriz',genero:'feminina',leitorMLS:'6187'},
  {voz:34,nome:'André',genero:'masculina',leitorMLS:'5068'},
  {voz:35,nome:'Fernando',genero:'masculina',leitorMLS:'3369'},
  {voz:36,nome:'Ricardo',genero:'masculina',leitorMLS:'3037'},
  {voz:37,nome:'Eduardo',genero:'masculina',leitorMLS:'6581'},
  {voz:38,nome:'Camila',genero:'feminina',leitorMLS:'3814'},
  {voz:39,nome:'Vinícius',genero:'masculina',leitorMLS:'4801'},
  {voz:40,nome:'Larissa',genero:'feminina',leitorMLS:'5025'},
  {voz:41,nome:'Paulo',genero:'masculina',leitorMLS:'3427'},
  {voz:42,nome:'Renato',genero:'masculina',leitorMLS:'10670'},
];
/** Só o nome ("Mariana"); fora de 1..42 volta "Voz N" para não esconder um erro. */
export const nomeVoz = (voz: number) => VOZES[voz - 1]?.nome ?? `Voz ${voz}`;
export const generoVoz = (voz: number): GeneroVoz | null => VOZES[voz - 1]?.genero ?? null;
/** Como a voz aparece na tela: "Mariana (Natural)", igual ao layout aprovado. */
export const rotuloVoz = (voz: number) => VOZES[voz - 1] ? `${VOZES[voz - 1].nome} (Natural)` : `Voz ${voz}`;
export const listaVozes = () => Array.from({ length: TOTAL_VOZES }, (_, i) => i + 1);

/** Lê a escolha guardada; qualquer coisa inválida volta para a Voz 1 (a aprovada). */
export function vozGuardada(json: string | null | undefined): number {
  try { const v = JSON.parse(json ?? '').voz; return Number.isInteger(v) && v >= 1 && v <= TOTAL_VOZES ? v : 1; }
  catch { return 1; }
}

/**
 * Toca uma frase enquanto a próxima é gerada. `gerar(i)` produz o pedaço i (ou null para pular),
 * `tocar` só termina quando o pedaço acabou de tocar. Para quando `ativo()` fica falso.
 * Devolve quantos pedaços foram tocados.
 */
export async function tocarEnquantoGera<T>(total: number, gerar: (i: number) => Promise<T | null>,
  tocar: (pedaco: T, i: number) => Promise<void>, ativo: () => boolean = () => true): Promise<number> {
  if (total <= 0 || !ativo()) return 0;
  let tocados = 0;
  let proximo: Promise<T | null> = gerar(0);
  for (let i = 0; i < total; i++) {
    const atual = await proximo;
    if (!ativo()) return tocados;
    if (i + 1 < total) { proximo = gerar(i + 1); proximo.catch(() => {}); }   // gera a seguinte já
    if (atual !== null) { await tocar(atual, i); tocados++; }
    if (!ativo()) return tocados;
  }
  return tocados;
}
