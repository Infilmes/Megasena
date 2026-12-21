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

/** "Voz 1".."Voz 42" na tela; o modelo numera os falantes a partir de 0 (Voz 1 = falante 0). */
export function falanteDaVoz(voz: number): number {
  if (!Number.isInteger(voz) || voz < 1 || voz > TOTAL_VOZES) throw Error(`Escolha uma voz de 1 a ${TOTAL_VOZES}.`);
  return voz - 1;
}
export const rotuloVoz = (voz: number) => `Voz ${voz}`;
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
