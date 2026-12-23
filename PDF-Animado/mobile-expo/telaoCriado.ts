// "Criar meu Telão 3D": a cena criada pela pessoa (o que ela descreveu ou escolheu da galeria) depois de
// ilustrada, recortada e com profundidade. É isso que a cena 3D (telaoCriadoCena.ts) desenha, que o Animar
// guarda na camada e que viaja dentro do PDF Animado (a folha de imagens vai como imagem da camada).
// Lógica pura: o motor de imagens (Ilustrar), a profundidade e a galeria entram injetados.
import {MOVIMENTOS, MAX_ELEMENTOS, MAX_QUANTIDADE, FORMAS, type CenaDescrita, type ElementoDescrito, type FormaCriada, type MovimentoCriado} from './telaoInterpretar.ts';
import {receitaDe, corDoFio, validarReceita, type Receita} from './telaoModelo.ts';
import {recortarObjeto, montarAtlas, type MapaProfundidade} from './telaoRecorte.ts';
import {validarRelevo} from './relevo3D.ts';
import type {Imagem} from './profundidadeImagem.ts';

export const VERSAO_CENA_CRIADA = 1, DURACAO_CRIADA_MS = 10000;
export type ElementoCriado = {
  id: string; nome: string; movimento: MovimentoCriado; quantidade: number; forma: FormaCriada; ancora?: string;
  /** Cor média do objeto (fios usam como cor do tubo). */
  cor: string;
  /** Onde a imagem recortada está na folha (pixels) — só quando o elemento vem de imagem (relevo, ou fio com foto). */
  atlas?: {x: number; y: number; w: number; h: number};
  /** Grade de profundidade do objeto (0 = fora do objeto) — idem. */
  profundidade?: {columns: number; rows: number; samples: string};
  /** Receita do modelo 3D procedural (forma 'modelo'). */
  modelo?: Receita;
  origem: 'ilustrar' | 'galeria' | 'procedural';
};
export type CenaCriada = {versao: 1; descricao: string; duracaoMs: number; atlas: {largura: number; altura: number}; elementos: ElementoCriado[]};

const ID = /^[a-z0-9-]{1,40}$/i, COR = /^#[0-9a-f]{6}$/i;
const inteiro = (v: unknown, a: number, b: number) => Number.isSafeInteger(v) && (v as number) >= a && (v as number) <= b;
/** Confere tudo que vem de fora (arquivo da camada, PDF de outra pessoa). */
export function validarCenaCriada(c: unknown): CenaCriada {
  const x = c as CenaCriada;
  if (!x || typeof x !== 'object' || x.versao !== VERSAO_CENA_CRIADA || typeof x.descricao !== 'string' || x.descricao.length > 600) throw Error('Cena criada inválida.');
  if (!inteiro(x.duracaoMs, 2000, 60000) || !x.atlas || !inteiro(x.atlas.largura, 1, 2048) || !inteiro(x.atlas.altura, 1, 2048)) throw Error('Cena criada inválida.');
  if (!Array.isArray(x.elementos) || x.elementos.length < 1 || x.elementos.length > MAX_ELEMENTOS) throw Error('Cena criada sem elementos válidos.');
  const ids = new Set<string>();
  for (const e of x.elementos) {
    if (!e || typeof e !== 'object' || !ID.test(e.id) || ids.has(e.id) || typeof e.nome !== 'string' || !e.nome.trim() || e.nome.length > 80) throw Error('Elemento da cena inválido.');
    ids.add(e.id);
    if (!(MOVIMENTOS as readonly string[]).includes(e.movimento) || !inteiro(e.quantidade, 1, MAX_QUANTIDADE) || !FORMAS.includes(e.forma) || !COR.test(e.cor) || !['ilustrar', 'galeria', 'procedural'].includes(e.origem)) throw Error('Elemento da cena inválido.');
    if (e.forma === 'modelo') { if (e.atlas !== undefined || e.profundidade !== undefined || e.origem !== 'procedural') throw Error('Elemento da cena inválido.'); try { validarReceita(e.modelo); } catch { throw Error('Elemento da cena inválido.'); } continue; }
    if (e.modelo !== undefined) throw Error('Elemento da cena inválido.');
    if (e.forma === 'fio' && e.atlas === undefined && e.profundidade === undefined) { if (e.origem !== 'procedural') throw Error('Elemento da cena inválido.'); continue; }
    const a = e.atlas;
    if (!a || !inteiro(a.x, 0, 2047) || !inteiro(a.y, 0, 2047) || !inteiro(a.w, 1, 2048) || !inteiro(a.h, 1, 2048) || a.x + a.w > x.atlas.largura || a.y + a.h > x.atlas.altura) throw Error('Imagem do elemento fora da folha.');
    if (!e.profundidade) throw Error('Elemento da cena inválido.');
    validarRelevo({...e.profundidade, strength: 1, cutout: 0, solid: false});
  }
  for (const e of x.elementos) if (e.ancora !== undefined && (!ids.has(e.ancora) || e.ancora === e.id)) throw Error('Elemento preso a outro que não existe.');
  return x;
}

