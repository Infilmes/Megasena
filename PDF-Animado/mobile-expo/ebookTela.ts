// Lógica pura da tela "Criar meu e-book" (sem React): nomes de capítulo, arrastar para reordenar,
// ferramentas de escrita que funcionam no aparelho sem modelo de linguagem, e o pedido vindo do Estúdio.
// Nenhuma função aqui inventa texto: só reorganiza, corrige espaços e pontuação ou conta o que a pessoa escreveu.
import {move, validateBook, type Draft, type Paragraph, type Style} from './bookModel.ts';

/** "Capítulo 1 – O Controle da Mente" vira {rotulo:"Capítulo 1", nome:"O Controle da Mente"}. */
export function partesDoTitulo(titulo: string, indice: number): {rotulo: string; nome: string} {
  const rotulo = 'Capítulo ' + (indice + 1);
  const t = (titulo ?? '').trim();
  const m = /^cap[ií]tulo\s+\d+\s*(?:[–—:.-]\s*)?(.*)$/i.exec(t);
  return {rotulo, nome: m ? m[1].trim() : t};
}
/** Título completo mostrado na barra de navegação. */
export function tituloCompleto(titulo: string, indice: number) {
  const {rotulo, nome} = partesDoTitulo(titulo, indice);
  return nome ? rotulo + ' – ' + nome : rotulo;
}

/** Para onde vai o capítulo arrastado pela alça: posição de origem + deslocamento em linhas, dentro da lista. */
export function destinoDoArrasto(origem: number, dy: number, alturaLinha: number, total: number) {
  if (!Number.isSafeInteger(total) || total < 1 || !Number.isSafeInteger(origem) || origem < 0 || origem >= total) throw Error('Capítulo inválido.');
  if (!Number.isFinite(dy) || !Number.isFinite(alturaLinha) || alturaLinha <= 0) return origem;
  return Math.max(0, Math.min(total - 1, origem + Math.round(dy / alturaLinha)));
}
/** Move o capítulo de uma posição para outra (qualquer distância) e devolve o capítulo que fica selecionado. */
export function moverCapituloPara(d: Draft, de: number, para: number) {
  if (!Number.isSafeInteger(de) || de < 0 || de >= d.chapters.length || !Number.isSafeInteger(para)) throw Error('Capítulo inválido.');
  const destino = Math.max(0, Math.min(d.chapters.length - 1, para));
  return {livro: validateBook({...d, chapters: move(d.chapters, de, destino - de)}), indice: destino};
}

/** Marcadores → numerada → sem lista (o ícone de lista da barra alterna entre os três). */
export function proximaLista(l: Style['list']): Style['list'] { return l === 'none' ? 'bullet' : l === 'bullet' ? 'number' : 'none'; }

// ---------------- Revisão sem IA: espaços, pontuação, maiúsculas e palavras repetidas ----------------
export type Revisao = {texto: string; mudancas: number; itens: string[]};
export function revisarTexto(original: string): Revisao {
  const itens: string[] = [];
  let t = original;
  const passo = (re: RegExp, troca: string | ((...a: string[]) => string), aviso: string) => {
    let n = 0;
    t = t.replace(re, (...a: any[]) => { n++; return typeof troca === 'string' ? troca.replace(/\$(\d)/g, (_, k) => a[Number(k)] ?? '') : (troca as any)(...a); });
    if (n) itens.push(aviso + ' (' + n + ')');
    return n;
  };
  let total = 0;
  total += passo(/[ \t]{2,}/g, ' ', 'Espaços repetidos');
  total += passo(/[ \t]+([,.;:!?…)])/g, '$1', 'Espaço antes da pontuação');
  total += passo(/([,;:!?])(?=[A-Za-zÀ-ÿ])/g, '$1 ', 'Falta de espaço depois da pontuação');
  total += passo(/(?<=[a-zà-ÿ]{2})\.(?=[A-ZÀ-Ý])/g, '. ', 'Falta de espaço depois do ponto');
  total += passo(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])([A-Za-zÀ-ÖØ-öø-ÿ]+)\s+\1(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, (m: string, w: string) => w, 'Palavra repetida em seguida');
  total += passo(/(^|(?<![.…])[.!?]\s+|\n\s*)([a-zà-ÿ])/g, (m: string, antes: string, letra: string) => antes + letra.toUpperCase(), 'Letra maiúscula no começo da frase');
  total += passo(/[ \t]+$/gm, '', 'Espaço no fim da linha');
  return {texto: t, mudancas: total, itens};
}

