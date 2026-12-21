// Formatação de trecho selecionado no e-book: negrito, itálico, sublinhado,
// tachado e cor valem só para o pedaço escolhido do parágrafo.
import type {Style} from './bookModel.ts';

export type Marcas = {bold: boolean; italic: boolean; underline: boolean; strike: boolean; color: string};
export type Trecho = {inicio: number; fim: number} & Partial<Marcas>;
export type ParagrafoComTrechos = {text: string; style: Style; spans?: Trecho[]};
export type Pedaco = {inicio: number; texto: string; estilo: Style};

const CHAVES = ['bold', 'italic', 'underline', 'strike', 'color'] as const;
const COR = /^#[a-fA-F0-9]{6}$/;
export const MAX_TRECHOS = 2000;

export function validarTrechos(spans: unknown, tamanho: number): Trecho[] {
  if (!Array.isArray(spans) || spans.length > MAX_TRECHOS) throw Error('Formatação de trecho inválida.');
  let anterior = 0;
  for (const t of spans as Trecho[]) {
    if (!t || typeof t !== 'object' || !Number.isSafeInteger(t.inicio) || !Number.isSafeInteger(t.fim) || t.inicio < anterior || t.fim <= t.inicio || t.fim > tamanho) throw Error('Formatação de trecho inválida.');
    let alguma = false;
    for (const k of Object.keys(t)) {
      if (k === 'inicio' || k === 'fim') continue;
      if (!(CHAVES as readonly string[]).includes(k)) throw Error('Formatação de trecho inválida.');
      const v = t[k as keyof Marcas];
      if (k === 'color' ? typeof v !== 'string' || !COR.test(v) : typeof v !== 'boolean') throw Error('Formatação de trecho inválida.');
      alguma = true;
    }
    if (!alguma) throw Error('Formatação de trecho inválida.');
    anterior = t.fim;
  }
  return spans as Trecho[];
}

function marcasDe(t: Partial<Marcas>) {
  const m: Partial<Marcas> = {};
  for (const k of CHAVES) if (t[k] !== undefined) (m as Record<string, unknown>)[k] = t[k];
  return m;
}
const iguais = (a: Partial<Marcas>, b: Partial<Marcas>) => CHAVES.every(k => a[k] === b[k]);

/** Ordena, junta vizinhos iguais e descarta o que repete o estilo do parágrafo. */
function normalizar(lista: Trecho[], base: Style): Trecho[] {
  const out: Trecho[] = [];
  for (const t of lista) {
    const m = marcasDe(t);
    for (const k of CHAVES) if (m[k] === base[k]) delete m[k];
    if (t.fim <= t.inicio || !Object.keys(m).length) continue;
    const ult = out[out.length - 1];
    if (ult && ult.fim === t.inicio && iguais(marcasDe(ult), m)) ult.fim = t.fim;
    else out.push({inicio: t.inicio, fim: t.fim, ...m});
  }
  return out;
}

function fronteiras(p: ParagrafoComTrechos, extras: number[]) {
  const s = new Set<number>([0, p.text.length, ...extras]);
  for (const t of p.spans ?? []) { s.add(t.inicio); s.add(t.fim); }
  return [...s].filter(x => x >= 0 && x <= p.text.length).sort((a, b) => a - b);
}

function marcasEm(p: ParagrafoComTrechos, pos: number): Partial<Marcas> {
  const t = (p.spans ?? []).find(x => x.inicio <= pos && pos < x.fim);
  return t ? marcasDe(t) : {};
}

export function estiloEm(p: ParagrafoComTrechos, pos: number): Style {
  return {...p.style, ...marcasEm(p, pos)};
}

function limites(p: ParagrafoComTrechos, inicio: number, fim: number) {
  const a = Math.max(0, Math.min(p.text.length, Math.min(inicio, fim))), b = Math.max(0, Math.min(p.text.length, Math.max(inicio, fim)));
  if (b <= a) throw Error('Selecione um trecho do texto.');
  return [a, b] as const;
}

/** Aplica marcas só ao trecho [inicio, fim). */
export function aplicarAoTrecho(p: ParagrafoComTrechos, inicio: number, fim: number, mudanca: Partial<Marcas>): Trecho[] {
  const [a, b] = limites(p, inicio, fim);
  if (mudanca.color !== undefined && !COR.test(mudanca.color)) throw Error('Cor inválida.');
  const f = fronteiras(p, [a, b]), lista: Trecho[] = [];
  for (let i = 0; i + 1 < f.length; i++) {
    const x = f[i], y = f[i + 1];
    const m = {...marcasEm(p, x), ...(x >= a && y <= b ? marcasDe(mudanca) : {})};
    lista.push({inicio: x, fim: y, ...m});
  }
  return normalizar(lista, p.style);
}

/** Liga/desliga negrito, itálico, sublinhado ou tachado no trecho. */
export function alternarNoTrecho(p: ParagrafoComTrechos, inicio: number, fim: number, chave: 'bold' | 'italic' | 'underline' | 'strike'): Trecho[] {
  return aplicarAoTrecho(p, inicio, fim, {[chave]: !trechoTem(p, inicio, fim, chave)});
}

export function trechoTem(p: ParagrafoComTrechos, inicio: number, fim: number, chave: 'bold' | 'italic' | 'underline' | 'strike') {
  const [a, b] = limites(p, inicio, fim);
  for (let i = a; i < b; i++) if (!estiloEm(p, i)[chave]) return false;
  return true;
}

