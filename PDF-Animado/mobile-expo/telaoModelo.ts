// "Criar meu Telão 3D" — caminho procedural (funciona sozinho, no aparelho, sem baixar nada):
// cada coisa que a pessoa descreve vira uma RECEITA de modelo 3D (arquétipo + cores + proporções + material),
// que telaoModeloCena.ts monta com primitivas, curvas e partículas e anima (patas, cauda, asas, nadadeiras,
// rodas, erupção...). Não há cena pronta nem bicho pronto: a receita é composta a partir das palavras da pessoa
// ("peixe dourado", "bicicleta vermelha", "avião de papel", "vulcão de chocolate", "prato de feijoada").
// Palavras conhecidas dão a forma certa (cachorro → quadrúpede de orelha caída e focinho; peixe → corpo
// fusiforme com cauda que ondula). Palavra desconhecida NÃO é recusada: vira um arquétipo pela categoria
// (pelo verbo: nadando → peixe, voando → ave/objeto voador, pulando/correndo → bicho de quatro patas;
// pelo contexto: "prato de X" → prato com porções de X; senão um objeto arredondado na cor dita).
// O Ilustrar (Z-Image) continua como caminho de maior qualidade (foto recortada em relevo), opcional.
// Lógica pura (node --test).
import {semAcento, singular, type MovimentoCriado} from './telaoInterpretar.ts';

export const ARQUETIPOS = [
  'quadrupede', 'peixe', 'polvo', 'ave', 'inseto', 'serpente', 'humano',
  'carro', 'bicicleta', 'aviao', 'aviao_papel', 'helicoptero', 'barco', 'foguete', 'disco',
  'prato', 'tigela', 'copo', 'fruta', 'morango', 'bolo', 'casquinha', 'hamburguer', 'rosquinha', 'pizza', 'pao',
  'vulcao', 'casa', 'predio', 'arvore', 'flor', 'tela', 'bola', 'balao', 'astro', 'estrela', 'coracao', 'nuvem', 'gota',
  'caixa', 'livro', 'moeda', 'joia', 'generico',
] as const;
export type Arquetipo = typeof ARQUETIPOS[number];
export type FormaPorcao = 'graos' | 'monte' | 'fatia' | 'folha' | 'pedaco' | 'fios' | 'liquido';
export type Porcao = {cor: string; forma: FormaPorcao};
export type Receita = {
  arquetipo: Arquetipo;
  cor: string; cor2: string; cor3: string;
  material: 'fosco' | 'brilho' | 'metal' | 'papel' | 'vidro';
  /** Proporções e detalhes (números pequenos; cada arquétipo lê os seus). */
  p: Record<string, number>;
  /** Porções de comida em pratos, tigelas e copos. */
  porcoes?: Porcao[];
  /** Arquétipo veio de palavra conhecida (true) ou da categoria (false, palavra nova). */
  conhecido: boolean;
};