/** Separa um parágrafo com linhas em branco (ou quebras de linha) em vários parágrafos, com o mesmo estilo. */
export function dividirEmParagrafos(p: Paragraph): Paragraph[] {
  const pedacos = p.text.split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean);
  if (pedacos.length <= 1) return [p];
  return pedacos.map((text, i) => ({text, style: {...p.style}, ...(i === 0 && p.link ? {link: p.link} : {}), ...(i === pedacos.length - 1 && p.image ? {image: p.image} : {})}));
}

/** Nome sugerido a partir da primeira frase do capítulo (até 7 palavras). */
export function sugerirNomeDoCapitulo(texto: string): string | null {
  const frase = texto.trim().split(/(?<=[.!?…])\s|\n/)[0]?.trim() ?? '';
  const palavras = frase.replace(/[.!?…:;,]+$/, '').split(/\s+/).filter(Boolean);
  if (!palavras.length) return null;
  const nome = palavras.slice(0, 7).join(' ');
  return nome.charAt(0).toUpperCase() + nome.slice(1) + (palavras.length > 7 ? '…' : '');
}

const palavrasDe = (t: string) => t.toLowerCase().match(/[a-zà-ÿ0-9]+(?:-[a-zà-ÿ0-9]+)*/gi) ?? [];
export function contagem(d: Draft, capitulo: number) {
  const textoDo = (i: number) => d.chapters[i].paragraphs.map(p => p.text).join('\n');
  const cap = palavrasDe(textoDo(capitulo)).length;
  const livro = d.chapters.reduce((s, _, i) => s + palavrasDe(textoDo(i)).length, 0);
  return {palavrasCapitulo: cap, palavrasLivro: livro, minutosCapitulo: Math.ceil(cap / 200), minutosLivro: Math.ceil(livro / 200)};
}
const COMUNS = new Set('para pela pelo pelas pelos como mais mas que quem quando onde porque porquê esse essa esses essas este esta estes estas isso isto aquilo aquele aquela seu sua seus suas meu minha nosso nossa você vocês eles elas ele ela nós uma umas uns dos das nos nas num numa com sem sobre entre também muito muita muitos muitas tudo todo toda todos todas ainda mesmo mesma depois antes então já não sim era foi são ser ter tem têm está estão estava há pois cada outro outra outros outras qual quais'.split(' '));
/** Palavras que mais se repetem (para a pessoa trocar por sinônimos, se quiser). */
export function maisRepetidas(texto: string, quantas = 5) {
  const conta = new Map<string, number>();
  for (const w of palavrasDe(texto)) if (w.length >= 4 && !COMUNS.has(w)) conta.set(w, (conta.get(w) ?? 0) + 1);
  return [...conta].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, quantas).map(([palavra, vezes]) => ({palavra, vezes}));
}

/** Pedido digitado no Estúdio usado como título do livro: uma linha, até 120 letras. */
export function tituloDoPedido(texto: string) { return texto.replace(/\s+/g, ' ').trim().slice(0, 120); }

// ---------------- Nome do capítulo com "Capítulo N" na frente ----------------
const PREFIXO = /^cap[ií]tulo\s+\d+\s*(?:[–—:.-]\s*)?/i;
/** Título no formato "Capítulo N…" (ou vazio): a tela mostra "Capítulo N" em cima e o nome embaixo. */
export function temPrefixo(titulo: string) { return !titulo.trim() || PREFIXO.test(titulo.trim()); }
/** Novo título quando a pessoa digita só o nome: "Capítulo N – nome" (ou só o nome, se o capítulo não usa o prefixo). */
/** Nome do capítulo para o campo de edição: tira só o "Capítulo N –" do começo e mantém os espaços que a
 * pessoa está digitando (com trim, "A " virava "A" e a palavra seguinte grudava: "AChegada", run 52304268386). */
