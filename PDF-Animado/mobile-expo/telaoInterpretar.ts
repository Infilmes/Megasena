// "Criar meu Telão 3D": entende a descrição da pessoa em português (escrita ou ditada) e separa os
// ELEMENTOS (qualquer coisa: prato, macarrão, casa, carro, avião, alface, poste...) e o MOVIMENTO de cada um
// (escorrendo, voando, saindo da tela, pulando, girando, caindo, explodindo, chovendo...).
// Não existe catálogo de objetos: qualquer substantivo vira elemento; o dicionário abaixo só serve para
// (1) reconhecer as palavras de movimento, (2) saber se a coisa é mole/comprida (vira fios que escorrem)
// e (3) dar o nome em inglês ao motor de imagens quando a palavra for conhecida (o Z-Image entende melhor
// inglês). Palavra desconhecida segue em português mesmo. Tudo local, sem servidor. Lógica pura (node --test).

export const MOVIMENTOS = ['parado', 'escorrer', 'voar', 'aproximar', 'nadar', 'quicar', 'pular', 'girar', 'cair', 'explodir', 'chover'] as const;
export type MovimentoCriado = typeof MOVIMENTOS[number];
export const NOME_MOVIMENTO: Record<MovimentoCriado, string> = {
  parado: 'Parado no palco', escorrer: 'Escorrendo para fora', voar: 'Voando em volta', aproximar: 'Saindo da tela',
  nadar: 'Nadando para fora', quicar: 'Quicando', pular: 'Pulando', girar: 'Girando', cair: 'Caindo', explodir: 'Explodindo', chover: 'Chovendo',
};
/** modelo: modelo 3D procedural montado no aparelho (sempre disponível); relevo: foto/ilustração do Ilustrar
 * recortada com profundidade neural (opcional, maior realismo); fio: tubos flexíveis com física de corda. */
export type FormaCriada = 'modelo' | 'relevo' | 'fio';
export const FORMAS: readonly FormaCriada[] = ['modelo', 'relevo', 'fio'];
export type ElementoDescrito = {
  id: string;
  /** Como a pessoa escreveu (sem artigo), para mostrar e editar. */
  nome: string;
  movimento: MovimentoCriado;
  quantidade: number;
  forma: FormaCriada;
  /** Outro elemento de onde este sai (ex.: o macarrão sai do prato). */
  ancora?: string;
  /** Pedido para o Ilustrar (fundo neutro, objeto inteiro e sozinho). */
  pedido: string;
};
export type CenaDescrita = {descricao: string; elementos: ElementoDescrito[]; saiDaTela: boolean};
export const MAX_ELEMENTOS = 6, MAX_QUANTIDADE = 30;

import {movimentoNatural} from './telaoModelo.ts';

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// ---------- movimentos (radicais sem acento; a primeira regra que casar vale) ----------
const V = '(ndo|r|m|u|a|e|o|am|em|ou|ando|endo|indo|ar|er|ir)?$';
const verbo = (...radicais: string[]) => new RegExp('^(' + radicais.join('|') + ')' + V);
const REGRAS: [RegExp, MovimentoCriado][] = [
  [verbo('escorr', 'ping', 'derret', 'transbord', 'pend', 'gotej', 'desliz', 'escap', 'esparram', 'vaz', 'jorr'), 'escorrer'],
  [/^(chov(e|endo|er|ia)|chuva|neva(ndo|r)?|garoa(ndo)?)$/, 'chover'],
  [verbo('explod', 'estour', 'arrebent', 'espalh'), 'explodir'],
  [/^(voa(ndo|r|m)?|voo|voe|voou|flutua(ndo|r|m)?|plana(ndo|r)?|orbita(ndo|r)?|sobrevoa(ndo|r)?|paira(ndo|r)?|rodeando)$/, 'voar'],
  [verbo('nad', 'mergulh', 'boi'), 'nadar'],
  [verbo('quic', 'ricochete'), 'quicar'],
  [/^(pul(a|ando|ar|am|o|ou)|salta(ndo|r|m)?|saltitando)$/, 'pular'],
  [/^(gira(ndo|r|m)?|rodopia(ndo|r)?|roda(ndo|r)|rodopio|rotacionando|danca(ndo|r|m)?|bailando)$/, 'girar'],
  [/^(cai(ndo|r|u)?|caem|despenca(ndo|r)?|tomba(ndo|r)?|desaba(ndo|r)?)$/, 'cair'],
  [/^(saindo|sai|sair|saem|saiu|vindo|vem|vêm|aproximando|aproxima|avancando|avanca|correndo|corre|andando|anda|chegando|invadindo|indo)$/, 'aproximar'],
  [/^(parad[oa]s?|sentad[oa]s?|apoiad[oa]s?|pousad[oa]s?|deitad[oa]s?|servid[oa]s?)$/, 'parado'],
];
/** Expressões que só dizem "vem para fora da tela" (reforçam, mas não trocam o movimento principal). */
const SAIR = /\b(saindo|sai|sair|pra fora|para fora|fora da tela|da tela|em dire[cç][aã]o|na minha dire[cç][aã]o|ate mim|em mim|pulando da tela|pra cima de mim)\b/;
const FORA = /^(saindo|sai|sair|vindo|vem)$/;