type Entrada = [Arquetipo, string, string?, Record<string, number>?, string?];
// cor, cor2 e parâmetros. A 5ª posição é a cor3 (detalhe).
const L: Record<string, Entrada> = {
  // ---------- bichos de quatro patas (orelha: 0 caída, 1 pontuda, 2 redonda, 3 longa, 4 grande; cauda: 0 nenhuma, 1 curta, 2 longa, 3 fofa) ----------
  cachorro: ['quadrupede', '#b5773c', '#4a2c14', {orelha: 0, focinho: 1, cauda: 2, pernas: 1}], cao: ['quadrupede', '#b5773c', '#4a2c14', {orelha: 0, focinho: 1, cauda: 2}],
  cachorrinho: ['quadrupede', '#d9a66b', '#6b3f1d', {orelha: 0, focinho: .8, cauda: 2, pernas: .8, cabeca: 1.25}], filhote: ['quadrupede', '#d9a66b', '#6b3f1d', {orelha: 0, focinho: .8, cauda: 2, pernas: .8, cabeca: 1.25}],
  gato: ['quadrupede', '#e39a4c', '#fff1de', {orelha: 1, focinho: .35, cauda: 2, pernas: .95, bigode: 1}], gatinho: ['quadrupede', '#e39a4c', '#fff1de', {orelha: 1, focinho: .35, cauda: 2, pernas: .85, cabeca: 1.25, bigode: 1}],
  cavalo: ['quadrupede', '#7a4a2a', '#24150c', {orelha: 1, focinho: 1.5, cauda: 3, pernas: 1.7, pescoco: 1.3, juba: 1, corpo: 1.2}],
  unicornio: ['quadrupede', '#f6f2fb', '#d98ad8', {orelha: 1, focinho: 1.4, cauda: 3, pernas: 1.6, pescoco: 1.3, juba: 1, corpo: 1.15, chifre: 2}, '#f3c64a'],
  vaca: ['quadrupede', '#f4f4f2', '#1e1e1e', {orelha: 0, focinho: 1.1, cauda: 2, pernas: 1.2, chifre: 1, manchas: 1, corpo: 1.25, gordo: 1.2}, '#f2b3b8'],
  boi: ['quadrupede', '#8a5a3a', '#2a1a10', {orelha: 0, focinho: 1.1, cauda: 2, pernas: 1.2, chifre: 1, corpo: 1.25, gordo: 1.25}],
  porco: ['quadrupede', '#f3a6b2', '#e07f92', {orelha: 1, focinho: .45, cauda: 1, pernas: .75, gordo: 1.35, disco: 1}],
  leao: ['quadrupede', '#d9a14a', '#8a5420', {orelha: 2, focinho: .9, cauda: 2, pernas: 1.15, juba: 2}], tigre: ['quadrupede', '#e8822a', '#1d1d1d', {orelha: 2, focinho: .9, cauda: 2, pernas: 1.1, listras: 1}],
  onca: ['quadrupede', '#e0a14a', '#2a1d10', {orelha: 2, focinho: .9, cauda: 2, pernas: 1.1, manchas: 2}], urso: ['quadrupede', '#6b4a2e', '#3a2616', {orelha: 2, focinho: .8, cauda: 1, pernas: .9, gordo: 1.45}],
  ursinho: ['quadrupede', '#b07a4a', '#e8cfae', {orelha: 2, focinho: .6, cauda: 1, pernas: .8, gordo: 1.3, cabeca: 1.35}], panda: ['quadrupede', '#f5f5f2', '#1b1b1b', {orelha: 2, focinho: .6, cauda: 1, pernas: .9, gordo: 1.45, panda: 1}],
  elefante: ['quadrupede', '#8f9098', '#6f7078', {orelha: 4, focinho: 0, cauda: 1, pernas: 1.35, gordo: 1.7, tromba: 1, corpo: 1.1}, '#f4efe2'],
  girafa: ['quadrupede', '#ebb956', '#8a5420', {orelha: 1, focinho: 1.2, cauda: 2, pernas: 1.9, pescoco: 2.8, manchas: 2, chifre: 3}],
  coelho: ['quadrupede', '#ece6dc', '#f2b6bf', {orelha: 3, focinho: .35, cauda: 3, pernas: .7, cabeca: 1.2}], rato: ['quadrupede', '#9b9b9e', '#f2b6bf', {orelha: 2, focinho: .9, cauda: 2, pernas: .55, cabeca: .9, fino: 1}],
  raposa: ['quadrupede', '#d9692a', '#f6efe4', {orelha: 1, focinho: 1.2, cauda: 3, pernas: 1}], lobo: ['quadrupede', '#7d7d82', '#d9d9d9', {orelha: 1, focinho: 1.3, cauda: 3, pernas: 1.2}],
  ovelha: ['quadrupede', '#f3efe3', '#2a2a2a', {orelha: 0, focinho: .7, cauda: 1, pernas: .9, gordo: 1.5, la: 1}], cabra: ['quadrupede', '#e6dfd2', '#6b5a4a', {orelha: 0, focinho: 1, cauda: 1, pernas: 1.1, chifre: 1}],
  macaco: ['quadrupede', '#7a5232', '#e3c29a', {orelha: 2, focinho: .5, cauda: 2, pernas: 1, cabeca: 1.15}], dinossauro: ['quadrupede', '#5c9e55', '#3b6e36', {orelha: 5, focinho: 1.4, cauda: 4, pernas: 1.3, pescoco: 1.8, corpo: 1.4, gordo: 1.3}],
  dragao: ['quadrupede', '#3f9a5a', '#e0b04a', {orelha: 1, focinho: 1.5, cauda: 4, pernas: 1.1, pescoco: 1.4, corpo: 1.3, asas: 1, chifre: 1}],
  tartaruga: ['quadrupede', '#7aa25a', '#5a4024', {orelha: 5, focinho: .5, cauda: 1, pernas: .45, casco: 1, cabeca: .8}], jacare: ['quadrupede', '#4d6b3a', '#c9c48a', {orelha: 5, focinho: 2.2, cauda: 4, pernas: .45, corpo: 1.8}],
  sapo: ['quadrupede', '#55b04a', '#e8e27a', {orelha: 5, focinho: .2, cauda: 0, pernas: .6, gordo: 1.3, cabeca: 1.2, sapo: 1}], hamster: ['quadrupede', '#e0a870', '#fff4e4', {orelha: 2, focinho: .3, cauda: 0, pernas: .4, gordo: 1.6}],
  // ---------- água ----------
  peixe: ['peixe', '#4f9fd6', '#d9eefb'], peixinho: ['peixe', '#f5a623', '#ffd27a'], tubarao: ['peixe', '#7d8fa0', '#eef2f5', {tubarao: 1, comprido: 1.4}], baleia: ['peixe', '#3e5f80', '#cfd9e3', {comprido: 1.6, gordo: 1.4, baleia: 1}],
  golfinho: ['peixe', '#8fa8bf', '#eef2f5', {comprido: 1.4, golfinho: 1}], salmao: ['peixe', '#f08a6a', '#f6c9b5'], sardinha: ['peixe', '#a9b6c2', '#eef2f5', {comprido: 1.2}], polvo: ['polvo', '#d6577a', '#f2a6b8'], lula: ['polvo', '#f0d3c4', '#e9b5a4'],
  // ---------- aves e insetos ----------
  passaro: ['ave', '#3f8fd6', '#f2c94c'], passarinho: ['ave', '#f2c94c', '#f08a24'], papagaio: ['ave', '#2fae4a', '#e8452c'], arara: ['ave', '#e33b2e', '#2f7fd6'], galinha: ['ave', '#f6f2ea', '#e03b2e', {gordo: 1.3}],
  pato: ['ave', '#f6d34a', '#f08a24', {gordo: 1.2}], coruja: ['ave', '#8a6a4a', '#f2d9a6', {coruja: 1}], aguia: ['ave', '#5a3d24', '#f5f2ea', {grande: 1.3}], pombo: ['ave', '#9a9ea8', '#5a6a7a'], pinguim: ['ave', '#1d1d22', '#f5f5f2', {pinguim: 1}],
  gaivota: ['ave', '#f5f5f2', '#9aa3ad'], beija_flor: ['ave', '#2fae8a', '#a33bd6', {pequeno: 1}], borboleta: ['inseto', '#2f7fd6', '#f6a800', {tipo: 0}], abelha: ['inseto', '#f6c21a', '#1b1b1b', {tipo: 1}],
  joaninha: ['inseto', '#e0261f', '#151515', {tipo: 2}], mosca: ['inseto', '#2a2a30', '#9ab', {tipo: 1}], libelula: ['inseto', '#2fa6c9', '#cdeffa', {tipo: 0, fino: 1}], vagalume: ['inseto', '#3a3a2a', '#f6f04a', {tipo: 1, brilha: 1}],
  cobra: ['serpente', '#4f9a3a', '#e0d24a'], serpente: ['serpente', '#4f9a3a', '#e0d24a'], lagarta: ['serpente', '#8fd14f', '#3a7a1f', {lagarta: 1}], minhoca: ['serpente', '#d98a8a', '#b86a6a', {lagarta: 1}],
  // ---------- gente ----------
  pessoa: ['humano', '#2f7fd6', '#3a2a1a'], homem: ['humano', '#2f5f9a', '#2a1d10'], mulher: ['humano', '#d6457a', '#5a3214', {cabelo: 2}], menino: ['humano', '#e0452c', '#3a2614', {crianca: 1}], menina: ['humano', '#a35ad6', '#6b3a14', {crianca: 1, cabelo: 2}],
  crianca: ['humano', '#f2a41a', '#3a2614', {crianca: 1}], bebe: ['humano', '#f6e0ea', '#c9a27a', {crianca: 2}], palhaco: ['humano', '#e0261f', '#f27a1a', {palhaco: 1}], astronauta: ['humano', '#f2f2f2', '#d9d9d9', {astronauta: 1}],
  robo: ['humano', '#b5bcc6', '#4ad6f2', {robo: 1}], boneco: ['humano', '#e0452c', '#f2c94c', {crianca: 1}], bailarina: ['humano', '#f6a6c9', '#5a3214', {cabelo: 2}], fantasma: ['gota', '#f4f6fb', '#1b1b1b', {fantasma: 1}],
  // ---------- veículos ----------
  carro: ['carro', '#d62828', '#222831'], carrinho: ['carro', '#2f7fd6', '#222831', {pequeno: 1}], taxi: ['carro', '#f6c21a', '#222831'], ambulancia: ['carro', '#f5f5f2', '#e0261f', {tipo: 1}], caminhao: ['carro', '#2f6fb5', '#d9d9d9', {tipo: 1}],
  onibus: ['carro', '#f2b21a', '#2a2a30', {tipo: 2}], van: ['carro', '#f5f5f2', '#2a2a30', {tipo: 1}], jipe: ['carro', '#4d6b3a', '#222', {alto: 1}], trator: ['carro', '#3a9a3a', '#f2c21a', {tipo: 3}], trem: ['carro', '#c9302c', '#2a2a30', {tipo: 4}],
  bicicleta: ['bicicleta', '#d62828', '#1d1d1d'], bike: ['bicicleta', '#d62828', '#1d1d1d'], moto: ['bicicleta', '#1d1d1d', '#d62828', {moto: 1}], motocicleta: ['bicicleta', '#1d1d1d', '#d62828', {moto: 1}], patinete: ['bicicleta', '#2f7fd6', '#1d1d1d', {patinete: 1}],
  skate: ['caixa', '#e0452c', '#1d1d1d', {skate: 1}], aviao: ['aviao', '#f2f4f7', '#2f6fb5'], aviaozinho: ['aviao', '#f2f4f7', '#e0261f', {helice: 1}], aeronave: ['aviao', '#f2f4f7', '#2f6fb5'], jato: ['aviao', '#c9ced6', '#2f6fb5'],
  helicoptero: ['helicoptero', '#e0261f', '#1d1d1d'], drone: ['helicoptero', '#2a2a30', '#9aa3ad', {drone: 1}], barco: ['barco', '#c9302c', '#f5f5f2'], navio: ['barco', '#1d2f4a', '#f5f5f2', {navio: 1}], veleiro: ['barco', '#f5f5f2', '#f5f5f2'],
  canoa: ['barco', '#8a5a3a', '#f5f5f2', {canoa: 1}], submarino: ['barco', '#f2c21a', '#1d1d1d', {submarino: 1}], foguete: ['foguete', '#f2f4f7', '#e0261f'], nave: ['disco', '#b5bcc6', '#7fe0ff'], disco_voador: ['disco', '#b5bcc6', '#7fe0ff'], ovni: ['disco', '#b5bcc6', '#7fe0ff'],
  // ---------- comida ----------
  prato: ['prato', '#f6f6f4', '#d9d9d9'], travessa: ['prato', '#f6f6f4', '#d9d9d9', {oval: 1}], bandeja: ['prato', '#c9ced6', '#9aa3ad', {oval: 1}], tigela: ['tigela', '#f2f2ee', '#d9d9d9'], cumbuca: ['tigela', '#7a4a2a', '#5a3214'],
  copo: ['copo', '#e8f4fb', '#4f9fd6'], xicara: ['copo', '#f6f6f4', '#5a3214', {xicara: 1}], caneca: ['copo', '#d62828', '#5a3214', {xicara: 1, alto: 1}], taca: ['copo', '#e8f4fb', '#9a1f3a', {taca: 1}], garrafa: ['copo', '#3a8a4a', '#3a8a4a', {garrafa: 1}], lata: ['copo', '#d62828', '#d62828', {lata: 1}],
  maca: ['fruta', '#d62828', '#5a8a2a', {maca: 1}], laranja: ['fruta', '#f28a1a', '#4a8a2a'], limao: ['fruta', '#7ac142', '#4a8a2a', {oval: 1}], tomate: ['fruta', '#e0261f', '#3a8a2a', {achatado: 1}], cereja: ['fruta', '#a3122a', '#3a7a2a', {pequeno: 1, cabo: 2}],
  pera: ['fruta', '#c9d65a', '#6b4a2a', {pera: 1}], pessego: ['fruta', '#f6a66b', '#4a8a2a'], manga: ['fruta', '#f2b21a', '#e0452c', {oval: 1}], coco: ['fruta', '#6b4a2a', '#5a3214', {grande: 1}], melancia: ['fruta', '#2f7a2f', '#9fd16b', {melancia: 1}],
  melao: ['fruta', '#d9d98a', '#a3a35a', {oval: 1, grande: 1}], uva: ['fruta', '#6b2f8a', '#4a7a2a', {uva: 1}], banana: ['fruta', '#f6d34a', '#6b4a2a', {banana: 1}], abacaxi: ['fruta', '#e0a83a', '#3a8a2a', {abacaxi: 1}], kiwi: ['fruta', '#8a6a3a', '#7ac142', {oval: 1}],
  morango: ['morango', '#e0261f', '#3a9a2a', undefined, '#f6e27a'], bolo: ['bolo', '#f3d9b0', '#f6f2f6', undefined, '#d62828'], torta: ['bolo', '#e0a85a', '#f6f2f6', {baixo: 1}, '#a3122a'], cupcake: ['bolo', '#c98a5a', '#f6b6d6', {cupcake: 1}, '#d62828'],
  sorvete: ['casquinha', '#f6b6d6', '#f6f0e0', undefined, '#d9a55b'], picole: ['casquinha', '#e0452c', '#f6d34a', {picole: 1}], hamburguer: ['hamburguer', '#d9984a', '#5a3214'], sanduiche: ['hamburguer', '#f0d9a6', '#e8b07a', {sanduiche: 1}],
  rosquinha: ['rosquinha', '#d9a05a', '#f28ab8'], donut: ['rosquinha', '#d9a05a', '#f28ab8'], sonho: ['pao', '#e0b06a', '#f6f2f0', {sonho: 1}], pizza: ['pizza', '#e8c06a', '#d6301f', undefined, '#a3122a'], pao: ['pao', '#d9984a', '#f3d9b0'],
  croissant: ['pao', '#e0a03a', '#f3d9b0', {croissant: 1}], coxinha: ['gota', '#d9862a', '#b5641a', {coxinha: 1}], pastel: ['pao', '#e8b85a', '#f3d9b0', {pastel: 1}], ovo: ['gota', '#f6f2ea', '#f6c21a', {ovo: 1}], queijo: ['caixa', '#f6c84a', '#e0a83a', {queijo: 1}],
  chocolate: ['caixa', '#5a3420', '#3b1f10', {barra: 1}], biscoito: ['moeda', '#d9a05a', '#5a3420', {biscoito: 1}], bolacha: ['moeda', '#d9a05a', '#5a3420', {biscoito: 1}], pirulito: ['balao', '#e0261f', '#f6f6f4', {pirulito: 1}],
  brigadeiro: ['bola', '#4a2a18', '#f6f6f4', {granulado: 1}], bala: ['bola', '#e0261f', '#f6f6f4', {bala: 1}], doce: ['bola', '#f28ab8', '#f6f6f4', {bala: 1}], pipoca: ['nuvem', '#f8eed0', '#f2c94c', {pipoca: 1}],
  cachorro_quente: ['hamburguer', '#e0a85a', '#c9442a', {hotdog: 1}], batata_frita: ['tigela', '#d62828', '#f2c94c', {fritas: 1}], sushi: ['bolo', '#f6f6f4', '#f08a6a', {sushi: 1}, '#1d2a1d'],
  // ---------- lugares, natureza e coisas ----------
  vulcao: ['vulcao', '#5a4a40', '#ff6a1a', {lava: 1}], montanha: ['vulcao', '#7a8a7a', '#f6f6f6', {neve: 1}], casa: ['casa', '#f2e2c2', '#c9442a'], casinha: ['casa', '#f2e2c2', '#c9442a'], cabana: ['casa', '#8a5a3a', '#5a3214'],
  castelo: ['casa', '#c9c4b8', '#5a6a8a', {castelo: 1}], igreja: ['casa', '#f6f2ea', '#8a5a3a', {torre: 1}], predio: ['predio', '#8a96a6', '#f6e27a'], arranha_ceu: ['predio', '#6a7a8f', '#9fe0ff', {alto: 1.6}], torre: ['predio', '#a6a29a', '#f6e27a', {fino: 1}],
  arvore: ['arvore', '#3f9a3a', '#6b4a2a'], pinheiro: ['arvore', '#2f7a3a', '#6b4a2a', {pinheiro: 1}], palmeira: ['arvore', '#3fa04a', '#8a6a4a', {palmeira: 1}], coqueiro: ['arvore', '#3fa04a', '#8a6a4a', {palmeira: 1}], cacto: ['arvore', '#4f9a4a', '#f6f6f4', {cacto: 1}],
  flor: ['flor', '#f28ab8', '#f6d34a'], rosa: ['flor', '#d6142a', '#a3122a', {rosa: 1}], girassol: ['flor', '#f6c21a', '#5a3214', {grande: 1}], tulipa: ['flor', '#e0261f', '#f6d34a', {tulipa: 1}], margarida: ['flor', '#f6f6f4', '#f6c21a'],
  celular: ['tela', '#1d1d22', '#3aa0ff'], smartphone: ['tela', '#1d1d22', '#3aa0ff'], telefone: ['tela', '#1d1d22', '#3aa0ff'], tablet: ['tela', '#2a2a30', '#3aa0ff', {tablet: 1}], televisao: ['tela', '#1d1d22', '#3aa0ff', {tv: 1}], tv: ['tela', '#1d1d22', '#3aa0ff', {tv: 1}],
  computador: ['tela', '#2a2a30', '#3aa0ff', {tv: 1}], notebook: ['tela', '#9aa3ad', '#3aa0ff', {notebook: 1}], bola: ['bola', '#f6f6f4', '#1d1d1d', {futebol: 1}], bolinha: ['bola', '#e0261f', '#f6f6f4'], balao: ['balao', '#e0261f', '#f6f6f4'], bexiga: ['balao', '#e0261f', '#f6f6f4'],
  bolha: ['bola', '#cfefff', '#ffffff', {bolha: 1}], planeta: ['astro', '#d9a05a', '#e8d2a6', {anel: 1}], terra: ['astro', '#2f6fd6', '#3fa04a', {terra: 1}], lua: ['astro', '#c9c9c4', '#8a8a86', {lua: 1}], sol: ['astro', '#f6c21a', '#ff8a1a', {sol: 1}],
  estrela: ['estrela', '#f6c21a', '#f6e27a'], coracao: ['coracao', '#e0261f', '#ff6a8a'], nuvem: ['nuvem', '#f6f8fb', '#dfe6ee'], gota: ['gota', '#4fb0f2', '#cfefff'], lagrima: ['gota', '#7fc6f6', '#cfefff'], agua: ['gota', '#4fb0f2', '#cfefff'],
  presente: ['caixa', '#d6142a', '#f6c21a', {laco: 1}], caixa: ['caixa', '#c9985a', '#8a6a3a'], cubo: ['caixa', '#2f7fd6', '#1d1d1d', {cubo: 1}], dado: ['caixa', '#f6f6f4', '#1d1d1d', {dado: 1, cubo: 1}], livro: ['livro', '#2f5f9a', '#f6f2ea'], caderno: ['livro', '#e0452c', '#f6f2ea'],
  moeda: ['moeda', '#e8b830', '#c99a1a'], diamante: ['joia', '#9fe6ff', '#e0f8ff'], cristal: ['joia', '#c99aff', '#f0e0ff'], coroa: ['joia', '#e8b830', '#d6142a', {coroa: 1}], anel: ['joia', '#e8b830', '#9fe6ff', {anel: 1}], relogio: ['moeda', '#c9ced6', '#f6f6f4', {relogio: 1}],
  confete: ['moeda', '#f28ab8', '#4fb0f2', {confete: 1}], folha: ['flor', '#3f9a3a', '#2f7a2a', {folha: 1}], floco: ['estrela', '#e8f6ff', '#ffffff', {floco: 1}], neve: ['estrela', '#e8f6ff', '#ffffff', {floco: 1}], pedra: ['generico', '#8a8a86', '#6a6a66', {pedra: 1}],
  guarda_chuva: ['balao', '#2f7fd6', '#1d1d1d', {guarda: 1}], chapeu: ['tigela', '#1d1d22', '#d62828', {chapeu: 1}], oculos: ['joia', '#1d1d22', '#9fd6ff', {oculos: 1}], tenis: ['carro', '#f6f6f4', '#e0452c', {tenis: 1}], sapato: ['carro', '#5a3214', '#2a1a10', {tenis: 1}],
};
/** Comidas (porções em pratos/tigelas, e cor dos fios). */
const COMIDA: Record<string, Porcao[]> = {
  feijoada: [{cor: '#2b1712', forma: 'graos'}, {cor: '#f4f1e8', forma: 'graos'}, {cor: '#2f7a2a', forma: 'folha'}, {cor: '#f28a1a', forma: 'fatia'}, {cor: '#d9b77a', forma: 'monte'}, {cor: '#7a3a24', forma: 'pedaco'}],
  feijao: [{cor: '#3a1f14', forma: 'graos'}], arroz: [{cor: '#f4f1e8', forma: 'graos'}], macarrao: [{cor: '#efc76a', forma: 'fios'}, {cor: '#c9301f', forma: 'liquido'}], espaguete: [{cor: '#efc76a', forma: 'fios'}, {cor: '#c9301f', forma: 'liquido'}],
  lamen: [{cor: '#f0d88a', forma: 'fios'}, {cor: '#c98a3a', forma: 'liquido'}, {cor: '#f6f2ea', forma: 'fatia'}], miojo: [{cor: '#f0d88a', forma: 'fios'}, {cor: '#e0a85a', forma: 'liquido'}],
  carne: [{cor: '#6b2f1a', forma: 'pedaco'}], bife: [{cor: '#6b2f1a', forma: 'pedaco'}], churrasco: [{cor: '#6b2f1a', forma: 'pedaco'}, {cor: '#a3122a', forma: 'pedaco'}], frango: [{cor: '#d9903a', forma: 'pedaco'}], peixe: [{cor: '#f2d9b0', forma: 'pedaco'}],
  salada: [{cor: '#5aa83a', forma: 'folha'}, {cor: '#e0261f', forma: 'fatia'}, {cor: '#f6f2ea', forma: 'fatia'}], alface: [{cor: '#6abf4a', forma: 'folha'}], tomate: [{cor: '#e0261f', forma: 'fatia'}], batata: [{cor: '#f2c94c', forma: 'pedaco'}],
  batata_frita: [{cor: '#f2c24c', forma: 'pedaco'}], pure: [{cor: '#f6e6b0', forma: 'monte'}], farofa: [{cor: '#d9b77a', forma: 'monte'}], ovo: [{cor: '#f6f2ea', forma: 'fatia'}, {cor: '#f6b21a', forma: 'monte'}], sopa: [{cor: '#e0a03a', forma: 'liquido'}],
  strogonoff: [{cor: '#c98a5a', forma: 'monte'}, {cor: '#f4f1e8', forma: 'graos'}], lasanha: [{cor: '#e0a85a', forma: 'pedaco'}, {cor: '#c9301f', forma: 'liquido'}], acai: [{cor: '#3a1240', forma: 'liquido'}, {cor: '#f6c21a', forma: 'fatia'}], cereal: [{cor: '#e0a85a', forma: 'graos'}, {cor: '#f6f6f4', forma: 'liquido'}],
  sushi: [{cor: '#f6f6f4', forma: 'pedaco'}, {cor: '#f08a6a', forma: 'pedaco'}], brigadeiro: [{cor: '#4a2a18', forma: 'graos'}], morango: [{cor: '#e0261f', forma: 'graos'}], fruta: [{cor: '#e0261f', forma: 'graos'}, {cor: '#f6c21a', forma: 'fatia'}, {cor: '#6b2f8a', forma: 'graos'}],
  chocolate: [{cor: '#4a2a18', forma: 'liquido'}], mel: [{cor: '#e8a21a', forma: 'liquido'}], leite: [{cor: '#f6f6f2', forma: 'liquido'}], suco: [{cor: '#f28a1a', forma: 'liquido'}], cafe: [{cor: '#3a2214', forma: 'liquido'}], refrigerante: [{cor: '#3a1a10', forma: 'liquido'}],
  pipoca: [{cor: '#f8eed0', forma: 'graos'}], cuscuz: [{cor: '#f2d25a', forma: 'monte'}], tapioca: [{cor: '#f6f2ea', forma: 'fatia'}], polenta: [{cor: '#f2c24c', forma: 'pedaco'}], moqueca: [{cor: '#e0702a', forma: 'liquido'}, {cor: '#f2d9b0', forma: 'pedaco'}],
  queijo: [{cor: '#f6c84a', forma: 'pedaco'}], pao: [{cor: '#d9984a', forma: 'pedaco'}], bolo: [{cor: '#6b3a1a', forma: 'pedaco'}],
};
/** Cor dos fios moles (macarrão, corda, mel...). */
const COR_FIO: Record<string, string> = {macarrao: '#efc76a', espaguete: '#efc76a', talharim: '#efc76a', miojo: '#f0d88a', lamen: '#f0d88a', noodle: '#f0d88a', corda: '#c9a66b', barbante: '#e0c99a', mangueira: '#3a9a3a', minhoca: '#d98a8a', serpentina: '#f28ab8', fita: '#d6142a', cabelo: '#5a3214', mel: '#e8a21a', chocolate: '#4a2a18', calda: '#7a3a14', caramelo: '#c9781a', tinta: '#2f7fd6', slime: '#7ad63a', geleia: '#c9142a', molho: '#c9301f', agua: '#4fb0f2', leite: '#f6f6f2', suco: '#f28a1a', lava: '#ff5a10', corrente: '#9aa3ad', cabo: '#2a2a30', alga: '#3a8a3a', cipo: '#4a7a2a', tentaculo: '#d6577a', cobra: '#4f9a3a', queijo: '#f6c84a', gosma: '#9ad63a', la: '#d6457a', linha: '#f6f6f4'};

