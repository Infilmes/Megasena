// Telão 3D ("3D a olho nu" de telão de loja): uma caixa em perspectiva forçada atrás da tela,
// moldura preta com borda turquesa e um bicho 3D animado que sai da caixa, passa por cima
// da moldura e chega perto de quem olha. Personagens originais, montados com formas do three
// (nenhum modelo de terceiros, nenhuma marca). O mesmo arquivo roda no aparelho (three/webgpu)
// e no computador (three com WebGL) para gerar as amostras em vídeo: mesmo tempo = mesmo quadro.
//
// Unidades: a tela do celular é o plano z = 0, com meia altura 1 e meia largura = aspecto.
// O olho fica em z = DISTANCIA_OLHO; a projeção é fora do eixo (off-axis), então a borda da
// tela é sempre a borda da imagem e mexer o olho (giroscópio) só muda a perspectiva da cena.
import type * as ThreeNS from 'three';

export type Three = typeof ThreeNS;
export type Personagem = 'gato' | 'dragao';
export type TipoSom = 'miau' | 'mrr' | 'rugido' | 'asa' | 'fogo';
export type EventoSom = {ms: number; tipo: TipoSom; duracaoMs: number};
export type Olho = {x: number; y: number};

export const PERSONAGENS: readonly Personagem[] = ['gato', 'dragao'];
export const NOME_PERSONAGEM: Record<Personagem, string> = {gato: 'Gato', dragao: 'Dragão'};
export const DURACAO_MS: Record<Personagem, number> = {gato: 10000, dragao: 10000};
export const DISTANCIA_OLHO = 2.8;
/** Quanto o olho pode sair do centro (giroscópio/dedo), em meias-alturas da tela. */
export const OLHO_MAX = 0.35;