export function movimentoDaPalavra(p: string): MovimentoCriado | null {
  const w = semAcento(p);
  if (w.length < 2) return null;
  for (const [r, m] of REGRAS) if (r.test(w)) return m;
  return null;
}

// ---------- coisas moles/compridas e líquidos (viram fios) ----------
const FIOS = ['macarrao', 'espaguete', 'talharim', 'miojo', 'lamen', 'noodle', 'fio', 'fios', 'corda', 'cordas', 'cabelo', 'cabelos', 'linha', 'linhas', 'mangueira', 'minhoca', 'minhocas', 'serpentina', 'serpentinas', 'fita', 'fitas', 'la', 'barbante', 'cipo', 'cipos', 'tentaculo', 'tentaculos', 'queijo derretido', 'mel', 'chocolate', 'calda', 'caramelo', 'tinta', 'slime', 'geleia', 'molho', 'agua', 'leite', 'suco', 'lava', 'cobra', 'cobras', 'corrente', 'correntes', 'cabo', 'cabos', 'alga', 'algas', 'gosma'];
/** Só o núcleo conta: "prato de macarrão" é prato (sólido); "macarrão" é fio. */
const ehFio = (nome: string) => { const n = semAcento(nome); const w = n.split(/\s+/).filter(x => !ARTIGOS.has(x)); const nuc = w[0] ?? ''; return FIOS.some(f => f.includes(' ') ? n.startsWith(f) : nuc === f || singular(nuc) === f); };

// ---------- números e quantidade ----------
const NUMEROS: Record<string, number> = {um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, duzia: 12, quinze: 15, vinte: 20, trinta: 30};
const MUITOS = ['muitos', 'muitas', 'varios', 'varias', 'monte', 'montes', 'chuva', 'bando', 'enxame', 'cardume', 'porcao', 'punhado', 'alguns', 'algumas'];
const ARTIGOS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'esse', 'essa', 'este', 'esta', 'aquele', 'aquela', 'de', 'do', 'da', 'dos', 'das']);
/** Palavras que só ligam a frase (não são coisa nem movimento). */
const LIGA = new Set(['que', 'quero', 'queria', 'gostaria', 'fazer', 'faca', 'faz', 'criar', 'crie', 'cria', 'mostrar', 'mostre', 'ver', 'tem', 'ter', 'tendo', 'estar', 'esta', 'estao', 'fica', 'ficar', 'ficando', 'bem', 'muito', 'todo', 'toda', 'todos', 'todas', 'tipo', 'assim', 'la', 'ali', 'aqui', 'entao', 'tambem', 'ainda', 'cena', 'imagem', 'telao', '3d', 'video', 'animacao', 'olho', 'nu']);