export const CORES_HEX: Record<string, string> = {
  vermelho: '#d62828', vermelha: '#d62828', azul: '#2f6fd6', verde: '#2fa04a', amarelo: '#f6c21a', amarela: '#f6c21a', preto: '#1d1d22', preta: '#1d1d22', branco: '#f4f4f2', branca: '#f4f4f2',
  rosa: '#f28ab8', roxo: '#7a3ad6', roxa: '#7a3ad6', lilas: '#b58ae0', laranja: '#f28a1a', marrom: '#6b4a2a', cinza: '#8a8f98', dourado: '#f0a81a', dourada: '#f0a81a', prateado: '#c9ced6', prateada: '#c9ced6',
  bege: '#e3cfa6', caramelo: '#c9852e', turquesa: '#1fb5b0', vinho: '#7a1a2a', colorido: '#e0452c', colorida: '#e0452c', malhado: '#b5773c', malhada: '#b5773c', rajado: '#e39a4c', rajada: '#e39a4c',
};
/** "de papel", "de chocolate", "de ouro"...: material e cor. */
const MATERIAL: Record<string, [string, Receita['material']]> = {
  papel: ['#f6f6f2', 'papel'], chocolate: ['#5a3420', 'brilho'], ouro: ['#e8b830', 'metal'], prata: ['#c9ced6', 'metal'], vidro: ['#cfefff', 'vidro'], cristal: ['#e0f4ff', 'vidro'], madeira: ['#9a6a3a', 'fosco'],
  metal: ['#a6adb8', 'metal'], ferro: ['#7a7f88', 'metal'], plastico: ['#2f7fd6', 'brilho'], borracha: ['#2a2a30', 'fosco'], gelo: ['#cfefff', 'vidro'], pelucia: ['#c98a5a', 'fosco'], queijo: ['#f6c84a', 'fosco'],
  doce: ['#f28ab8', 'brilho'], lava: ['#ff5a10', 'brilho'], fogo: ['#ff7a1a', 'brilho'], gelatina: ['#e0261f', 'vidro'], algodao: ['#f6f2f6', 'fosco'], pedra: ['#8a8a86', 'fosco'], neve: ['#f4f8fb', 'fosco'],
  morango: ['#e0261f', 'brilho'], baunilha: ['#f6ecc9', 'fosco'], caramelo: ['#c9781a', 'brilho'], mel: ['#e8a21a', 'brilho'], leite: ['#f6f6f2', 'fosco'], agua: ['#4fb0f2', 'vidro'], lego: ['#e0261f', 'brilho'],
};
const ARTIGOS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'com', 'e', 'no', 'na', 'em', 'meu', 'minha']);
const TAMANHO: Record<string, number> = {gigante: 1.25, enorme: 1.25, grande: 1.12, grandao: 1.15, pequeno: .85, pequena: .85, pequenininho: .8, mini: .8, miniatura: .8};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function corDoHash(s: string, base?: 'quente' | 'viva') {
  const h = hash(s), hue = base === 'quente' ? 15 + (h % 40) : h % 360, sat = base === 'quente' ? .55 : .55 + ((h >> 9) % 30) / 100, lum = base === 'quente' ? .42 : .5;
  const k = (n: number) => (n + hue / 30) % 12, a = sat * Math.min(lum, 1 - lum), f = (n: number) => lum - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return hex((Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255));
}
const clareia = (c: string, k: number) => { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = (v: number) => Math.round(v + (k > 0 ? (255 - v) * k : v * k)); return hex((f(r) << 16) | (f(g) << 8) | f(b)); };