// ---------- utilidades determinísticas ----------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** Interpolação suave entre chaves [ms, valor] (ordenadas). */
export function chaves(t: number, k: readonly (readonly [number, number])[]): number {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) { const [t0, v0] = k[i - 1], [t1, v1] = k[i]; return v0 + (v1 - v0) * suave((t - t0) / Math.max(1e-6, t1 - t0)); }
  }
  return k[k.length - 1][1];
}
/** Pseudoaleatório fixo por índice (o mesmo em qualquer aparelho). */
export function acaso(i: number, s = 0) { let x = Math.imul((i + 1) * 374761393 + s * 668265263, 1274126177); x ^= x >>> 13; x = Math.imul(x, 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
const tempoNoLaco = (p: Personagem, ms: number) => { const d = DURACAO_MS[p]; const t = ms % d; return t < 0 ? t + d : t; };

// ---------- janela (a "caixa" do telão) ----------
export type Janela = {aspecto: number; x: number; base: number; topo: number; fundo: number};
export function janelaPara(aspecto: number): Janela {
  if (!(aspecto > 0.2 && aspecto < 5)) throw Error('Proporção do telão inválida.');
  const retrato = aspecto < 1;
  return {aspecto, x: aspecto * (retrato ? 0.86 : 0.8), base: retrato ? -0.4 : -0.6, topo: retrato ? 0.56 : 0.66, fundo: -2.6};
}

// ---------- roteiros (pose em função do tempo) ----------
export type PoseGato = {x: number; z: number; rumo: number; sentado: number; passo: number; cabecaLado: number; cabecaAlto: number; boca: number; pata: number; piscar: number; rabo: number; orelha: number};
export function poseGato(ms: number): PoseGato {
  const t = tempoNoLaco('gato', ms);
  const z = chaves(t, [[0, -1.7], [1700, -1.7], [4300, 0.95], [7800, 0.95], [9300, -1.7], [10000, -1.7]]);
  const x = chaves(t, [[0, 0], [1700, 0], [3000, 0.06], [4300, 0], [7800, 0], [8600, -0.05], [9300, 0]]);
  const rumo = chaves(t, [[0, 0], [7400, 0], [7800, Math.PI], [9300, Math.PI], [9700, 2 * Math.PI], [10000, 2 * Math.PI]]);
  const sentado = chaves(t, [[0, 1], [1200, 1], [1700, 0], [4300, 0], [4800, 1], [7000, 1], [7400, 0], [9700, 0], [10000, 1]]);
  // passo acumulado: anda entre 1700–4300 e 7800–9300 (e um pouco ao girar)
  const anda = (a: number, b: number) => clamp((t - a) / (b - a)) * (b - a) / 1000;
  const passo = (anda(1700, 4300) + anda(7400, 9300) + anda(9300, 9700) * 0.6) * 2.2;
  const olhaVolta = t < 1300 ? Math.sin(t / 1300 * Math.PI * 2) * 0.55 : 0;
  const cabecaLado = olhaVolta + chaves(t, [[4800, 0], [5200, 0.18], [5800, -0.12], [6400, 0]]);
  const cabecaAlto = chaves(t, [[0, 0], [4300, 0], [4900, 0.18], [5900, 0.12], [7000, 0], [10000, 0]]);
  const boca = chaves(t, [[0, 0], [5000, 0], [5150, 1], [5450, 0.75], [5650, 0], [6050, 0], [6150, 0.45], [6400, 0]]);
  const pata = chaves(t, [[0, 0], [5900, 0], [6250, 1], [6450, 0.75], [6650, 1], [6850, 0.8], [7100, 0], [10000, 0]]);
  const piscar = [800, 3600, 5900, 8800].some(b => t > b && t < b + 160) ? 1 : 0;
  return {x, z, rumo, sentado, passo, cabecaLado, cabecaAlto, boca, pata, piscar, rabo: t / 1000, orelha: t > 5200 && t < 5450 ? 1 : 0};
}

export type PoseDragao = {x: number; y: number; z: number; rumo: number; inclina: number; tomba: number; asa: number; abertura: number; boca: number; pescoco: number; fogo: number; rabo: number};
/** Fase das asas acumulada (radianos); a frequência sobe quando ele voa para perto. */
function faseAsa(t: number) { return t / 1000 * 2 * Math.PI * 1.6 + Math.max(0, Math.min(t, 6800) - 3000) / 1000 * 2 * Math.PI * 0.5; }
export function poseDragao(ms: number): PoseDragao {
  const t = tempoNoLaco('dragao', ms);
  // oito dentro da caixa (0–3000 e 8400–10000), arremete para fora (3000–4600), paira e solta fogo, volta (6800–8400)
  const oito = (u: number) => ({x: Math.sin(u) * 0.24, y: 0.04 + Math.sin(2 * u) * 0.07, z: -1.55 + Math.sin(2 * u) * 0.25});
  const u0 = t / 3000 * Math.PI * 2, uFim = (t - 8400) / 1600 * Math.PI * 2 - Math.PI * 2;
  let x: number, y: number, z: number, rumo: number;
  const tangente = (u: number) => { const dx = Math.cos(u) * 0.24, dz = Math.cos(2 * u) * 0.5; return Math.atan2(dx, dz); };
  if (t < 3000) { const p = oito(u0); x = p.x; y = p.y; z = p.z; rumo = tangente(u0); }
  else if (t >= 8400) { const p = oito(uFim); x = p.x; y = p.y; z = p.z; rumo = tangente(uFim); }
  else {
    const ini = oito(Math.PI * 2), r0 = tangente(Math.PI * 2);
    x = chaves(t, [[3000, ini.x], [4600, 0], [6800, 0], [7600, 0.12], [8400, ini.x]]);
    y = chaves(t, [[3000, ini.y], [3800, 0.16], [4600, -0.2], [6800, -0.2], [7600, 0.12], [8400, ini.y]]);
    z = chaves(t, [[3000, ini.z], [4600, 0.85], [6800, 0.85], [8400, ini.z]]);
    rumo = chaves(t, [[3000, r0], [3500, 0], [6800, 0], [7300, Math.PI * 0.9], [7900, Math.PI * 1.1], [8400, r0 + Math.PI * 2]]);
  }
  const bob = Math.sin(faseAsa(t)) * 0.025;
  const inclina = chaves(t, [[0, 0], [3000, 0], [3600, 0.25], [4600, -0.05], [4900, -0.12], [5300, 0.05], [6800, 0], [7400, -0.2], [8400, 0]]);
  const tomba = t < 3000 || t >= 8400 ? -Math.cos(t < 3000 ? u0 : uFim) * 0.35 : chaves(t, [[3000, -0.35], [3600, 0], [6800, 0], [7300, 0.5], [8400, -0.35]]);
  const abertura = chaves(t, [[0, 1], [4600, 1], [4900, 0.85], [6400, 0.85], [6800, 1]]);
  const boca = chaves(t, [[0, 0], [4850, 0], [5050, 1], [5800, 0.85], [6400, 0.7], [6700, 0], [10000, 0]]);
  const pescoco = chaves(t, [[0, 0], [4800, 0], [5050, 1], [6400, 0.6], [6800, 0], [10000, 0]]);
  const fogo = t >= 5200 && t <= 6900 ? (t - 5200) : -1;
  return {x, y: y + bob, z, rumo, inclina, tomba, asa: faseAsa(t), abertura, boca, pescoco, fogo, rabo: t / 1000};
}

/** Sons sincronizados com o roteiro (ms dentro do laço). */
export function eventosDeSom(p: Personagem): EventoSom[] {
  if (p === 'gato') return [{ms: 5000, tipo: 'miau', duracaoMs: 800}, {ms: 6120, tipo: 'mrr', duracaoMs: 320}];
  const ev: EventoSom[] = [];
  // uma batida de asa a cada volta completa da fase (descida da asa)
  let ultimo = -1;
  for (let t = 0; t < DURACAO_MS.dragao; t += 5) { const k = Math.floor((faseAsa(t) + Math.PI / 2) / (Math.PI * 2)); if (k !== ultimo) { if (ultimo >= 0) ev.push({ms: t, tipo: 'asa', duracaoMs: 260}); ultimo = k; } }
  ev.push({ms: 4880, tipo: 'rugido', duracaoMs: 1250}, {ms: 5200, tipo: 'fogo', duracaoMs: 1700});
  return ev.map(e => ({...e, duracaoMs: Math.min(e.duracaoMs, DURACAO_MS.dragao - e.ms)})).filter(e => e.duracaoMs > 40).sort((a, b) => a.ms - b.ms);
}

// ---------- montagem ----------
type Mat = ThreeNS.MeshStandardMaterial;
export type Telao = {
  scene: ThreeNS.Scene;
  camera: ThreeNS.PerspectiveCamera;
  janela: Janela;
  /** Põe a cena no instante `ms` com o olho deslocado (giroscópio/dedo). */
  atualizar: (ms: number, olho?: Olho) => void;
  /** Solta geometrias e materiais (a proporção é fixa: para outra, crie outro telão). */
  liberar: () => void;
  personagem: Personagem;
  /** Pontos de controle para testes: nariz/focinho e centro do personagem, em coordenadas do mundo. */
  sondas: () => {frente: ThreeNS.Vector3; centro: ThreeNS.Vector3};
};

/** semPersonagem: só a caixa, a moldura, as luzes e a câmera (o "Criar meu Telão 3D" põe os elementos da pessoa). */
export function criarTelao(T: Three, personagem: Personagem, aspecto = 9 / 16, opcoes: {sombras?: boolean; detalhe?: number; semPersonagem?: boolean} = {}): Telao {
  if (!PERSONAGENS.includes(personagem)) throw Error('Personagem do telão inválido.');
  const sombras = opcoes.sombras !== false, seg = Math.max(8, Math.round(opcoes.detalhe ?? 20));
  const janela = janelaPara(aspecto);
  const scene = new T.Scene();
  scene.background = new T.Color('#030507');
  const geometrias: ThreeNS.BufferGeometry[] = [], materiais: ThreeNS.Material[] = [];
  const g = <G extends ThreeNS.BufferGeometry>(x: G) => { geometrias.push(x); return x; };
  const m = (cor: string, o: {rugoso?: number; metal?: number; brilho?: string; forca?: number; lados?: boolean} = {}) => { const x = new T.MeshStandardMaterial({color: cor, roughness: o.rugoso ?? 0.6, metalness: o.metal ?? 0, emissive: o.brilho ?? '#000000', emissiveIntensity: o.forca ?? 1, side: o.lados ? T.DoubleSide : T.FrontSide}); materiais.push(x); return x; };
  const malha = (geo: ThreeNS.BufferGeometry, mat: ThreeNS.Material, sombra = true) => { const x = new T.Mesh(geo, mat); x.castShadow = sombra && sombras; x.receiveShadow = false; return x; };
  const esfera = g(new T.SphereGeometry(1, seg, Math.round(seg * 0.75)));
  const capsula = g(new T.CapsuleGeometry(0.5, 1, 4, Math.max(8, Math.round(seg * 0.6))));
  /** Cápsula em pé (eixo y) com raio e comprimento total dados. */
  const cap = (mat: ThreeNS.Material, raio: number, comp: number, raioZ = raio) => { const x = malha(capsula, mat); x.scale.set(2 * raio, comp / 2, 2 * raioZ); return x; };
  const cone = g(new T.ConeGeometry(1, 1, Math.max(6, Math.round(seg * 0.5))));
  const elipse = (mat: ThreeNS.Material, sx: number, sy: number, sz: number, px = 0, py = 0, pz = 0) => { const x = malha(esfera, mat); x.scale.set(sx, sy, sz); x.position.set(px, py, pz); return x; };

  // ----- câmera fora do eixo -----
  const camera = new T.PerspectiveCamera(30, aspecto, 0.05, 40);
  const olhoAtual = {x: 0, y: 0};
  camera.updateProjectionMatrix = function (this: ThreeNS.PerspectiveCamera) {
    const n = this.near, D = DISTANCIA_OLHO, ex = olhoAtual.x, ey = olhoAtual.y;
    this.projectionMatrix.makePerspective((-aspecto - ex) * n / D, (aspecto - ex) * n / D, (1 - ey) * n / D, (-1 - ey) * n / D, n, this.far, this.coordinateSystem, (this as unknown as {reversedDepth?: boolean}).reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };
  const posicionarOlho = (o: Olho) => {
    olhoAtual.x = clamp(o.x, -OLHO_MAX, OLHO_MAX); olhoAtual.y = clamp(o.y, -OLHO_MAX, OLHO_MAX);
    camera.position.set(olhoAtual.x, olhoAtual.y, DISTANCIA_OLHO); camera.rotation.set(0, 0, 0); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  };
  posicionarOlho({x: 0, y: 0});

  // ----- luzes -----
  scene.add(new T.HemisphereLight('#dff6ff', '#2a2622', 1.1));
  const sol = new T.DirectionalLight('#fff4e2', 2.6);
  sol.position.set(-1.2, 3.2, 2.2); sol.target.position.set(0, janela.base, -0.6);
  sol.castShadow = sombras;
  if (sombras) { sol.shadow.mapSize.set(1024, 1024); const c = sol.shadow.camera; c.left = -2; c.right = 2; c.top = 2.4; c.bottom = -2.4; c.near = 0.5; c.far = 8; sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.01; }
  scene.add(sol, sol.target);
  const contra = new T.DirectionalLight('#7fe9ff', 0.9); contra.position.set(1.5, 1.2, -3); scene.add(contra);
  const fundoLuz = new T.PointLight('#33d6ba', 2.2, 5, 1.6); fundoLuz.position.set(0, janela.topo - 0.1, janela.fundo + 0.4); scene.add(fundoLuz);

  // ----- caixa em perspectiva forçada (atrás da tela) -----
  const {x: W, base: B, topo: Tp, fundo: F} = janela;
  const caixa = new T.Group(); scene.add(caixa);
  const xadrez = (larg: number, prof: number, nx: number, nz: number, c1: string, c2: string, desbota?: (z: number) => number) => {
    const geo = g(new T.PlaneGeometry(larg, prof, nx, nz).toNonIndexed());
    const pos = geo.getAttribute('position'), cores = new Float32Array(pos.count * 3), a = new T.Color(c1), b = new T.Color(c2), tmp = new T.Color(), fundo = new T.Color('#030507');
    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const ix = Math.floor((cx / larg + 0.5) * nx), iy = Math.floor((cy / prof + 0.5) * nz);
      for (let k = 0; k < 3; k++) { tmp.copy((ix + iy) % 2 ? a : b); if (desbota) tmp.lerp(fundo, clamp(desbota(pos.getY(i + k)))); cores.set([tmp.r, tmp.g, tmp.b], (i + k) * 3); }
    }
    geo.setAttribute('color', new T.BufferAttribute(cores, 3));
    return geo;
  };
  const matXadrez = new T.MeshStandardMaterial({vertexColors: true, roughness: 0.85}); materiais.push(matXadrez);
  const chao = new T.Mesh(xadrez(2 * W, -F, 8, 10, '#e9f3f6', '#b9d2da'), matXadrez);
  chao.rotation.x = -Math.PI / 2; chao.position.set(0, B, F / 2); chao.receiveShadow = sombras; caixa.add(chao);
  // o chão continua para fora da tela como um palco que escurece até o preto da moldura
  const palcoProf = 1.15;
  const palco = new T.Mesh(xadrez(2 * W, palcoProf, 8, 5, '#e9f3f6', '#b9d2da', y => (palcoProf / 2 - y) / palcoProf * 1.15), matXadrez);
  palco.rotation.x = -Math.PI / 2; palco.position.set(0, B, palcoProf / 2); palco.receiveShadow = sombras; caixa.add(palco);
  const matParede = new T.MeshStandardMaterial({vertexColors: true, roughness: 0.9, side: T.DoubleSide}); materiais.push(matParede);
  const parede = (larg: number, alt: number, nx: number, ny: number) => new T.Mesh(xadrez(larg, alt, nx, ny, '#2b4f63', '#24465a'), matParede);
  const esq = parede(-F, Tp - B, 10, 1); esq.rotation.y = Math.PI / 2; esq.position.set(-W, (Tp + B) / 2, F / 2); esq.receiveShadow = sombras;
  const dir = parede(-F, Tp - B, 10, 1); dir.rotation.y = -Math.PI / 2; dir.position.set(W, (Tp + B) / 2, F / 2); dir.receiveShadow = sombras;
  const teto = parede(2 * W, -F, 1, 10); teto.rotation.x = Math.PI / 2; teto.position.set(0, Tp, F / 2);
  const tras = parede(2 * W, Tp - B, 6, 1); tras.position.set(0, (Tp + B) / 2, F); tras.receiveShadow = sombras;
  caixa.add(esq, dir, teto, tras);
  // faixas de luz nas quinas da caixa (reforçam a profundidade)
  const neon = m('#33d6ba', {brilho: '#33d6ba', forca: 1.6, rugoso: 0.3});
  const barra = (comp: number, px: number, py: number, pz: number, eixo: 'x' | 'y' | 'z', esp = 0.012) => { const b = malha(g(new T.BoxGeometry(eixo === 'x' ? comp : esp, eixo === 'y' ? comp : esp, eixo === 'z' ? comp : esp)), neon, false); b.position.set(px, py, pz); return b; };
  for (const sx of [-1, 1]) for (const yy of [B, Tp]) caixa.add(barra(-F, sx * (W - 0.006), yy + (yy === B ? 0.006 : -0.006), F / 2, 'z', 0.01));
  caixa.add(barra(2 * W, 0, B + 0.006, F + 0.01, 'x', 0.01), barra(2 * W, 0, Tp - 0.006, F + 0.01, 'x', 0.01), barra(Tp - B, -W + 0.006, (Tp + B) / 2, F + 0.01, 'y', 0.01), barra(Tp - B, W - 0.006, (Tp + B) / 2, F + 0.01, 'y', 0.01));
  // moldura preta no plano da tela, com o buraco da janela: esconde o que está atrás fora da janela;
  // o que estiver na frente (z > 0) passa por cima dela — é isso que faz o bicho "sair" da tela.
  const forma = new T.Shape(); const R = Math.max(aspecto, 1) * 4;
  forma.moveTo(-R, -R); forma.lineTo(R, -R); forma.lineTo(R, R); forma.lineTo(-R, R); forma.lineTo(-R, -R);
  const furo = new T.Path(); furo.moveTo(-W, B); furo.lineTo(-W, Tp); furo.lineTo(W, Tp); furo.lineTo(W, B); furo.lineTo(-W, B); forma.holes.push(furo);
  const matMoldura = new T.MeshBasicMaterial({color: '#030507'}); materiais.push(matMoldura);
  const moldura = new T.Mesh(g(new T.ShapeGeometry(forma)), matMoldura); scene.add(moldura);
  const borda = m('#7ff5e1', {brilho: '#33d6ba', forca: 2.2, rugoso: 0.2});
  const lado = (comp: number, px: number, py: number, vertical: boolean) => { const b = malha(g(new T.BoxGeometry(vertical ? 0.016 : comp + 0.016, vertical ? comp : 0.016, 0.016)), borda, false); b.position.set(px, py, 0.009); return b; };
  scene.add(lado(Tp - B, -W, (Tp + B) / 2, true), lado(Tp - B, W, (Tp + B) / 2, true), lado(2 * W, 0, Tp, false), lado(2 * W, 0, B, false));
  // como o palco fica na frente da moldura, ele também mostra a sombra do bicho quando ele sai

  // ----- personagem -----
  const raiz = new T.Group(); raiz.name = 'personagem'; scene.add(raiz);
  const frente = new T.Object3D(), centro = new T.Object3D();
  let animar: (ms: number) => void;
  if (opcoes.semPersonagem) animar = () => {}; else if (personagem === 'gato') animar = montarGato(); else animar = montarDragao();

  function montarGato() {
    const pelo = m('#f2994a', {rugoso: 0.75}), creme = m('#fde9cf', {rugoso: 0.8}), listra = m('#c8641c', {rugoso: 0.75});
    const rosa = m('#f59bb0', {rugoso: 0.5}), escuro = m('#2a1a1a', {rugoso: 0.4}), olhoCor = m('#7cc94a', {rugoso: 0.15, brilho: '#2f5d12', forca: 0.4}), pupila = m('#0b0b0b', {rugoso: 0.1}), brilhoOlho = m('#ffffff', {brilho: '#ffffff', forca: 1}), bigode = m('#fff8ee', {rugoso: 0.4});
    const quadril = new T.Group(); raiz.add(quadril);
    const tronco = new T.Group(); quadril.add(tronco);
    tronco.add(elipse(pelo, 0.115, 0.11, 0.2, 0, 0.0, 0.13), elipse(creme, 0.09, 0.085, 0.16, 0, -0.03, 0.15), elipse(pelo, 0.12, 0.115, 0.11, 0, 0.005, 0.02));
    for (const k of [0, 1, 2]) tronco.add(elipse(listra, 0.118, 0.03, 0.028, 0, 0.03, 0.06 + k * 0.07));
    // pescoço e cabeça
    const cabeca = new T.Group(); cabeca.position.set(0, 0.1, 0.27); tronco.add(cabeca);
    cabeca.add(elipse(pelo, 0.06, 0.07, 0.06, 0, -0.04, -0.03));
    const cranio = new T.Group(); cranio.position.set(0, 0.04, 0.02); cabeca.add(cranio);
    cranio.add(elipse(pelo, 0.105, 0.092, 0.095));
    cranio.add(elipse(listra, 0.07, 0.022, 0.06, 0, 0.075, -0.01));
    cranio.add(elipse(creme, 0.04, 0.033, 0.035, -0.03, -0.035, 0.07), elipse(creme, 0.04, 0.033, 0.035, 0.03, -0.035, 0.07));
    cranio.add(elipse(rosa, 0.014, 0.011, 0.01, 0, -0.016, 0.098));
    const mandibula = new T.Group(); mandibula.position.set(0, -0.05, 0.05); cranio.add(mandibula);
    mandibula.add(elipse(creme, 0.035, 0.018, 0.03, 0, -0.008, 0.015));
    const bocaDentro = elipse(escuro, 0.028, 0.02, 0.012, 0, -0.04, 0.072); cranio.add(bocaDentro);
    const lingua = elipse(rosa, 0.017, 0.008, 0.012, 0, -0.012, 0.03); mandibula.add(lingua);
    const olhos: ThreeNS.Group[] = [];
    for (const sx of [-1, 1]) {
      const o = new T.Group(); o.position.set(sx * 0.042, 0.012, 0.075); cranio.add(o); olhos.push(o);
      o.add(elipse(olhoCor, 0.026, 0.028, 0.016), elipse(pupila, 0.008, 0.022, 0.008, 0, 0, 0.011), elipse(brilhoOlho, 0.006, 0.006, 0.004, sx * -0.006, 0.01, 0.016));
      const orelha = new T.Group(); orelha.position.set(sx * 0.06, 0.07, -0.01); orelha.rotation.z = sx * -0.35; cranio.add(orelha);
      const fora = malha(cone, pelo); fora.scale.set(0.038, 0.075, 0.022); fora.position.y = 0.03; orelha.add(fora);
      const dentro = malha(cone, rosa); dentro.scale.set(0.024, 0.05, 0.01); dentro.position.set(0, 0.025, 0.012); orelha.add(dentro);
      (orelha as ThreeNS.Group & {lado?: number}).lado = sx;
      for (const k of [-1, 0, 1]) { const b = malha(g(new T.CylinderGeometry(0.0016, 0.0009, 0.11, 4)), bigode, false); b.rotation.z = Math.PI / 2 + sx * (0.08 * k) ; b.rotation.y = sx * 0.25; b.position.set(sx * 0.075, -0.03 + k * 0.009, 0.075); cranio.add(b); }
    }
    const orelhas = cranio.children.filter(c => (c as ThreeNS.Group & {lado?: number}).lado !== undefined) as (ThreeNS.Group & {lado: number})[];
    // patas (cápsulas com pivô no ombro/quadril)
    const pata = (pai: ThreeNS.Object3D, px: number, py: number, pz: number, comp: number, grossa: number) => {
      const pivo = new T.Group(); pivo.position.set(px, py, pz); pai.add(pivo);
      const perna = new T.Group(); pivo.add(perna);
      const c = cap(pelo, grossa, comp); c.position.y = -comp / 2; perna.add(c);
      const pe = elipse(creme, grossa * 1.25, grossa * 0.8, grossa * 1.45, 0, -comp, grossa * 0.4); perna.add(pe);
      return {pivo, perna, comp};
    };
    const frenteE = pata(tronco, -0.06, -0.03, 0.22, 0.13, 0.028), frenteD = pata(tronco, 0.06, -0.03, 0.22, 0.13, 0.028);
    const coxa = (sx: number) => { const c = elipse(pelo, 0.05, 0.075, 0.08, sx * 0.075, 0.0, 0.03); quadril.add(c); return c; };
    coxa(-1); coxa(1);
    const trasE = pata(quadril, -0.075, -0.03, 0.03, 0.14, 0.028), trasD = pata(quadril, 0.075, -0.03, 0.03, 0.14, 0.028);
    // rabo: corrente de gomos
    const rabo: ThreeNS.Group[] = []; let pai: ThreeNS.Object3D = quadril;
    for (let i = 0; i < 11; i++) {
      const gomo = new T.Group(); gomo.position.set(0, i === 0 ? 0.05 : 0, i === 0 ? -0.05 : -0.042); pai.add(gomo);
      const r = 0.026 - i * 0.0012; const c = cap(i > 8 ? listra : (i % 3 === 1 ? listra : pelo), r, 0.06); c.rotation.x = Math.PI / 2; c.position.z = -0.021; gomo.add(c);
      rabo.push(gomo); pai = gomo;
    }
    cranio.add(frente); frente.position.set(0, -0.016, 0.1); tronco.add(centro); centro.position.set(0, 0, 0.12);

    return (ms: number) => {
      const p = poseGato(ms), s = p.sentado, ang = 0.9 * s;
      raiz.position.set(p.x, B, p.z); raiz.rotation.set(0, p.rumo, 0);
      const fase = p.passo * Math.PI * 2, mov = (1 - s) * (p.passo > 0 ? 1 : 0);
      const balanco = Math.abs(Math.sin(fase)) * 0.012 * mov;
      quadril.position.set(0, 0.165 - s * 0.085 + balanco, -0.12 + 0.06 * p.pata); tronco.rotation.x = -ang;
      // patas da frente: compensam a inclinação do tronco para ficarem em pé no chão
      const ombroY = (pivo: ThreeNS.Object3D) => { const p0 = pivo.position; return quadril.position.y + p0.y * Math.cos(ang) + p0.z * Math.sin(ang); };
      const passada = (k: number) => Math.sin(fase + k) * 0.5 * mov;
      for (const [perna, k, lado] of [[frenteE, 0, -1], [frenteD, Math.PI, 1]] as const) {
        const altura = ombroY(perna.pivo) - 0.01; perna.perna.scale.set(1, altura / (perna.comp + 0.02), 1); perna.perna.rotation.set(ang + passada(k), 0, 0);
        if (lado === 1 && p.pata > 0) { perna.perna.rotation.set(ang - 1.95 * p.pata, 0, Math.sin(ms / 110) * 0.45 * p.pata); perna.perna.scale.set(1 + 0.25 * p.pata, (altura / (perna.comp + 0.02)) * (1 + 0.9 * p.pata), 1 + 0.25 * p.pata); }
      }
      for (const [perna, k] of [[trasE, Math.PI], [trasD, 0]] as const) { perna.perna.scale.set(1, (quadril.position.y + perna.pivo.position.y - 0.005) / (perna.comp + 0.02) * (1 - s * 0.2), 1); perna.perna.rotation.set(passada(k) - s * 1.15, 0, 0); }
      cabeca.rotation.set(ang * 0.85 - p.cabecaAlto, p.cabecaLado, p.cabecaLado * 0.15 + (p.pata > 0 ? 0.12 * p.pata : 0));
      mandibula.rotation.x = p.boca * 0.55; bocaDentro.scale.set(0.028, 0.004 + p.boca * 0.024, 0.012);
      for (const o of olhos) o.scale.y = p.piscar ? 0.12 : 1;
      for (const o of orelhas) o.rotation.z = o.lado * (-0.35 - p.orelha * 0.25) + Math.sin(ms / 1700 + o.lado) * 0.04;
      const sobe = 1.05 - s * 0.9, onda = 0.32 + 0.25 * s;
      rabo.forEach((gomo, i) => { gomo.rotation.set(i === 0 ? -sobe : 0.11 - (i > 6 ? 0.12 * s : 0), Math.sin(p.rabo * 3.2 - i * 0.55) * onda * (0.2 + i / 11), i === 0 ? 0 : s * 0.06); });
    };
  }

  function montarDragao() {
    const escama = m('#2f9e6a', {rugoso: 0.45, metal: 0.15}), barriga = m('#f2d27a', {rugoso: 0.6}), chifre = m('#f3ead2', {rugoso: 0.35}), espinho = m('#1d6f86', {rugoso: 0.4});
    const membrana = m('#2a7fa0', {rugoso: 0.5, lados: true, brilho: '#0d3341', forca: 0.6}), olhoMat = m('#ffd23a', {brilho: '#ffb000', forca: 1.8, rugoso: 0.2}), pupila = m('#120900'), boca = m('#5a1020', {rugoso: 0.5}), dente = m('#ffffff', {rugoso: 0.3});
    const corpo = new T.Group(); raiz.add(corpo);
    corpo.add(elipse(escama, 0.12, 0.11, 0.26), elipse(barriga, 0.095, 0.08, 0.22, 0, -0.04, 0.01));
    for (let i = 0; i < 5; i++) { const e = malha(cone, espinho); e.scale.set(0.022, 0.05, 0.03); e.position.set(0, 0.11 - Math.abs(i - 2) * 0.004, 0.16 - i * 0.08); e.rotation.x = -0.35; corpo.add(e); }
    // pescoço em gomos até a cabeça
    const pescoco: ThreeNS.Group[] = []; let pai: ThreeNS.Object3D = corpo;
    for (let i = 0; i < 4; i++) { const gomo = new T.Group(); gomo.position.set(0, i === 0 ? 0.05 : 0.0, i === 0 ? 0.22 : 0.07); pai.add(gomo); const c = cap(escama, 0.06 - i * 0.006, 0.12, 0.055 - i * 0.005); c.rotation.x = Math.PI / 2; c.position.z = 0.035; gomo.add(c); const e = malha(cone, espinho); e.scale.set(0.015, 0.035, 0.02); e.position.set(0, 0.055 - i * 0.004, 0.03); e.rotation.x = -0.4; gomo.add(e); pescoco.push(gomo); pai = gomo; }
    const cabeca = new T.Group(); cabeca.position.set(0, 0.0, 0.08); pai.add(cabeca);
    cabeca.add(elipse(escama, 0.075, 0.065, 0.085), elipse(escama, 0.05, 0.035, 0.08, 0, -0.012, 0.09));
    for (const sx of [-1, 1]) {
      const o = new T.Group(); o.position.set(sx * 0.048, 0.022, 0.05); cabeca.add(o);
      o.add(elipse(olhoMat, 0.02, 0.018, 0.016), elipse(pupila, 0.005, 0.016, 0.006, 0, 0, 0.012));
      const c = malha(cone, chifre); c.scale.set(0.016, 0.1, 0.016); c.position.set(sx * 0.04, 0.07, -0.05); c.rotation.set(-1.0, 0, sx * -0.3); cabeca.add(c);
      cabeca.add(elipse(pupila, 0.006, 0.005, 0.004, sx * 0.018, 0.002, 0.168));
    }
    const mandibula = new T.Group(); mandibula.position.set(0, -0.035, 0.03); cabeca.add(mandibula);
    mandibula.add(elipse(barriga, 0.042, 0.02, 0.085, 0, -0.008, 0.06), elipse(boca, 0.034, 0.012, 0.07, 0, 0.006, 0.06));
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const d = malha(cone, dente, false); d.scale.set(0.006, 0.016, 0.006); d.position.set(sx * 0.026, 0.016, 0.1 - k * 0.03); mandibula.add(d); }
    // asas: braço + dedos + membrana em leque, com pivô no ombro e no punho
    const asas: {ombro: ThreeNS.Group; punho: ThreeNS.Group; lado: number}[] = [];
    for (const sx of [-1, 1]) {
      const ombro = new T.Group(); ombro.position.set(sx * 0.09, 0.07, 0.07); corpo.add(ombro);
      const braco = cap(escama, 0.016, 0.26); braco.rotation.z = Math.PI / 2; braco.position.x = sx * 0.12; ombro.add(braco);
      const punho = new T.Group(); punho.position.x = sx * 0.24; ombro.add(punho);
      const pontas: [number, number][] = [[0.34, 0.05], [0.3, -0.12], [0.2, -0.24], [0.08, -0.3]];
      for (const [px, pz] of pontas) { const d = cap(escama, 0.008, Math.hypot(px, pz)); d.position.set(sx * px / 2, 0, pz / 2); d.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(sx * px, 0, pz).normalize()); punho.add(d); }
      // membrana interna (corpo→punho) e externa (punho→dedos)
      const dentro = g(new T.BufferGeometry());
      dentro.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.04, sx * 0.24, 0, 0, 0, 0, -0.2, sx * 0.24, 0, 0, sx * 0.24 + sx * 0.08, 0, -0.3, 0, 0, -0.2], 3)); dentro.computeVertexNormals();
      const md = malha(dentro, membrana); ombro.add(md);
      const v: number[] = []; const lista = [[0, 0], ...pontas];
      for (let i = 1; i < lista.length - 1; i++) { const [ax, az] = lista[i], [bx, bz] = lista[i + 1]; v.push(0, 0, 0, sx * ax, 0, az, sx * (ax + bx) / 2 * 0.82, 0, (az + bz) / 2 * 0.82, 0, 0, 0, sx * (ax + bx) / 2 * 0.82, 0, (az + bz) / 2 * 0.82, sx * bx, 0, bz); }
      const fora = g(new T.BufferGeometry()); fora.setAttribute('position', new T.Float32BufferAttribute(v, 3)); fora.computeVertexNormals(); punho.add(malha(fora, membrana));
      asas.push({ombro, punho, lado: sx});
    }
    // patas recolhidas
    for (const sx of [-1, 1]) for (const pz of [0.12, -0.12]) { const p = cap(escama, 0.022, 0.09); p.position.set(sx * 0.07, -0.1, pz); p.rotation.x = 0.9; corpo.add(p); const garra = elipse(chifre, 0.018, 0.01, 0.022, sx * 0.07, -0.135, pz + 0.04); corpo.add(garra); }
    // rabo com ponta em lança
    const rabo: ThreeNS.Group[] = []; pai = corpo;
    for (let i = 0; i < 12; i++) { const gomo = new T.Group(); gomo.position.set(0, i === 0 ? 0.01 : 0, i === 0 ? -0.24 : -0.05); pai.add(gomo); const r = 0.05 - i * 0.0036; const c = cap(escama, r, 0.075, r * 0.9); c.rotation.x = Math.PI / 2; c.position.z = -0.025; gomo.add(c); if (i % 2 === 0) { const e = malha(cone, espinho); e.scale.set(0.01, 0.03, 0.015); e.position.set(0, r * 0.9, -0.02); e.rotation.x = -0.5; gomo.add(e); } rabo.push(gomo); pai = gomo; }
    const lanca = malha(cone, espinho); lanca.scale.set(0.045, 0.08, 0.012); lanca.rotation.x = -Math.PI / 2; lanca.position.z = -0.07; pai.add(lanca);
    // fogo: partículas com posição calculada pelo tempo
    const N = 70, matsFogo: ThreeNS.MeshBasicMaterial[] = [], fogo: ThreeNS.Mesh[] = [];
    const bolha = g(new T.IcosahedronGeometry(1, 3));
    for (let i = 0; i < N; i++) { const mt = new T.MeshBasicMaterial({color: '#ffcc33', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending}); materiais.push(mt); matsFogo.push(mt); const f = new T.Mesh(bolha, mt); f.visible = false; f.frustumCulled = false; scene.add(f); fogo.push(f); }
    const bocaMundo = new T.Object3D(); bocaMundo.position.set(0, -0.02, 0.17); cabeca.add(bocaMundo);
    cabeca.add(frente); frente.position.set(0, -0.012, 0.17); corpo.add(centro);
    const quente = new T.Color('#ffd65a'), meio = new T.Color('#ff5a00'), frio = new T.Color('#9e1000'), tmp = new T.Vector3(), dirBoca = new T.Vector3(), q = new T.Quaternion();
    const luzFogo = new T.PointLight('#ff8a1c', 0, 3, 1.5); scene.add(luzFogo);

    return (ms: number) => {
      const p = poseDragao(ms);
      raiz.position.set(p.x, p.y, p.z); raiz.rotation.set(p.inclina, p.rumo, p.tomba, 'YXZ'); raiz.scale.setScalar(0.85);
      const bate = Math.sin(p.asa);
      for (const a of asas) {
        a.ombro.rotation.set(0.55, a.lado * 0.1, a.lado * (0.25 + 0.75 * bate) * p.abertura);
        a.punho.rotation.set(0, a.lado * -0.15 * (1 - p.abertura), a.lado * (0.45 * Math.sin(p.asa - 0.7)) - a.lado * (1 - p.abertura) * 0.8);
      }
      pescoco.forEach((gomo, i) => gomo.rotation.set(-0.12 + p.pescoco * 0.08 + (i === 3 ? 0.3 : 0) + Math.sin(p.rabo * 2 + i) * 0.03, Math.sin(p.rabo * 1.3 - i * 0.4) * 0.08 * (1 - p.pescoco), 0));
      cabeca.rotation.x = 0.25 - p.boca * 0.2;
      (mandibula as ThreeNS.Group).rotation.x = p.boca * 0.6;
      rabo.forEach((gomo, i) => gomo.rotation.set(0.04 + Math.sin(p.asa - i * 0.5) * 0.06, Math.sin(p.rabo * 2.4 - i * 0.45) * (0.12 + i * 0.012), 0));
      // fogo
      raiz.updateMatrixWorld(true);
      bocaMundo.getWorldPosition(tmp); bocaMundo.getWorldQuaternion(q); dirBoca.set(0, 0, 1).applyQuaternion(q).normalize();
      // o fogo vem na direção de quem olha (o olho fica em z = DISTANCIA_OLHO)
      dirBoca.lerp(new T.Vector3(-tmp.x, -tmp.y, DISTANCIA_OLHO - tmp.z).normalize(), 0.5).normalize();
      let luz = 0;
      for (let i = 0; i < N; i++) {
        const f = fogo[i], mt = matsFogo[i];
        const nasce = i * 18, vida = 600 + acaso(i, 3) * 300, idade = p.fogo - nasce;
        if (p.fogo < 0 || idade < 0 || idade > vida || nasce > 1250) { f.visible = false; continue; }
        const u = idade / vida, dist = u * (0.75 + acaso(i, 1) * 0.3);
        const lx = (acaso(i, 2) - 0.5) * 0.5 * u, ly = (acaso(i, 4) - 0.5) * 0.35 * u + u * u * 0.12;
        f.position.copy(tmp).addScaledVector(dirBoca, dist); f.position.x += lx; f.position.y += ly;
        const raio = 0.01 + u * (0.045 + acaso(i, 5) * 0.035); f.scale.setScalar(raio);
        mt.color.copy(quente).lerp(meio, clamp(u * 3)).lerp(frio, clamp((u - 0.4) * 2.2));
        mt.opacity = clamp(Math.min(u * 8, (1 - u) * 2)) * 0.32; f.visible = mt.opacity > 0.01 && f.position.z < DISTANCIA_OLHO - 0.9;
        luz += mt.opacity;
      }
      luzFogo.position.copy(tmp).addScaledVector(dirBoca, 0.4); luzFogo.intensity = Math.min(6, luz * 0.35);
    };
  }

  const atualizar = (ms: number, olho: Olho = {x: 0, y: 0}) => {
    if (!Number.isFinite(ms)) throw Error('Tempo do telão inválido.');
    posicionarOlho(olho); animar(tempoNoLaco(personagem, ms)); scene.updateMatrixWorld(true);
  };
  atualizar(0);
  return {
    scene, camera, janela, atualizar, personagem,
    sondas: () => ({frente: frente.getWorldPosition(new T.Vector3()), centro: centro.getWorldPosition(new T.Vector3())}),
    liberar: () => { for (const x of geometrias) x.dispose(); for (const x of materiais) x.dispose(); scene.clear(); },
  };
}

/**
 * Converte a inclinação do celular (DeviceMotion.rotation, radianos) no deslocamento do olho em relação
 * à tela: girar o celular é o mesmo que o olho ir para o lado oposto. Limitado a OLHO_MAX.
 */
export function olhoDoGiroscopio(beta: number, gamma: number, repouso: {beta: number; gamma: number}): Olho {
  if (![beta, gamma, repouso.beta, repouso.gamma].every(Number.isFinite)) return {x: 0, y: 0};
  return {x: clamp(-Math.sin(gamma - repouso.gamma) * 1.6, -OLHO_MAX, OLHO_MAX), y: clamp(Math.sin(beta - repouso.beta) * 1.6, -OLHO_MAX, OLHO_MAX)};
}

/** Projeta um ponto do mundo para a tela (−1..1), com o olho no centro: usado nos testes e para o giroscópio. */
export function naTela(p: {x: number; y: number; z: number}, aspecto: number) {
  const D = DISTANCIA_OLHO, f = D / (D - p.z);
  return {x: p.x * f / aspecto, y: p.y * f};
}