export function nomeEmEdicao(titulo: string): string {
  const t = (titulo ?? '').replace(/^\s+/, '');
  const m = /^cap[ií]tulo\s+\d+(?:\s*[–—:.-]\s?)?(.*)$/is.exec(t);
  return m ? m[1] : t;
}
export function tituloComNome(tituloAtual: string, indice: number, nome: string) {
  if (!temPrefixo(tituloAtual)) return nome;
  const n = nome.replace(/^\s+/, '');
  return n ? 'Capítulo ' + (indice + 1) + ' – ' + n : 'Capítulo ' + (indice + 1);
}
/** Depois de mover, adicionar ou remover capítulos, o número de "Capítulo N" acompanha a posição. */
export function renumerar(d: Draft): Draft {
  let mudou = false;
  const chapters = d.chapters.map((c, i) => {
    const m = /^(cap[ií]tulo\s+)(\d+)/i.exec(c.title);
    if (!m || Number(m[2]) === i + 1) return c;
    mudou = true;
    return {...c, title: m[1] + (i + 1) + c.title.slice(m[0].length)};
  });
  return mudou ? validateBook({...d, chapters}) : d;
}

// ---------------- Aba IA (sem internet, sem modelo de linguagem): título, sumário, imagem do capítulo ----------------
const capitaliza = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * Até 3 títulos para o livro, tirados só do que a pessoa escreveu: o nome do 1º capítulo,
 * a palavra mais repetida do livro ("O/A …" não é inventado: vem do texto) e a 1ª frase curta.
 */
export function sugerirTitulosDoLivro(d: Draft): string[] {
  const out: string[] = [], add = (t: string | null | undefined) => { const x = (t ?? '').replace(/\s+/g, ' ').trim().replace(/[.!?…:;,]+$/, ''); if (x && x.length <= 80 && !out.some(o => o.toLowerCase() === x.toLowerCase()) && x.toLowerCase() !== d.title.trim().toLowerCase()) out.push(x); };
  const nomes = d.chapters.map((c, i) => partesDoTitulo(c.title, i).nome).filter(n => n && !/^cap[ií]tulo\s*\d*$/i.test(n));
  add(nomes[0]);
  const tudo = d.chapters.flatMap(c => c.paragraphs.map(p => p.text)).join('\n');
  const top = maisRepetidas(tudo, 2);
  if (top.length >= 2) add(capitaliza(top[0].palavra) + ' e ' + top[1].palavra); else if (top.length) add(capitaliza(top[0].palavra));
  const primeiro = d.chapters.flatMap(c => c.paragraphs).find(p => p.text.trim());
  if (primeiro) add(sugerirNomeDoCapitulo(primeiro.text)?.replace(/…$/, ''));
  return out.slice(0, 3);
}
/** Sumário em texto: "Capítulo 1 – Nome", um capítulo por linha, na ordem do livro. */
export function sumarioDoLivro(d: Draft): string {
  return d.chapters.map((c, i) => tituloCompleto(c.title, i)).join('\n');
}
/** Texto que vai para o Ilustrar desenhar a imagem do capítulo: nome do capítulo + começo do texto (até 600 letras). */
export function pedidoDeImagemDoCapitulo(d: Draft, capitulo: number): string | null {
  const c = d.chapters[capitulo]; if (!c) return null;
  const nome = partesDoTitulo(c.title, capitulo).nome, corpo = c.paragraphs.map(p => p.text.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  const t = [nome, corpo].filter(Boolean).join('. ');
  if (!t.trim()) return null;
  return Array.from(t).slice(0, 600).join('');
}