/** Procura a palavra (e o par de palavras: "disco voador", "cachorro quente") no léxico. */
function procurar<T>(tabela: Record<string, T>, w: string[], i: number): {v: T; usadas: number} | null {
  if (w[i + 1]) { const par = tabela[singular(w[i]) + '_' + singular(w[i + 1])] ?? tabela[w[i] + '_' + w[i + 1]]; if (par) return {v: par, usadas: 2}; }
  const v = tabela[w[i]] ?? tabela[singular(w[i])] ?? tabela[semDiminutivo(w[i])];
  return v ? {v, usadas: 1} : null;
}
/** "cachorrinho" → "cachorro", "aviãozinho" → "avião", "bolinhas" → "bola". */
function semDiminutivo(w: string) {
  const s = singular(w);
  for (const [suf, troca] of [['zinho', ''], ['zinha', ''], ['inho', 'o'], ['inha', 'a']] as const) if (s.endsWith(suf) && s.length > suf.length + 2) { const r = s.slice(0, -suf.length) + troca; return /[oa]e$/.test(r) ? r.slice(0, -2) + 'ao' : r; }
  return s;
}
/** Categoria de uma palavra nova pelo verbo/movimento e pelo jeito da palavra. */
function categoriaNova(w: string, movimento: MovimentoCriado | null, comida: boolean): Arquetipo {
  if (comida) return 'prato';
  if (movimento === 'nadar') return 'peixe';
  if (movimento === 'pular' || movimento === 'quicar') return /bol|bal|pneu|roda/.test(w) ? 'bola' : 'quadrupede';
  if (movimento === 'voar') return /av[ei]|ss?aro|ito$/.test(w) ? 'ave' : 'disco';
  if (movimento === 'escorrer' || movimento === 'chover') return 'gota';
  if (/(ao|ada|ado|eta|ete|inho|inha)$/.test(w)) return 'generico';
  return 'generico';
}