/** Remove a formatação própria do trecho (volta ao estilo do parágrafo). */
export function limparTrecho(p: ParagrafoComTrechos, inicio: number, fim: number): Trecho[] {
  const [a, b] = limites(p, inicio, fim), f = fronteiras(p, [a, b]), lista: Trecho[] = [];
  for (let i = 0; i + 1 < f.length; i++) if (!(f[i] >= a && f[i + 1] <= b)) lista.push({inicio: f[i], fim: f[i + 1], ...marcasEm(p, f[i])});
  return normalizar(lista, p.style);
}

/** Mudança no parágrafo inteiro: a marca passa a valer em todo o texto. */
export function semMarcaNosTrechos(p: ParagrafoComTrechos, mudanca: Partial<Marcas>): Trecho[] | undefined {
  const novoBase = {...p.style, ...mudanca} as Style;
  const lista = (p.spans ?? []).map(t => {
    const c: Trecho = {...t};
    for (const k of CHAVES) if (k in mudanca) delete c[k];
    return c;
  });
  const out = normalizar(lista, novoBase);
  return out.length ? out : undefined;
}

/** Mantém a formatação no lugar certo quando o texto é digitado ou apagado. */
export function reposicionarTrechos(antigo: string, novo: string, spans: Trecho[] | undefined, base: Style): Trecho[] | undefined {
  if (!spans?.length) return undefined;
  if (antigo === novo) return spans;
  let pre = 0;
  while (pre < antigo.length && pre < novo.length && antigo[pre] === novo[pre]) pre++;
  let suf = 0;
  while (suf < antigo.length - pre && suf < novo.length - pre && antigo[antigo.length - 1 - suf] === novo[novo.length - 1 - suf]) suf++;
  const fimAntigo = antigo.length - suf, delta = novo.length - antigo.length;
  const mapa = (pos: number, ehFim: boolean) => pos < pre || (pos === pre && !ehFim) ? pos : pos >= fimAntigo ? pos + delta : pre;
  const lista = spans.map(t => ({...t, inicio: mapa(t.inicio, false), fim: mapa(t.fim, true)}));
  const out = normalizar(lista, base);
  return out.length ? validarTrechos(out, novo.length) : undefined;
}

/** Pedaços contínuos com o mesmo estilo efetivo (para prévia e PDF). */
export function pedacos(p: ParagrafoComTrechos, prefixo = ''): Pedaco[] {
  const out: Pedaco[] = [];
  if (prefixo) out.push({inicio: -prefixo.length, texto: prefixo, estilo: p.style});
  const f = fronteiras(p, []);
  for (let i = 0; i + 1 < f.length; i++) out.push({inicio: f[i], texto: p.text.slice(f[i], f[i + 1]), estilo: estiloEm(p, f[i])});
  return out.filter(x => x.texto.length);
}

// ---------- Quebra de linhas com estilos misturados ----------
export type Segmento = {texto: string; estilo: Style; largura: number};
export type Palavra = {segmentos: Segmento[]; largura: number};
export type LinhaRica = {palavras: Palavra[]; largura: number; ultima: boolean};
export type Medir = (texto: string, estilo: Style) => number;

/**
 * Quebra os pedaços em linhas de no máximo `util` pontos, como o PDF já fazia
 * para o parágrafo inteiro: palavra por palavra e, se uma palavra não couber, letra por letra.
 */
export function quebrarLinhas(lista: Pedaco[], util: number, medir: Medir, base: Style): LinhaRica[] {
  const espaco = medir(' ', base);
  const linhasTexto: {ch: string; estilo: Style}[][] = [[]];
  for (const p of lista) for (const ch of p.texto) {
    if (ch === '\n') linhasTexto.push([]);
    else linhasTexto[linhasTexto.length - 1].push({ch, estilo: p.estilo});
  }
  const saida: LinhaRica[] = [];
  const palavraDe = (chars: {ch: string; estilo: Style}[]): Palavra => {
    const segmentos: Segmento[] = [];
    for (const c of chars) {
      const ult = segmentos[segmentos.length - 1];
      if (ult && ult.estilo === c.estilo) ult.texto += c.ch;
      else segmentos.push({texto: c.ch, estilo: c.estilo, largura: 0});
    }
    for (const s of segmentos) s.largura = medir(s.texto, s.estilo);
    return {segmentos, largura: segmentos.reduce((a, s) => a + s.largura, 0)};
  };
  for (const chars of linhasTexto) {
    const palavras: {ch: string; estilo: Style}[][] = [];
    let atual: {ch: string; estilo: Style}[] = [];
    for (const c of chars) {
      if (/\s/.test(c.ch)) { if (atual.length) palavras.push(atual); atual = []; }
      else atual.push(c);
    }
    if (atual.length) palavras.push(atual);
    let linha: Palavra[] = [], largura = 0;
    const fecha = () => { saida.push({palavras: linha, largura, ultima: false}); linha = []; largura = 0; };
    for (const pChars of palavras) {
      const w = palavraDe(pChars), candidata = linha.length ? largura + espaco + w.largura : w.largura;
      if (candidata <= util) { linha.push(w); largura = candidata; continue; }
      if (linha.length) fecha();
      if (w.largura <= util) { linha.push(w); largura = w.largura; continue; }
      let pedaco: {ch: string; estilo: Style}[] = [];
      for (const c of pChars) {
        if (pedaco.length && palavraDe([...pedaco, c]).largura > util) {
          const pw = palavraDe(pedaco);
          linha.push(pw); largura = pw.largura; fecha();
          pedaco = [];
        }
        pedaco.push(c);
      }
      if (pedaco.length) { const pw = palavraDe(pedaco); linha.push(pw); largura = pw.largura; }
    }
    saida.push({palavras: linha, largura, ultima: true});
  }
  return saida;
}