export type Ferramentas = {
  /** Ilustrar (Z-Image no aparelho): pedido → imagem RGBA. */
  ilustrar: (pedido: string, semente: number) => Promise<Imagem>;
  /** Profundidade neural (Depth Anything V2 no aparelho). */
  profundidade: (img: Imagem) => Promise<MapaProfundidade>;
  avisar?: (texto: string) => void;
  cancelado?: () => boolean;
};
/** Semente fixa por elemento (a mesma descrição dá a mesma cena); "Variar" soma 1. */
export function sementeDe(e: Pick<ElementoDescrito, 'nome'>, variacao = 0) { let s = 7 + variacao * 7919; for (const c of e.nome.toLowerCase()) s = (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0; return (s % 100000) + 1; }

/**
 * Para cada elemento: imagem (foto da galeria escolhida pela pessoa, ou gerada pelo Ilustrar com fundo neutro),
 * profundidade neural, recorte do fundo; no fim, folha única com tudo. Devolve a cena pronta e a folha.
 */
export async function montarCenaCriada(desc: CenaDescrita, fotos: Partial<Record<string, Imagem>>, f: Ferramentas, variacao = 0): Promise<{cena: CenaCriada; atlas: Imagem; imagens: Record<string, Imagem>}> {
  if (!desc.elementos.length) throw Error('Nenhum elemento para criar.');
  const recortes: (ReturnType<typeof recortarObjeto> | null)[] = [], imagens: Record<string, Imagem> = {};
  for (let i = 0; i < desc.elementos.length; i++) {
    const e = desc.elementos[i], k = i + 1 + ' de ' + desc.elementos.length;
    if (f.cancelado?.()) throw Error('Criação cancelada.');
    // modelo 3D procedural e fios sem foto: montados no aparelho, sem imagem (funciona sempre, sem baixar nada)
    if (!fotos[e.id] && (e.forma === 'modelo' || e.forma === 'fio')) { f.avisar?.('Montando ' + e.nome + ' em 3D (' + k + ')…'); recortes.push(null); continue; }
    let img = fotos[e.id];
    if (!img) { f.avisar?.('Ilustrando ' + e.nome + ' (' + k + ')…'); img = await f.ilustrar(e.pedido, sementeDe(e, variacao)); }
    imagens[e.id] = img;
    if (f.cancelado?.()) throw Error('Criação cancelada.');
    f.avisar?.('Calculando a profundidade de ' + e.nome + ' (' + k + ')…');
    const mapa = await f.profundidade(img);
    f.avisar?.('Recortando o fundo de ' + e.nome + ' (' + k + ')…');
    try { recortes.push(recortarObjeto(img, mapa)); } catch (erro) { throw Error(e.nome + ': ' + (erro instanceof Error ? erro.message : String(erro))); }
  }
  const comImagem = recortes.filter((r): r is NonNullable<typeof r> => !!r);
  const {atlas, posicoes} = comImagem.length ? montarAtlas(comImagem.map(r => r.imagem)) : {atlas: {width: 1, height: 1, data: new Uint8Array(4)}, posicoes: []};
  let j = 0;
  const cena: CenaCriada = {
    versao: 1, descricao: desc.descricao, duracaoMs: DURACAO_CRIADA_MS, atlas: {largura: atlas.width, altura: atlas.height},
    elementos: desc.elementos.map((e, i): ElementoCriado => {
      const base = {id: e.id, nome: e.nome, movimento: e.movimento, quantidade: e.quantidade, ...(e.ancora ? {ancora: e.ancora} : {})};
      const rc = recortes[i];
      if (!rc) return e.forma === 'fio' ? {...base, forma: 'fio', cor: corDoFio(e.nome), origem: 'procedural'} : (() => { const modelo = receitaDe(e.nome, e.movimento); return {...base, forma: 'modelo', cor: modelo.cor, modelo, origem: 'procedural'}; })();
      // foto da galeria num elemento 'modelo' vira peça em relevo (a foto é o que a pessoa quer ver)
      return {...base, forma: e.forma === 'fio' ? 'fio' : 'relevo', cor: rc.cor, atlas: posicoes[j++], profundidade: rc.profundidade, origem: fotos[e.id] ? 'galeria' : 'ilustrar'};
    }),
  };
  return {cena: validarCenaCriada(cena), atlas, imagens};
}

/** Troca só o movimento/quantidade de um elemento já pronto (sem ilustrar de novo). */
export function ajustarCena(c: CenaCriada, id: string, m: Partial<Pick<ElementoCriado, 'movimento' | 'quantidade' | 'forma'>>): CenaCriada {
  // trocar de forma entre modelo e imagem exige montar de novo (o que a tela faz); aqui só fio ⇄ relevo
  return validarCenaCriada({...c, elementos: c.elementos.map(e => e.id === id ? {...e, ...m} : e)});
}