/**
 * Receita do modelo 3D de um elemento descrito. Nunca recusa: palavra conhecida dá a forma certa,
 * palavra nova vira o arquétipo da categoria, sempre com as cores e o material que a pessoa disse.
 */
export function receitaDe(nome: string, movimento: MovimentoCriado | null = null): Receita {
  const w = semAcento(nome).replace(/[-–]/g, ' ').split(/\s+/).filter(Boolean);
  let achado: Entrada | null = null, idx = -1, cor: string | null = null, material: Receita['material'] | null = null, corMaterial: string | null = null, escala = 1, depoisDe = false;
  let comidaDe: Porcao[] | null = null, papel = false;
  for (let i = 0; i < w.length; i++) {
    const p = w[i];
    if (p === 'de' || p === 'do' || p === 'da' || p === 'dos' || p === 'das' || p === 'com') { depoisDe = true; continue; }
    if (ARTIGOS.has(p)) continue;
    if (CORES_HEX[p] && achado) { cor ??= CORES_HEX[p]; continue; }
    if (TAMANHO[p]) { escala = TAMANHO[p]; continue; }
    if (depoisDe && achado) {
      // complemento: "prato DE feijoada", "avião DE papel", "vulcão DE chocolate", "moedas DE ouro"
      const m = procurar(MATERIAL, w, i), c = procurar(COMIDA, w, i);
      if (achado[0] === 'prato' || achado[0] === 'tigela' || achado[0] === 'copo') { if (c) { comidaDe = c.v; i += c.usadas - 1; continue; } if (!m) { comidaDe = [{cor: corDoHash(p, 'quente'), forma: 'monte'}, {cor: clareia(corDoHash(p + 'x', 'quente'), .3), forma: 'graos'}]; continue; } }
      if (m) { corMaterial = m.v[0]; material = m.v[1]; if (p === 'papel') papel = true; i += m.usadas - 1; continue; }
      if (c && !comidaDe) { comidaDe = c.v; corMaterial ??= c.v[0].cor; continue; }
      continue;
    }
    if (!achado) {
      const r = procurar(L, w, i);
      if (r) { achado = r.v; idx = i; i += r.usadas - 1; continue; }
      if (CORES_HEX[p]) { cor ??= CORES_HEX[p]; continue; }
      if (idx < 0) idx = i; // primeira palavra de verdade (núcleo desconhecido)
    }
  }
  const nucleo = idx >= 0 ? semDiminutivo(w[idx]) : (w[0] ?? 'coisa');
  let arq: Arquetipo, c1: string, c2: string, c3: string, p: Record<string, number> = {}, conhecido = !!achado;
  if (achado) { [arq, c1] = achado; c2 = achado[2] ?? clareia(c1, -.35); p = {...(achado[3] ?? {})}; c3 = achado[4] ?? clareia(c1, .5); }
  else {
    // palavra nova: comida? ("uma porção de X", "X no prato") → prato; senão pela categoria
    const pareceComida = !!procurar(COMIDA, w, Math.max(0, idx));
    arq = pareceComida ? 'prato' : categoriaNova(nucleo, movimento, false);
    if (pareceComida) comidaDe = procurar(COMIDA, w, Math.max(0, idx))!.v;
    c1 = corDoHash(nucleo, arq === 'quadrupede' ? 'quente' : 'viva'); c2 = clareia(c1, -.4); c3 = clareia(c1, .5);
    if (arq === 'peixe' || arq === 'ave') { c2 = clareia(c1, .55); }
  }
  // "avião de papel" é outro objeto (dobradura), não um avião pintado de branco
  if (papel && arq === 'aviao') { arq = 'aviao_papel'; c1 = '#f6f6f2'; c2 = '#d9dde3'; corMaterial = null; material = 'papel'; }
  if (papel && arq === 'barco') { c1 = '#f6f6f2'; c2 = '#f6f6f2'; p.papel = 1; corMaterial = null; material = 'papel'; }
  if (arq === 'vulcao' && corMaterial) { c2 = clareia(corMaterial, -.25); p.lava = 1; p.doce = 1; }
  if (corMaterial && arq !== 'vulcao') { c1 = corMaterial; c2 = clareia(corMaterial, -.3); }
  if (corMaterial && arq === 'vulcao') { c1 = corMaterial; }
  if (cor) { if (arq === 'peixe' && cor === CORES_HEX.dourado) { c1 = '#f39a1a'; c2 = '#ffd27a'; } else { c1 = cor; if (arq === 'quadrupede' || arq === 'ave' || arq === 'inseto') c2 = clareia(cor, -.35); } }
  if (escala !== 1) p.escala = escala;
  const mat: Receita['material'] = material ?? (['carro', 'bicicleta', 'aviao', 'helicoptero', 'foguete', 'disco', 'tela', 'balao', 'bola', 'joia', 'moeda', 'morango', 'fruta', 'coracao', 'estrela'].includes(arq) ? 'brilho' : 'fosco');
  const r: Receita = {arquetipo: arq, cor: c1, cor2: c2, cor3: c3, material: mat, p, conhecido};
  if ((arq === 'prato' || arq === 'tigela' || arq === 'copo') && comidaDe) r.porcoes = comidaDe.slice(0, 6);
  if (arq === 'prato' && !r.porcoes && !conhecido) r.porcoes = [{cor: c1, forma: 'monte'}];
  if (arq === 'prato' && !conhecido) { r.cor = '#f6f6f4'; r.cor2 = '#d9d9d9'; }
  return validarReceita(r);
}