const NAO_PLURAL = new Set(['onibus', 'lapis', 'tenis', 'pires', 'atlas', 'virus', 'gas', 'mes', 'pais', 'tres', 'oculos', 'brocolis', 'cuscuz', 'arroz', 'giz', 'nariz', 'luz', 'voz', 'paz', 'cruz', 'mais', 'ananas', 'lapis', 'simples']);
const plural = (w: string) => w.length > 3 && /s$/.test(w) && !/ss$/.test(w) && !NAO_PLURAL.has(w);
/** Singular aproximado para ligar "almôndegas" a "almôndega", "pães" a "pão". */
export function singular(w: string) {
  const s = semAcento(w);
  if (s.endsWith('oes') || s.endsWith('aes')) return s.slice(0, -3) + 'ao';
  if (s.endsWith('ais')) return s.slice(0, -2) + 'l';
  if (s.endsWith('eis')) return s.slice(0, -3) + 'el';
  if (s.endsWith('res') || s.endsWith('zes') || s.endsWith('ses')) return s.slice(0, -2);
  if (s.endsWith('ns')) return s.slice(0, -2) + 'm';
  if (s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
}

// ---------- nomes em inglês para o motor de imagens (ajuda; desconhecida segue em português) ----------
export const INGLES: Record<string, string> = {
  prato: 'plate', tigela: 'bowl', panela: 'cooking pot', copo: 'glass', xicara: 'cup', caneca: 'mug', garfo: 'fork', colher: 'spoon', faca: 'knife', mesa: 'table', cadeira: 'chair', sofa: 'sofa', cama: 'bed', relogio: 'clock', livro: 'book', caneta: 'pen', lapis: 'pencil', garrafa: 'bottle', vaso: 'flower vase', lampada: 'light bulb', guarda_chuva: 'umbrella', chapeu: 'hat', sapato: 'shoe', tenis: 'sneaker', oculos: 'glasses', bola: 'ball', balao: 'balloon', presente: 'gift box', caixa: 'box', bolsa: 'handbag', mochila: 'backpack', celular: 'smartphone', computador: 'computer', televisao: 'television', guitarra: 'electric guitar', violao: 'acoustic guitar', piano: 'piano', tambor: 'drum', moeda: 'coin', dinheiro: 'banknote', nota: 'banknote', diamante: 'diamond', coroa: 'crown', espada: 'sword', escudo: 'shield', chave: 'key', foguete: 'rocket', estrela: 'star', coracao: 'red heart', nuvem: 'cloud', sol: 'sun', lua: 'moon', planeta: 'planet', terra: 'planet earth', arvore: 'tree', flor: 'flower', rosa: 'red rose', folha: 'leaf', pedra: 'rock', montanha: 'mountain', fogo: 'fire flame', gota: 'water drop', bolha: 'soap bubble', raio: 'lightning bolt',
  macarrao: 'spaghetti pasta', espaguete: 'spaghetti', almondega: 'meatball', pizza: 'pizza', hamburguer: 'hamburger', sanduiche: 'sandwich', batata: 'potato', batata_frita: 'french fries', pao: 'bread', queijo: 'cheese', ovo: 'egg', bolo: 'cake', sorvete: 'ice cream cone', chocolate: 'chocolate', pipoca: 'popcorn', doce: 'candy', bala: 'candy', pirulito: 'lollipop', biscoito: 'cookie', rosquinha: 'donut', donut: 'donut', cafe: 'coffee cup', suco: 'juice', leite: 'milk', mel: 'honey', fruta: 'fruit', maca: 'red apple', banana: 'banana', laranja: 'orange fruit', uva: 'grapes', morango: 'strawberry', melancia: 'watermelon', abacaxi: 'pineapple', limao: 'lemon', cereja: 'cherry', tomate: 'tomato', alface: 'lettuce', cenoura: 'carrot', milho: 'corn cob', brocolis: 'broccoli', cebola: 'onion', pimenta: 'chili pepper', carne: 'steak', frango: 'roasted chicken', peixe: 'fish', camarao: 'shrimp', salsicha: 'sausage', linguica: 'sausage', bacon: 'bacon', arroz: 'rice', feijao: 'beans', salada: 'salad', sopa: 'soup', molho: 'tomato sauce', lamen: 'ramen noodles', miojo: 'instant noodles', sushi: 'sushi', taco: 'taco', coxinha: 'coxinha', brigadeiro: 'brigadeiro chocolate truffle', pastel: 'fried pastry',
  casa: 'house', predio: 'building', castelo: 'castle', igreja: 'church', ponte: 'bridge', torre: 'tower', poste: 'street lamp post', semaforo: 'traffic light', placa: 'road sign', cerca: 'fence', porta: 'door', janela: 'window', escada: 'ladder', carro: 'car', moto: 'motorcycle', bicicleta: 'bicycle', caminhao: 'truck', onibus: 'bus', trem: 'train', aviao: 'airplane', aeronave: 'aircraft', helicoptero: 'helicopter', barco: 'boat', navio: 'ship', submarino: 'submarine', nave: 'spaceship', disco_voador: 'flying saucer', drone: 'drone', patinete: 'scooter', skate: 'skateboard', trator: 'tractor', ambulancia: 'ambulance', taxi: 'taxi',
  gato: 'cat', cachorro: 'dog', cao: 'dog', passaro: 'bird', borboleta: 'butterfly', abelha: 'bee', peixinho: 'goldfish', tubarao: 'shark', baleia: 'whale', golfinho: 'dolphin', polvo: 'octopus', tartaruga: 'turtle', sapo: 'frog', cobra: 'snake', leao: 'lion', tigre: 'tiger', urso: 'bear', elefante: 'elephant', girafa: 'giraffe', macaco: 'monkey', cavalo: 'horse', vaca: 'cow', porco: 'pig', galinha: 'chicken', pato: 'duck', coelho: 'rabbit', rato: 'mouse', dinossauro: 'dinosaur', dragao: 'dragon', unicornio: 'unicorn', coruja: 'owl', aguia: 'eagle', papagaio: 'parrot', pinguim: 'penguin', joaninha: 'ladybug', aranha: 'spider', formiga: 'ant', minhoca: 'earthworm', robo: 'robot', boneco: 'toy figure', ursinho: 'teddy bear', fantasma: 'ghost', abobora: 'pumpkin', caveira: 'skull', anjo: 'angel', fada: 'fairy', palhaco: 'clown',
  ouro: 'gold', prata: 'silver', madeira: 'wood', vidro: 'glass', papel: 'paper', metal: 'metal', plastico: 'plastic', pelucia: 'plush',
  corda: 'rope', fio: 'cable', fita: 'ribbon', serpentina: 'party streamer', mangueira: 'garden hose', corrente: 'metal chain', cabelo: 'hair', la: 'yarn', tinta: 'paint', agua: 'water', lava: 'lava', slime: 'green slime', confete: 'confetti', neve: 'snowflake', floco: 'snowflake', tentaculo: 'tentacle', cipo: 'jungle vine',
};
const CORES: Record<string, string> = {vermelho: 'red', vermelha: 'red', azul: 'blue', verde: 'green', amarelo: 'yellow', amarela: 'yellow', preto: 'black', preta: 'black', branco: 'white', branca: 'white', rosa: 'pink', roxo: 'purple', roxa: 'purple', laranja: 'orange', marrom: 'brown', cinza: 'gray', dourado: 'golden', dourada: 'golden', prateado: 'silver', prateada: 'silver', gigante: 'giant', pequeno: 'small', pequena: 'small', grande: 'big', antigo: 'old', antiga: 'old', novo: 'new', nova: 'new', fofo: 'cute', fofa: 'cute', quente: 'hot', gelado: 'cold', gelada: 'cold', esportivo: 'sports', voador: 'flying', voadora: 'flying', molhado: 'wet', derretido: 'melted', crocante: 'crispy', suculento: 'juicy', suculenta: 'juicy', brilhante: 'shiny', colorido: 'colorful', colorida: 'colorful'};
/** Nome em inglês quando todas as palavras importantes forem conhecidas; senão, o próprio português. */
export function nomeParaMotor(nome: string): {texto: string; ingles: boolean} {
  const w = semAcento(nome).split(/\s+/).filter(Boolean);
  const junto = (a: string, b?: string) => b ? INGLES[a + '_' + b] : undefined;
  const nucleo: string[] = [], adj: string[] = []; let complemento: string[] = [], conhecidas = 0, total = 0, depoisDe = false;
  for (let i = 0; i < w.length; i++) {
    const p = w[i];
    if (p === 'de' || p === 'do' || p === 'da' || p === 'com') { depoisDe = true; continue; }
    if (ARTIGOS.has(p)) continue;
    const par = junto(singular(p), w[i + 1] && singular(w[i + 1]));
    if (par) { (depoisDe ? complemento : nucleo).push(par); conhecidas++; total++; i++; continue; }
    const en = INGLES[singular(p)] ?? INGLES[p], cor = CORES[p];
    total++;
    if (cor && (nucleo.length || depoisDe)) { adj.push(cor); conhecidas++; continue; }
    if (en) { (depoisDe ? complemento : nucleo).push(en); conhecidas++; } else (depoisDe ? complemento : nucleo).push(p);
  }
  if (!total || conhecidas < total) return {texto: nome.trim(), ingles: false};
  complemento = complemento.filter(Boolean);
  // material vem antes em inglês: "moedas de ouro" → "gold coin", "bolo de chocolate" → "chocolate cake"
  const MATERIAL = new Set(['gold', 'silver', 'wood', 'glass', 'paper', 'metal', 'plastic', 'plush', 'chocolate', 'cheese', 'strawberry', 'lemon', 'orange fruit', 'banana']);
  if (complemento.length === 1 && MATERIAL.has(complemento[0])) { const c = complemento[0].replace(' fruit', ''); complemento = []; adj.push(c); }
  return {texto: [...adj, ...nucleo].join(' ') + (complemento.length ? ' of ' + complemento.join(' and ') : ''), ingles: true};
}
/** Pedido para o Ilustrar: um objeto só, inteiro, centrado, em fundo liso neutro (fácil de recortar). */
export function pedidoDoElemento(nome: string, forma: FormaCriada, quantidade: number) {
  const {texto, ingles} = nomeParaMotor(nome);
  if (!ingles) return 'Uma foto de estúdio de ' + texto.replace(/s$/, '') + ', um objeto só, inteiro, centralizado, sobre fundo cinza claro liso, luz suave, sem sombra no fundo';
  const um = quantidade > 1 && forma !== 'fio' ? 'a single ' : 'a ';
  const coisa = forma === 'fio' && /pasta|spaghetti|noodle|ramen/.test(texto) ? 'a heap of ' + texto : um + texto;
  return 'A studio product photo of ' + coisa + ', one isolated object, whole object visible, centered, on a plain light gray seamless background, soft even lighting, no text';
}

// ---------- análise da frase ----------
type Pedaco = {palavras: string[]; mov: MovimentoCriado | null; sai: boolean; origem: string[] | null};
/** Lugares que não são coisa: "saindo DA TELA", "caindo DO CÉU". */
const NAO_ORIGEM = new Set(['tela', 'telas', 'ar', 'mim', 'fora', 'cima', 'baixo', 'lado', 'dentro', 'frente', 'ceu', 'chao', 'nada', 'vez', 'monte', 'montes', 'mundo', 'nada', 'jeito', 'caixa', 'moldura']);
/** De onde a coisa sai: "escorrendo da tela DE UM CELULAR", "saindo DO PRATO" → ["celular"], ["prato"]. */
function origemDo(depois: string[]): string[] | null {
  let achou: string[] | null = null;
  for (let i = 0; i < depois.length; i++) {
    if (!/^(de|do|da|dos|das)$/.test(semAcento(depois[i]))) continue;
    let j = i + 1; while (j < depois.length && ARTIGOS.has(semAcento(depois[j]))) j++;
    const w = depois[j]; if (!w || NAO_ORIGEM.has(semAcento(w)) || movimentoDaPalavra(w) || LIGA.has(semAcento(w))) continue;
    const nome = [w]; for (let k = j + 1; k < depois.length && !/^(de|do|da|dos|das|para|pra|pelo|pela|em|no|na)$/.test(semAcento(depois[k])) && !movimentoDaPalavra(depois[k]); k++) nome.push(depois[k]);
    achou = nome;
  }
  return achou;
}
/** Divide em pedaços: vírgula, "e", "com", "mais", "enquanto", "junto com". */
function pedacos(texto: string): Pedaco[] {
  const limpo = texto.replace(/[!?.;:()"“”]/g, ',').replace(/\s+/g, ' ').trim();
  const partes = limpo.split(/,|\s+e\s+|\s+com\s+(?:o|a|os|as|uns|umas)?\s*|\s+mais\s+|\s+enquanto\s+|\s+junto\s+com\s+|\s+e\s+tamb[eé]m\s+/i).map(s => s.trim()).filter(Boolean);
  const out: Pedaco[] = [];
  for (const p of partes) {
    const ws = p.split(' ').filter(Boolean), sem = semAcento(p);
    let mov: MovimentoCriado | null = null; const coisa: string[] = [];
    let achouMov = false; const depois: string[] = [];
    for (let i = 0; i < ws.length; i++) {
      const w = semAcento(ws[i]);
      // "chuva de confetes", "explosão de pipoca", "nuvem de borboletas": o movimento vem antes da coisa
      const antes = ({chuva: 'chover', tempestade: 'chover', explosao: 'explodir', nuvem: 'voar', revoada: 'voar', enxame: 'voar', cascata: 'escorrer', rio: 'escorrer'} as Record<string, MovimentoCriado>)[w];
      if (antes && coisa.every(c => ARTIGOS.has(semAcento(c)) || semAcento(c) in NUMEROS) && ws[i + 1] && /^d[eoa]s?$/.test(semAcento(ws[i + 1]))) { mov = antes; coisa.length = 0; i++; continue; }
      const m = movimentoDaPalavra(ws[i]);
      if (m && !(m === 'parado' && !achouMov && coisa.length === 0)) {
        if (FORA.test(w)) { if (!mov) mov = 'aproximar'; achouMov = true; continue; }
        if (!mov || mov === 'aproximar') mov = m; achouMov = true; continue;
      }
      if (achouMov) { depois.push(ws[i]); continue; } // o que vem depois do movimento é complemento ("da tela", "pelo ar")
      if (LIGA.has(w)) continue;
      coisa.push(ws[i]);
    }
    out.push({palavras: coisa, mov, sai: SAIR.test(sem), origem: origemDo(depois)});
  }
  return out;
}
/** Tira artigos e números do começo; devolve o nome e a quantidade. */
function nomeEQuantidade(ws: string[]): {nome: string; quantidade: number | null} {
  let q: number | null = null; const r = [...ws];
  while (r.length) {
    const w = semAcento(r[0]);
    if (/^\d+$/.test(w)) { q = Math.min(MAX_QUANTIDADE, Math.max(1, +w)); r.shift(); continue; }
    if (w in NUMEROS && !(w === 'um' || w === 'uma')) { q = NUMEROS[w]; r.shift(); continue; }
    if (MUITOS.includes(w)) { q = 12; r.shift(); if (r[0] && /^d[eoa]s?$/.test(semAcento(r[0]))) r.shift(); continue; }
    if (ARTIGOS.has(w)) { if ((w === 'um' || w === 'uma') && q === null) q = 1; r.shift(); continue; }
    break;
  }
  while (r.length && (ARTIGOS.has(semAcento(r[r.length - 1])) || LIGA.has(semAcento(r[r.length - 1])))) r.pop();
  return {nome: r.join(' '), quantidade: q};
}
const nucleoDe = (nome: string) => singular(semAcento(nome).split(/\s+/).find(w => !ARTIGOS.has(w)) ?? '');
const palavrasDe = (nome: string) => semAcento(nome).split(/\s+/).filter(w => !ARTIGOS.has(w) && w !== 'com').map(singular);

let contador = 0;
const novoId = () => 'el' + (++contador).toString(36) + Date.now().toString(36).slice(-4);

/**
 * Lê a descrição e monta a lista de elementos. Exemplo:
 * "um prato de macarrão com o macarrão escorrendo saindo da tela e almôndegas voando" →
 *  prato de macarrão (parado), macarrão (escorrer, fios, sai do prato), almôndegas (voar, 8).
 */
export function interpretar(descricao: string): CenaDescrita {
  const texto = String(descricao ?? '').slice(0, 600).trim();
  if (!texto) throw Error('Escreva ou dite o que você quer ver saindo da tela.');
  const lista: ElementoDescrito[] = [];
  let saiDaTela = false;
  let ultimo: ElementoDescrito | null = null;
  const ditos = new Set<string>();
  for (const p of pedacos(texto)) {
    saiDaTela ||= p.sai;
    const {nome, quantidade} = nomeEQuantidade(p.palavras);
    if (!nome) { // só o movimento ("... e voando"): vale para o último elemento
      if (ultimo && p.mov) { ultimo.movimento = p.mov; ditos.add(ultimo.id); }
      continue;
    }
    const ehPlural = plural(semAcento(nome.split(' ')[0]));
    const nucleo = nucleoDe(nome);
    // mesmo elemento citado de novo ("o macarrão escorrendo"): junta
    const igual = lista.find(e => nucleoDe(e.nome) === nucleo);
    if (igual) { if (p.mov) { igual.movimento = p.mov; ditos.add(igual.id); } if (quantidade && quantidade > 1) igual.quantidade = quantidade; ultimo = igual; continue; }
    // citado como complemento de outro ("prato DE macarrão", "copo COM suco"): vira elemento próprio que sai dele
    const dono = lista.find(e => palavrasDe(e.nome).slice(1).includes(nucleo));
    // de onde sai ("escorrendo da tela de um celular"): a coisa de origem vira a base, parada atrás da tela
    let base = dono;
    if (!base && p.origem && lista.length < MAX_ELEMENTOS - 1) {
      const nomeOrigem = p.origem.join(' '), nucOrigem = nucleoDe(nomeOrigem);
      base = lista.find(e => nucleoDe(e.nome) === nucOrigem);
      if (!base) { base = {id: novoId(), nome: nomeOrigem, movimento: 'parado', quantidade: 1, forma: ehFio(nomeOrigem) ? 'fio' : 'modelo', pedido: ''}; base.pedido = pedidoDoElemento(nomeOrigem, base.forma, 1); lista.push(base); }
    }
    const forma: FormaCriada = ehFio(nome) ? 'fio' : 'modelo';
    let mov: MovimentoCriado = p.mov ?? (lista.length === 0 ? 'parado' : 'aproximar');
    if (forma === 'fio' && (mov === 'parado' || mov === 'aproximar') && base) mov = 'escorrer';
    const q = Math.min(MAX_QUANTIDADE, Math.max(1, quantidade ?? (ehPlural || mov === 'chover' || mov === 'explodir' ? (mov === 'chover' ? 16 : 8) : 1)));
    const el: ElementoDescrito = {id: novoId(), nome, movimento: mov, quantidade: forma === 'fio' ? Math.max(q, /macarr|espaguet|talharim|miojo|lamen|cabelo/.test(semAcento(nome)) ? 22 : 10) : q, forma, ...(base ? {ancora: base.id} : {}), pedido: ''};
    el.pedido = pedidoDoElemento(nome, forma, el.quantidade);
    if (p.mov) ditos.add(el.id);
    lista.push(el); ultimo = el;
    if (lista.length >= MAX_ELEMENTOS) break;
  }
  if (!lista.length) throw Error('Não encontrei nenhuma coisa na descrição. Diga o que é, por exemplo: "um carro voando".');
  // "saindo da tela" sem movimento próprio: quem estava parado (e não é a base de outro) vem para fora
  for (const e of lista) if (saiDaTela && e.movimento === 'parado' && !lista.some(o => o.ancora === e.id) && lista.length === 1) e.movimento = 'aproximar';
  // uma coisa só, sem dizer como se mexe: o jeito natural dela (peixe nada, pássaro e avião voam, o resto vem para fora)
  if (lista.length === 1 && !ditos.has(lista[0].id) && lista[0].forma !== 'fio') lista[0].movimento = movimentoNatural(lista[0].nome);
  return {descricao: texto, elementos: lista, saiDaTela};
}

/** Edição feita pela pessoa na lista (nome, movimento, quantidade, forma); refaz o pedido do Ilustrar. */
export function editarElemento(e: ElementoDescrito, m: Partial<Pick<ElementoDescrito, 'nome' | 'movimento' | 'quantidade' | 'forma' | 'ancora'>>): ElementoDescrito {
  const nome = m.nome !== undefined ? String(m.nome).trim().slice(0, 80) : e.nome;
  if (!nome) throw Error('O elemento precisa de um nome.');
  const movimento = m.movimento ?? e.movimento;
  if (!(MOVIMENTOS as readonly string[]).includes(movimento)) throw Error('Movimento inválido.');
  const forma = m.forma ?? (m.nome !== undefined ? (ehFio(nome) ? 'fio' : e.forma) : e.forma);
  if (!FORMAS.includes(forma)) throw Error('Forma inválida.');
  const quantidade = Math.round(m.quantidade ?? e.quantidade);
  if (!(quantidade >= 1 && quantidade <= MAX_QUANTIDADE)) throw Error('Quantidade entre 1 e ' + MAX_QUANTIDADE + '.');
  const ancora = m.ancora === undefined ? e.ancora : m.ancora || undefined;
  return {...e, nome, movimento, forma, quantidade, ...(ancora ? {ancora} : {ancora: undefined}), pedido: pedidoDoElemento(nome, forma, quantidade)};
}
/** Elemento novo acrescentado à mão. */
export function novoElemento(nome: string, movimento: MovimentoCriado = 'aproximar'): ElementoDescrito {
  const n = String(nome ?? '').trim();
  if (!n) throw Error('Escreva o nome do elemento.');
  const forma: FormaCriada = ehFio(n) ? 'fio' : 'modelo', q = plural(semAcento(n.split(' ')[0])) ? 8 : 1;
  return {id: novoId(), nome: n, movimento, quantidade: forma === 'fio' ? 10 : q, forma, pedido: pedidoDoElemento(n, forma, q)};
}