/** Cor dos fios (macarrão, corda...) pelo nome; palavra nova ganha cor própria. */
export function corDoFio(nome: string) {
  const w = semAcento(nome).split(/\s+/).filter(x => !ARTIGOS.has(x));
  for (const x of w) { const c = CORES_HEX[x]; if (c) return c; }
  for (const x of w) { const c = COR_FIO[x] ?? COR_FIO[singular(x)] ?? (COMIDA[singular(x)]?.[0].cor); if (c) return c; }
  return corDoHash(w[0] ?? 'fio');
}

/** Movimento natural de cada tipo de coisa quando a pessoa não disse como se mexe. */
export function movimentoNatural(nome: string): MovimentoCriado {
  const a = receitaDe(nome).arquetipo;
  if (['ave', 'inseto', 'aviao', 'aviao_papel', 'helicoptero', 'disco', 'balao', 'nuvem'].includes(a)) return 'voar';
  if (a === 'peixe' || a === 'polvo') return 'nadar';
  // coisas que não andam ficam no lugar, logo atrás da tela, e o que sai delas vem para fora (erupção, fumaça)
  if (['vulcao', 'casa', 'predio', 'arvore', 'flor'].includes(a)) return 'parado';
  return 'aproximar';
}

const COR = /^#[0-9a-f]{6}$/i, CHAVE = /^[a-z_]{1,14}$/, FORMAS: readonly FormaPorcao[] = ['graos', 'monte', 'fatia', 'folha', 'pedaco', 'fios', 'liquido'];
/** Confere receita vinda de fora (camada salva, PDF de outra pessoa). */
export function validarReceita(r: unknown): Receita {
  const x = r as Receita;
  if (!x || typeof x !== 'object' || !(ARQUETIPOS as readonly string[]).includes(x.arquetipo) || !COR.test(x.cor) || !COR.test(x.cor2) || !COR.test(x.cor3)) throw Error('Modelo 3D inválido.');
  if (!['fosco', 'brilho', 'metal', 'papel', 'vidro'].includes(x.material) || typeof x.conhecido !== 'boolean' || !x.p || typeof x.p !== 'object' || Array.isArray(x.p)) throw Error('Modelo 3D inválido.');
  const ks = Object.keys(x.p); if (ks.length > 16) throw Error('Modelo 3D inválido.');
  for (const k of ks) if (!CHAVE.test(k) || !Number.isFinite(x.p[k]) || Math.abs(x.p[k]) > 10) throw Error('Modelo 3D inválido.');
  if (x.porcoes !== undefined && (!Array.isArray(x.porcoes) || x.porcoes.length > 6 || x.porcoes.some(q => !q || !COR.test(q.cor) || !FORMAS.includes(q.forma)))) throw Error('Modelo 3D inválido.');
  return x;
}
