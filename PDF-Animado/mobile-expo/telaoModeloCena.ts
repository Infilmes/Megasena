// "Criar meu Telão 3D" — monta o modelo 3D procedural de uma receita (telaoModelo.ts) com primitivas do three
// (esferas, cápsulas, cilindros, cones, toros, tornos/lathe, extrusões, tubos) e partes articuladas que se
// mexem: patas em marcha, cauda abanando, asas batendo, nadadeiras e cauda de peixe ondulando, rodas girando,
// hélices, chama do foguete, erupção do vulcão. Frente = +z, para cima = +y. O modelo sai normalizado
// (lado maior = 2, centro na origem), como a peça em relevo, para a cena tratar os dois do mesmo jeito.
// Determinístico (mesmo tempo = mesmo quadro). Roda no aparelho (three/webgpu) e no computador.
import type * as ThreeNS from 'three';
import {acaso, type Three} from './telaoCena.ts';
import {validarReceita, type Receita, type Porcao} from './telaoModelo.ts';
import type {MovimentoCriado} from './telaoInterpretar.ts';

export type Modelo = {
  raiz: ThreeNS.Group;
  /** Tamanho depois de normalizar (lado maior = 2). */
  largura: number; altura: number; profundidade: number;
  /** Ponto de onde saem fios e gotas (tela do celular, boca do vulcão, borda do prato). */
  saida?: ThreeNS.Object3D; larguraSaida: number; alturaSaida: number;
  /** Inclinação para mostrar o topo (pratos, pizzas) a quem olha. */
  inclinacao: number;
  /** Voa/nada inclinando na direção do movimento. */
  aereo: boolean;
  animar: (ms: number, mov: MovimentoCriado, velocidade: number) => void;
  geometrias: ThreeNS.BufferGeometry[]; materiais: ThreeNS.Material[];
};

const TAU = Math.PI * 2;
const clareiaCor = (c: string, k: number) => { const n = parseInt(c.slice(1), 16), f = (v: number) => Math.round(v + (k > 0 ? (255 - v) * k : v * k)); return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); };
export function construirModelo(T: Three, receitaEntrada: Receita, semente = 1, sombras = true): Modelo {
  const r = validarReceita(receitaEntrada), P = r.p;
  const geometrias: ThreeNS.BufferGeometry[] = [], materiais: ThreeNS.Material[] = [];
  const cacheMat = new Map<string, ThreeNS.MeshStandardMaterial>();
  const g = <G extends ThreeNS.BufferGeometry>(x: G) => { geometrias.push(x); return x; };
  type OpMat = {rugoso?: number; metal?: number; brilho?: number; opaco?: number; lados?: boolean; plano?: boolean};
  const mat = (cor: string, o: OpMat = {}) => {
    const base = r.material === 'metal' ? {rugoso: .28, metal: .75} : r.material === 'brilho' ? {rugoso: .3, metal: .05} : r.material === 'vidro' ? {rugoso: .08, metal: 0, opaco: .55} : r.material === 'papel' ? {rugoso: .95, metal: 0, plano: true, lados: true} : {rugoso: .62, metal: 0};
    const k = {...base, ...o}, chave = cor + JSON.stringify(k);
    let m = cacheMat.get(chave);
    if (!m) {
      m = new T.MeshStandardMaterial({color: cor, roughness: k.rugoso, metalness: k.metal ?? 0, emissive: k.brilho ? cor : '#000000', emissiveIntensity: k.brilho ?? 0, transparent: (k.opaco ?? 1) < 1, opacity: k.opaco ?? 1, side: k.lados ? T.DoubleSide : T.FrontSide, flatShading: !!k.plano});
      cacheMat.set(chave, m); materiais.push(m);
    }
    return m;
  };
  const fosco = (cor: string, o: OpMat = {}) => mat(cor, {rugoso: .7, metal: 0, opaco: 1, plano: false, lados: false, ...o});
  const PRETO = fosco('#141416', {rugoso: .25}), BRANCO = fosco('#ffffff', {rugoso: .3}), CINZA = fosco('#3a3d44', {rugoso: .5, metal: .3});
  const M1 = mat(r.cor), M2 = mat(r.cor2), M3 = mat(r.cor3);
  const SEG = 20;
  const esferaG = g(new T.SphereGeometry(1, SEG, 14)), capG = g(new T.CapsuleGeometry(.5, 1, 4, 12)), cilG = g(new T.CylinderGeometry(1, 1, 1, 18)), coneG = g(new T.ConeGeometry(1, 1, 16)), caixaG = g(new T.BoxGeometry(1, 1, 1));
  const malha = (geo: ThreeNS.BufferGeometry, m: ThreeNS.Material, pai: ThreeNS.Object3D) => { const x = new T.Mesh(geo, m); x.castShadow = sombras; pai.add(x); return x; };
  const grupo = (pai: ThreeNS.Object3D, x = 0, y = 0, z = 0) => { const q = new T.Group(); q.position.set(x, y, z); pai.add(q); return q; };
  const esf = (pai: ThreeNS.Object3D, m: ThreeNS.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) => { const q = malha(esferaG, m, pai); q.scale.set(sx, sy, sz); q.position.set(x, y, z); return q; };
  /** Cápsula ao longo de y (raio, comprimento total). */
  const cap = (pai: ThreeNS.Object3D, m: ThreeNS.Material, raio: number, comp: number, x = 0, y = 0, z = 0, raioZ = raio) => { const q = malha(capG, m, pai); q.scale.set(2 * raio, Math.max(.01, comp / 2), 2 * raioZ); q.position.set(x, y, z); return q; };
  const cil = (pai: ThreeNS.Object3D, m: ThreeNS.Material, raio: number, alt: number, x = 0, y = 0, z = 0) => { const q = malha(cilG, m, pai); q.scale.set(raio, alt, raio); q.position.set(x, y, z); return q; };
  const cone = (pai: ThreeNS.Object3D, m: ThreeNS.Material, raio: number, alt: number, x = 0, y = 0, z = 0) => { const q = malha(coneG, m, pai); q.scale.set(raio, alt, raio); q.position.set(x, y, z); return q; };
  const caixa = (pai: ThreeNS.Object3D, m: ThreeNS.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0) => { const q = malha(caixaG, m, pai); q.scale.set(w, h, d); q.position.set(x, y, z); return q; };
  /** Tubo reto de a até b. */
  const tubo = (pai: ThreeNS.Object3D, m: ThreeNS.Material, a: [number, number, number], b: [number, number, number], raio: number) => {
    const va = new T.Vector3(...a), vb = new T.Vector3(...b), d = vb.clone().sub(va), q = malha(cilG, m, pai);
    q.scale.set(raio, d.length(), raio); q.position.copy(va).add(vb).multiplyScalar(.5); q.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return q;
  };
  const torno = (pai: ThreeNS.Object3D, m: ThreeNS.Material, perfil: [number, number][], seg = 28) => malha(g(new T.LatheGeometry(perfil.map(([x, y]) => new T.Vector2(Math.max(0, x), y)), seg)), m, pai);
  const extrudar = (pai: ThreeNS.Object3D, m: ThreeNS.Material, forma: ThreeNS.Shape, prof: number, chanfro = 0) => { const geo = g(new T.ExtrudeGeometry(forma, {depth: prof, bevelEnabled: chanfro > 0, bevelThickness: chanfro, bevelSize: chanfro, bevelSegments: 3, curveSegments: 18})); geo.translate(0, 0, -prof / 2); return malha(geo, m, pai); };
  const toro = (pai: ThreeNS.Object3D, m: ThreeNS.Material, R: number, rt: number, arco = TAU) => malha(g(new T.TorusGeometry(R, rt, 10, 32, arco)), m, pai);
  const olho = (pai: ThreeNS.Object3D, raio: number, x: number, y: number, z: number) => { esf(pai, BRANCO, raio, raio, raio * .7, x, y, z); esf(pai, PRETO, raio * .62, raio * .62, raio * .5, x + Math.sign(x) * raio * .05, y, z + raio * .45); esf(pai, BRANCO, raio * .2, raio * .2, raio * .2, x + raio * .12, y + raio * .2, z + raio * .72); };
  const rnd = (i: number, k = 0) => acaso(i, semente * 31 + k);

  const raiz = new T.Group(), corpo = new T.Group(); raiz.add(corpo);
  const anim: ((t: number, mov: MovimentoCriado, v: number) => void)[] = [];
  let saida: ThreeNS.Object3D | undefined, saidaW = .4, saidaH = .2, inclinacao = 0, aereo = false;
  const marcarSaida = (pai: ThreeNS.Object3D, x: number, y: number, z: number, w: number, h: number) => { saida = new T.Object3D(); saida.position.set(x, y, z); pai.add(saida); saidaW = w; saidaH = h; };
  const depois: (() => void)[] = []; // efeitos que não contam no tamanho (erupção, fumaça)
  const anda = (mov: MovimentoCriado) => mov !== 'parado' && mov !== 'girar';

  const montar: Record<Receita['arquetipo'], () => void> = {
    quadrupede() {
      const comp = .95 * (P.corpo ?? 1), gordo = P.gordo ?? 1, rc = .2 * gordo * (P.fino ? .75 : 1), perna = .42 * (P.pernas ?? 1), yC = perna + rc * .75;
      const tronco = cap(corpo, M1, rc, comp + 2 * rc, 0, yC, 0); tronco.rotation.x = Math.PI / 2;
      if (P.casco) { const c = esf(corpo, M2, rc * 1.9, rc * 1.25, comp * .75, 0, yC + rc * .35, 0); c.scale.y = rc * 1.3; }
      if (P.la) for (let i = 0; i < 14; i++) esf(corpo, M1, rc * .55, rc * .55, rc * .55, (rnd(i, 1) - .5) * rc * 1.6, yC + (rnd(i, 2) - .2) * rc * 1.1, (rnd(i, 3) - .5) * comp * 1.1);
      if (P.manchas || P.listras || P.panda) for (let i = 0; i < (P.listras ? 9 : 8); i++) {
        if (P.listras) { const a = esf(corpo, M2, rc * 1.03, rc * .12, rc * .09, 0, yC + rc * .25, -comp / 2 + (i + .5) / 9 * comp); a.scale.y = rc * .95; continue; }
        const lado = i % 2 ? 1 : -1, ang = (rnd(i, 4) - .3) * 1.2;
        esf(corpo, M2, rc * .1, rc * (.22 + rnd(i, 5) * .2), rc * (.25 + rnd(i, 6) * .25), lado * Math.cos(ang) * rc * .98, yC + Math.sin(ang) * rc * .9, (rnd(i, 7) - .5) * comp * .9);
      }
      // patas: pivô no quadril, marcha em diagonal
      const patas: ThreeNS.Group[] = [];
      for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
        const piv = grupo(corpo, sx * rc * .62, yC - rc * .2, sz * comp * .42), raio = .065 * Math.max(.8, gordo) * (P.fino ? .7 : 1);
        cap(piv, P.panda ? M2 : M1, raio, perna + rc * .2, 0, -(perna + rc * .2) / 2 + raio * .6, 0);
        esf(piv, P.casco ? M1 : M2, raio * 1.25, raio * .8, raio * 1.5, 0, -perna - rc * .2 + raio * .9, raio * .5);
        patas.push(piv);
      }
      // pescoço e cabeça
      const pesc = P.pescoco ?? .6, cab = .19 * (P.cabeca ?? 1) * (gordo > 1.3 ? 1.1 : 1), focinho = P.focinho ?? 1;
      const pivC = grupo(corpo, 0, yC + rc * .35, comp / 2 + rc * .5);
      const topoP = new T.Vector3(0, pesc * .45, pesc * .12);
      if (pesc > .7) tubo(pivC, M1, [0, -rc * .3, -rc * .3], [topoP.x, topoP.y, topoP.z], rc * .55);
      const cabeca = grupo(pivC, 0, topoP.y + (P.orelha === 5 ? -rc * .4 : 0), topoP.z + cab * .25);
      esf(cabeca, M1, cab, cab * .95, cab * 1.02);
      if (P.juba) { const j = esf(cabeca, M2, cab * 1.75, cab * 1.7, cab * .9, 0, 0, -cab * .35); j.scale.z = cab * (P.juba > 1 ? 1.1 : .5); if (P.juba === 1) { j.scale.set(cab * .35, cab * .9, cab * 1.6); j.position.set(0, cab * .55, -cab * 1.1); } }
      if (focinho > .05 && !P.tromba) {
        const f = cap(cabeca, P.disco ? M2 : (P.panda ? M1 : M3), cab * (P.sapo ? .9 : .52), cab * (.6 + focinho * .8), 0, -cab * .22, cab * (.55 + focinho * .35)); f.rotation.x = Math.PI / 2;
        if (!P.disco) esf(cabeca, PRETO, cab * .16, cab * .12, cab * .12, 0, -cab * .08, cab * (.85 + focinho * .73));
        else { esf(cabeca, fosco(r.cor2), cab * .42, cab * .34, cab * .1, 0, -cab * .22, cab * (.9 + focinho * .55)); }
        if (P.bigode) for (const sx of [-1, 1]) for (const k of [-.06, .04]) tubo(cabeca, BRANCO, [sx * cab * .25, -cab * .2 + k, cab * 1.05], [sx * cab * 1.05, -cab * .1 + k * 2, cab * .95], .006);
      }
      if (P.tromba) { let a = new T.Vector3(0, -cab * .1, cab * .85); for (let i = 0; i < 5; i++) { const b = a.clone().add(new T.Vector3(0, -cab * .38, cab * (.32 - i * .08))); tubo(cabeca, M1, [a.x, a.y, a.z], [b.x, b.y, b.z], cab * (.3 - i * .035)); esf(cabeca, M1, cab * (.3 - i * .035), cab * (.3 - i * .035), cab * (.3 - i * .035), b.x, b.y, b.z); a = b; } }
      if (P.panda) for (const sx of [-1, 1]) esf(cabeca, M2, cab * .3, cab * .36, cab * .2, sx * cab * .4, cab * .12, cab * .78);
      for (const sx of [-1, 1]) olho(cabeca, cab * (P.sapo ? .32 : .2), sx * cab * (P.sapo ? .5 : .42), cab * (P.sapo ? .75 : .25), cab * (P.sapo ? .55 : .82));
      // orelhas
      const tipoO = P.orelha ?? 0, orelhas: ThreeNS.Object3D[] = [];
      for (const sx of [-1, 1]) {
        const pv = grupo(cabeca, sx * cab * .6, cab * .62, -cab * .05); orelhas.push(pv);
        if (tipoO === 0) { const o = esf(pv, M2, cab * .2, cab * .52, cab * .1, sx * cab * .22, -cab * .45, 0); o.rotation.z = sx * .35; }
        else if (tipoO === 1) { const o = cone(pv, M1, cab * .28, cab * .55, 0, cab * .22, 0); o.rotation.z = -sx * .2; cone(pv, M3, cab * .15, cab * .35, 0, cab * .17, cab * .06).rotation.z = -sx * .2; }
        else if (tipoO === 2) { esf(pv, P.panda ? M2 : M1, cab * .28, cab * .28, cab * .12, 0, cab * .05, 0); }
        else if (tipoO === 3) { const o = esf(pv, M1, cab * .2, cab * .8, cab * .1, sx * cab * .05, cab * .75, 0); o.rotation.z = -sx * .12; esf(pv, M2, cab * .1, cab * .6, cab * .05, sx * cab * .05, cab * .75, cab * .06).rotation.z = -sx * .12; }
        else if (tipoO === 4) { const o = esf(pv, M1, cab * .12, cab * .9, cab * .8, sx * cab * .45, -cab * .3, -cab * .2); o.rotation.y = sx * .5; }
      }
      if (P.chifre === 1) for (const sx of [-1, 1]) { const c = cone(cabeca, fosco('#efe6d2'), cab * .1, cab * .55, sx * cab * .45, cab * 1.02, 0); c.rotation.z = -sx * .5; }
      if (P.chifre === 2) { const c = cone(cabeca, mat(r.cor3, {metal: .6, rugoso: .25}), cab * .12, cab * 1.1, 0, cab * 1.15, cab * .45); c.rotation.x = .45; }
      if (P.chifre === 3) for (const sx of [-1, 1]) { cil(cabeca, M2, cab * .06, cab * .5, sx * cab * .3, cab * 1.05, 0); esf(cabeca, M2, cab * .1, cab * .1, cab * .1, sx * cab * .3, cab * 1.3, 0); }
      // cauda
      const tipoC = P.cauda ?? 2, pivR = grupo(corpo, 0, yC + rc * .3, -comp / 2 - rc * .7);
      if (tipoC === 1) esf(pivR, M1, rc * .35, rc * .35, rc * .35);
      if (tipoC === 2) { const c = cap(pivR, M1, .04 * (P.fino ? .7 : 1.2), .5, 0, .19, -.08); c.rotation.x = -.45; }
      if (tipoC === 3) { const c = esf(pivR, P.cauda === 3 && r.arquetipo === 'quadrupede' && P.orelha === 3 ? BRANCO : M2, .1, .26, .1, 0, .14, -.12); c.rotation.x = -.7; c.scale.set(.13, .3, .13); }
      if (tipoC === 4) { let a = new T.Vector3(0, 0, 0); for (let i = 0; i < 5; i++) { const b = a.clone().add(new T.Vector3(0, -.02 - i * .01, -.2)); tubo(pivR, M1, [a.x, a.y, a.z], [b.x, b.y, b.z], rc * (.6 - i * .11)); esf(pivR, M1, rc * (.6 - i * .11), rc * (.6 - i * .11), rc * (.6 - i * .11), b.x, b.y, b.z); a = b; } }
      // asas (dragão)
      const asas: ThreeNS.Group[] = [];
      if (P.asas) for (const sx of [-1, 1]) { const pv = grupo(corpo, sx * rc * .5, yC + rc * .8, comp * .15); const forma = new T.Shape(); forma.moveTo(0, 0); forma.lineTo(.9, .35); forma.lineTo(.8, -.05); forma.lineTo(.55, -.25); forma.lineTo(.3, -.3); forma.lineTo(0, -.15); const a = extrudar(pv, mat(r.cor2, {lados: true}), forma, .02); a.rotation.set(-Math.PI / 2, 0, 0); a.scale.x = sx; asas.push(pv); }
      anim.push((t, mov, v) => {
        const andando = anda(mov), w = t / 1000 * (mov === 'pular' ? 9 : 7.5) * (P.pernas ? 1 / Math.sqrt(P.pernas) : 1), amp = andando ? .55 : .06;
        patas.forEach((pv, i) => { pv.rotation.x = Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI)) * amp * (mov === 'pular' ? (i < 2 ? -1 : 1) * .9 : 1); });
        pivR.rotation.y = Math.sin(t / 1000 * (andando ? 14 : 6)) * .5; pivR.rotation.x = -.15 + Math.sin(t / 700) * .08;
        cabeca.rotation.y = Math.sin(t / 1300) * .22; cabeca.rotation.x = Math.sin(t / 900) * .07 - (mov === 'pular' ? .15 : 0);
        orelhas.forEach((o, i) => { o.rotation.z = Math.sin(t / 1000 * 9 + i) * (tipoO === 0 ? .25 : .06) * (andando ? 1 : .4); });
        asas.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (.35 + Math.sin(t / 1000 * 8) * .55); });
        corpo.position.y = andando ? Math.abs(Math.sin(w)) * .025 : Math.sin(t / 900) * .006; void v;
      });
    },
    peixe() {
      aereo = true;
      const L = 1.1 * (P.comprido ?? 1), R = .27 * (P.gordo ?? 1), n = 18, perfil: [number, number][] = [];
      for (let i = 0; i <= n; i++) { const u = i / n; perfil.push([R * Math.pow(Math.sin(Math.PI * Math.pow(u, .85)), .75) * (1 - .25 * u), -L / 2 + u * L]); }
      const pivF = grupo(corpo), meio = grupo(pivF); // meio do corpo; a cauda vai num pivô atrás
      const tronco = torno(meio, M1, perfil); tronco.rotation.x = Math.PI / 2; tronco.scale.x = P.golfinho || P.baleia ? 1 : .62;
      // barriga clara
      const barriga = torno(meio, M2, perfil.map(([x, y]) => [x * .97, y])); barriga.rotation.x = Math.PI / 2; barriga.scale.set(tronco.scale.x * .99, 1, 1); barriga.position.y = -R * .1; barriga.scale.y = 1;
      const finM = mat(r.cor2, {lados: true, opaco: P.tubarao || P.golfinho || P.baleia ? 1 : .88});
      const cauda = grupo(meio, 0, 0, -L / 2 + .02);
      const fc = new T.Shape(); fc.moveTo(0, 0); fc.quadraticCurveTo(-.08, .25, -.05, .4 * (P.baleia ? .5 : 1)); fc.quadraticCurveTo(-.18, .1, -.36, .32 * (P.baleia ? .6 : 1)); fc.lineTo(-.3, 0); fc.lineTo(-.36, -.32 * (P.baleia ? .6 : 1)); fc.quadraticCurveTo(-.18, -.1, -.05, -.4 * (P.baleia ? .5 : 1)); fc.quadraticCurveTo(-.08, -.25, 0, 0);
      const fe = extrudar(cauda, finM, fc, .025, .01); fe.rotation.y = -Math.PI / 2; fe.scale.set(.7, .7, 1); if (P.golfinho || P.baleia) fe.rotation.z = Math.PI / 2;
      const dorsal = new T.Shape(); dorsal.moveTo(.2, 0); dorsal.quadraticCurveTo(0, .08, -.05, P.tubarao || P.golfinho ? .3 : .22); dorsal.quadraticCurveTo(-.1, .08, -.25, 0); dorsal.lineTo(.2, 0);
      const d = extrudar(meio, finM, dorsal, .02); d.rotation.y = -Math.PI / 2; d.position.set(0, R * (P.golfinho ? .9 : .85), -.02);
      const peitorais: ThreeNS.Group[] = [];
      for (const sx of [-1, 1]) { const pv = grupo(meio, sx * R * .55, -R * .3, L * .12); const pe = esf(pv, finM, .14, .02, .08, sx * .09, 0, -.03); pe.rotation.z = sx * .4; peitorais.push(pv); }
      for (const sx of [-1, 1]) olho(meio, R * (P.tubarao ? .14 : .2), sx * R * .5, R * .22, L * .33);
      if (!P.tubarao && !P.golfinho && !P.baleia) { const boca = esf(meio, fosco(clareiaCor(r.cor, -.45)), R * .1, R * .05, R * .04, 0, -R * .12, L / 2 - .015); void boca; }

      if (P.tubarao) for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) tubo(meio, fosco(r.cor2), [sx * R * .6, R * .1, L * .15 - i * .05], [sx * R * .6, -R * .25, L * .13 - i * .05], .006);
      anim.push((t, mov) => {
        const w = t / 1000 * (mov === 'parado' ? 5 : 9);
        cauda.rotation.y = Math.sin(w) * .55; pivF.rotation.y = Math.sin(w - 1) * .12; meio.position.x = Math.sin(w - .6) * .02;
        if (P.golfinho || P.baleia) { cauda.rotation.y = 0; cauda.rotation.x = Math.sin(w) * .45; pivF.rotation.y = 0; pivF.rotation.x = Math.sin(w - 1) * .08; }
        peitorais.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * (.3 + Math.sin(w * .8) * .35); });
      });
    },
    polvo() {
      aereo = true;
      esf(corpo, M1, .42, .5, .42, 0, .35, 0);
      for (const sx of [-1, 1]) olho(corpo, .1, sx * .17, .28, .35);
      const tent: ThreeNS.Group[] = [];
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, pv = grupo(corpo, Math.sin(a) * .25, .05, Math.cos(a) * .25); pv.rotation.y = a; let k = new T.Vector3(); for (let j = 0; j < 5; j++) { const b = k.clone().add(new T.Vector3(0, -.13, .05)); tubo(pv, j % 2 ? M1 : M1, [k.x, k.y, k.z], [b.x, b.y, b.z], .07 - j * .011); esf(pv, j > 2 ? M2 : M1, .07 - j * .011, .07 - j * .011, .07 - j * .011, b.x, b.y, b.z); k = b; } tent.push(pv); }
      anim.push(t => tent.forEach((pv, i) => { pv.rotation.x = .35 + Math.sin(t / 300 + i) * .35; }));
    },
    ave() {
      aereo = true;
      const s = P.grande ?? 1, gordo = P.gordo ?? 1;
      if (P.pinguim) { esf(corpo, M1, .3, .45, .28, 0, .45, 0); esf(corpo, M2, .24, .38, .2, 0, .42, .1); esf(corpo, M1, .2, .2, .2, 0, .95, .02); cone(corpo, fosco('#f2a51a'), .06, .14, 0, .92, .26).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) olho(corpo, .045, sx * .09, 1, .17); for (const sx of [-1, 1]) esf(corpo, fosco('#f2a51a'), .09, .03, .13, sx * .12, .02, .08); const as: ThreeNS.Group[] = []; for (const sx of [-1, 1]) { const pv = grupo(corpo, sx * .28, .65, 0); esf(pv, M1, .05, .3, .12, 0, -.25, 0); as.push(pv); } anim.push(t => as.forEach((p, i) => { p.rotation.z = (i ? 1 : -1) * (.2 + Math.abs(Math.sin(t / 150)) * .4); })); return; }
      esf(corpo, M1, .26 * gordo * s, .25 * gordo * s, .42 * s, 0, 0, 0);
      esf(corpo, M2, .2 * gordo * s, .18 * gordo * s, .3 * s, 0, -.08 * s, .08 * s);
      const cab = grupo(corpo, 0, .2 * s, .36 * s);
      esf(cab, M1, .17 * s, .17 * s, .17 * s);
      const bico = cone(cab, fosco(P.coruja ? '#4a3a2a' : '#f2a51a'), .055 * s, .17 * s, 0, -.02 * s, .2 * s); bico.rotation.x = Math.PI / 2;
      for (const sx of [-1, 1]) olho(cab, (P.coruja ? .07 : .045) * s, sx * .09 * s, .04 * s, .12 * s);
      const asas: ThreeNS.Group[] = [];
      for (const sx of [-1, 1]) { const pv = grupo(corpo, sx * .2 * s, .08 * s, .05 * s); const a = esf(pv, M1, .42 * s, .035 * s, .2 * s, sx * .4 * s, 0, -.04 * s); a.rotation.y = sx * -.15; esf(pv, M2, .3 * s, .03 * s, .12 * s, sx * .55 * s, -.01, -.12 * s); asas.push(pv); }
      const rabo = esf(corpo, M2, .14 * s, .03 * s, .28 * s, 0, .05 * s, -.5 * s); rabo.rotation.x = -.25;
      for (const sx of [-1, 1]) tubo(corpo, fosco('#f2a51a'), [sx * .08, -.2 * s, 0], [sx * .08, -.36 * s, .02], .015);
      anim.push((t, mov) => { const w = t / 1000 * (P.pequeno ? 30 : mov === 'parado' ? 3 : 11); asas.forEach((p, i) => { p.rotation.z = (i ? -1 : 1) * Math.sin(w) * .85; }); cab.rotation.y = Math.sin(t / 700) * .25; rabo.rotation.x = -.25 + Math.sin(w * .5) * .1; });
    },
    inseto() {
      aereo = true;
      const tipo = P.tipo ?? 0, asas: ThreeNS.Group[] = [];
      if (tipo === 2) { // joaninha
        const casco = esf(corpo, M1, .4, .26, .48, 0, .2, 0); void casco; esf(corpo, M2, .18, .16, .16, 0, .16, .42); for (const sx of [-1, 1]) olho(corpo, .05, sx * .08, .2, .54);
        caixa(corpo, M2, .02, .2, .9, 0, .42, -.02);
        for (let i = 0; i < 6; i++) esf(corpo, M2, .08, .03, .08, (i % 2 ? 1 : -1) * (.14 + rnd(i) * .1), .4 + rnd(i, 1) * .03, -.25 + (i >> 1) * .22).rotation.z = (i % 2 ? -1 : 1) * .5;
        for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, z = -.2 + (i >> 1) * .2; tubo(corpo, M2, [sx * .3, .1, z], [sx * .5, -.05, z + .05], .02); }
        anim.push(t => { corpo.rotation.z = Math.sin(t / 200) * .03; }); return;
      }
      const corpoM = tipo === 1 ? M1 : M2;
      const tronco = cap(corpo, corpoM, tipo === 1 ? .16 : .06, tipo === 1 ? .55 : .7, 0, 0, 0); tronco.rotation.x = Math.PI / 2;
      if (tipo === 1) for (let i = 0; i < 3; i++) { const f = toro(corpo, M2, .155, .035); f.position.z = -.12 + i * .1; }
      esf(corpo, M2, .1, .1, .1, 0, .02, .33);
      for (const sx of [-1, 1]) { olho(corpo, .04, sx * .05, .05, .4); tubo(corpo, M2, [sx * .03, .1, .38], [sx * .14, .3, .52], .008); esf(corpo, M2, .025, .025, .025, sx * .14, .3, .52); }
      const asaM = tipo === 1 ? fosco('#e8f6ff', {opaco: .55, lados: true}) : mat(r.cor, {lados: true});
      for (const sx of [-1, 1]) {
        const pv = grupo(corpo, sx * .04, .06, .05); asas.push(pv);
        if (tipo === 1) { esf(pv, asaM, .32, .015, .14, sx * .3, .05, -.05); continue; }
        const sup = esf(pv, asaM, .5, .012, .36, sx * .48, 0, .12); sup.rotation.y = sx * .25;
        esf(pv, mat(r.cor2, {lados: true}), .3, .013, .2, sx * .5, .004, .2).rotation.y = sx * .25;
        esf(pv, mat(r.cor, {lados: true}), .32, .012, .26, sx * .32, -.002, -.22).rotation.y = -sx * .3;
        esf(pv, fosco('#151515', {lados: true}), .08, .014, .08, sx * .7, .006, .26);
      }
      anim.push(t => { const w = t / 1000 * (tipo === 1 ? 45 : 9); asas.forEach((p, i) => { p.rotation.z = (i ? -1 : 1) * (Math.sin(w) * (tipo === 1 ? .5 : .95) + (tipo === 1 ? .2 : 0)); }); });
    },
    serpente() {
      const n = 14, gomos: ThreeNS.Mesh[] = [];
      for (let i = 0; i < n; i++) { const raio = (P.lagarta ? .13 : .11) * (1 - i / n * .55); gomos.push(esf(corpo, i % 3 === 1 && !P.lagarta ? M2 : M1, raio, raio, raio * 1.2, 0, raio, -i * .12)); }
      for (const sx of [-1, 1]) olho(gomos[0], .3, sx * .45, .35, .6);
      if (!P.lagarta) { const lingua = tubo(gomos[0], fosco('#d6142a'), [0, -.2, .9], [0, -.25, 1.6], .05); void lingua; }
      anim.push((t, mov) => { const w = t / 1000 * (anda(mov) ? 7 : 3); gomos.forEach((m, i) => { m.position.x = Math.sin(w - i * .55) * .14 * (i / n + .2); if (P.lagarta) m.position.y = m.scale.y + Math.max(0, Math.sin(w - i * .7)) * .08; }); });
    },
    humano() {
      const cr = P.crianca ?? 0, esc = cr ? .8 : 1, pele = fosco(P.robo ? r.cor : P.astronauta ? '#f2f2f2' : ['#f1c7a3', '#c98d63', '#8a5a3a', '#f6d9c2'][semente % 4]);
      const tronco = cap(corpo, P.robo ? M1 : M1, .2 * esc, .62 * esc, 0, .95 * esc, 0, .14 * esc); if (P.robo) { tronco.visible = false; caixa(corpo, M1, .44, .5, .3, 0, .95, 0); caixa(corpo, fosco(r.cor2, {brilho: 1}), .16, .1, .02, 0, 1.02, .16); }
      const cab = grupo(corpo, 0, (1.35 + cr * .02) * esc, 0);
      if (P.robo) { caixa(cab, M1, .34, .3, .3, 0, .05, 0); for (const sx of [-1, 1]) esf(cab, fosco(r.cor2, {brilho: 1.5}), .05, .05, .03, sx * .08, .07, .15); cil(cab, CINZA, .015, .16, 0, .28, 0); esf(cab, fosco('#e0261f', {brilho: 1}), .03, .03, .03, 0, .37, 0); }
      else {
        esf(cab, pele, .2 * (cr ? 1.15 : 1), .22 * (cr ? 1.15 : 1), .2 * (cr ? 1.15 : 1), 0, .05, 0);
        if (P.astronauta) { esf(cab, fosco('#f2f2f2'), .27, .27, .27, 0, .05, 0).material = fosco('#ffffff', {opaco: .35}); esf(cab, fosco('#1d2a4a', {rugoso: .1, metal: .5}), .17, .14, .08, 0, .06, .18); }
        else {
          const cabelo = esf(cab, M2, .215 * (cr ? 1.15 : 1), .15, .21 * (cr ? 1.15 : 1), 0, .14, -.02); void cabelo;
          if (P.cabelo === 2) cap(cab, M2, .12, .42, 0, -.1, -.15);
          for (const sx of [-1, 1]) olho(cab, .035, sx * .07, .07, .17);
          if (P.palhaco) { esf(cab, fosco('#e0261f', {rugoso: .2}), .055, .055, .055, 0, .02, .22); for (const sx of [-1, 1]) esf(cab, fosco('#f27a1a'), .12, .12, .12, sx * .2, .16, -.02); }
          const boca = toro(cab, fosco('#a3423a'), .05, .012, Math.PI); boca.position.set(0, -.04, .185); boca.rotation.z = Math.PI;
        }
      }
      const membros: ThreeNS.Group[] = [];
      for (const sx of [-1, 1]) { const b = grupo(corpo, sx * .25 * esc, 1.18 * esc, 0); cap(b, P.robo ? CINZA : M1, .06 * esc, .55 * esc, 0, -.25 * esc, 0); esf(b, pele, .06 * esc, .06 * esc, .06 * esc, 0, -.55 * esc, 0); membros.push(b); }
      for (const sx of [-1, 1]) { const pr = grupo(corpo, sx * .1 * esc, .66 * esc, 0); cap(pr, P.robo ? CINZA : fosco(P.astronauta ? '#f2f2f2' : '#2a3a5a'), .075 * esc, .66 * esc, 0, -.32 * esc, 0); esf(pr, PRETO, .08 * esc, .05 * esc, .13 * esc, 0, -.64 * esc, .04); membros.push(pr); }
      anim.push((t, mov) => { const w = t / 1000 * 7, a = anda(mov) ? .6 : mov === 'girar' ? .9 : .08; membros.forEach((m, i) => { m.rotation.x = Math.sin(w + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * a; if (mov === 'girar' && i < 2) m.rotation.z = (i ? -1 : 1) * (1.2 + Math.sin(w) * .4); }); cab.rotation.y = Math.sin(t / 1100) * .3; });
    },
    carro() {
      const tipo = P.tipo ?? 0;
      if (P.tenis) { const s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(.55, 0); s.quadraticCurveTo(.7, 0, .68, .14); s.quadraticCurveTo(.4, .2, .15, .3); s.lineTo(-.35, .45); s.lineTo(-.5, .42); s.lineTo(-.5, 0); const b = extrudar(corpo, M1, s, .34, .04); b.rotation.y = -Math.PI / 2; caixa(corpo, fosco(r.cor2), .42, .06, 1.25, 0, .02, 0); for (let i = 0; i < 4; i++) tubo(corpo, BRANCO, [-.18, .25 + i * .045, .08 - i * .08], [.18, .25 + i * .045, .08 - i * .08], .012); return; }
      const comp = tipo === 2 ? 2.6 : tipo === 4 ? 3 : tipo === 1 ? 2.2 : 1.8, larg = tipo >= 1 ? 1 : .92, alto = (P.alto ? .45 : .34) * (tipo === 2 ? 2.2 : 1);
      const chassi = grupo(corpo);
      if (tipo === 3) { // trator
        caixa(chassi, M1, .7, .4, 1.1, 0, .55, .2); caixa(chassi, M1, .7, .6, .5, 0, .95, -.25); caixa(chassi, fosco('#bfe3f5', {opaco: .5}), .66, .4, .46, 0, 1.0, -.25); cil(chassi, CINZA, .05, .4, .2, .9, .55);
      } else if (tipo === 4) { for (let k = 0; k < 3; k++) { caixa(chassi, k ? M2 : M1, larg, .7, .9, 0, .62, .95 - k * 1); for (let j = 0; j < 3; j++) caixa(chassi, fosco('#bfe3f5', {rugoso: .1}), larg + .02, .2, .18, 0, .75, .95 - k * 1 + (j - 1) * .26); } cil(chassi, PRETO, .1, .25, 0, 1.08, 1.2); }
      else {
        const base = caixa(chassi, M1, larg, alto, comp, 0, .22 + alto / 2, 0); void base;
        const vidro = fosco('#1d2f44', {rugoso: .08, metal: .4});
        if (tipo === 0) { const cab = new T.Shape(); cab.moveTo(-.55, 0); cab.lineTo(-.38, .3); cab.lineTo(.22, .3); cab.lineTo(.5, 0); cab.lineTo(-.55, 0); const c = extrudar(chassi, M1, cab, larg * .86, .02); c.rotation.y = -Math.PI / 2; c.position.y = .22 + alto; const vv = extrudar(chassi, vidro, (() => { const s = new T.Shape(); s.moveTo(-.48, .02); s.lineTo(-.34, .26); s.lineTo(.19, .26); s.lineTo(.42, .02); s.lineTo(-.48, .02); return s; })(), larg * .9, 0); vv.rotation.y = -Math.PI / 2; vv.position.y = .22 + alto; }
        if (tipo === 1) { caixa(chassi, M1, larg, .45, .6, 0, .22 + alto + .22, comp / 2 - .35); caixa(chassi, vidro, larg * .9, .26, .05, 0, .22 + alto + .28, comp / 2 - .04); caixa(chassi, M2, larg * 1.02, alto + .5, comp - .75, 0, .22 + (alto + .5) / 2 + .05, -.35); }
        if (tipo === 2) { for (let j = 0; j < 6; j++) for (const sx of [-1, 1]) caixa(chassi, vidro, .02, .26, .32, sx * (larg / 2 + .005), .22 + alto * .72, comp / 2 - .4 - j * .38); caixa(chassi, vidro, larg * .9, .35, .02, 0, .22 + alto * .7, comp / 2 + .005); }
        for (const sx of [-1, 1]) { esf(chassi, fosco('#fff6c9', {brilho: 1.4}), .07, .05, .03, sx * larg * .34, .22 + alto * .55, comp / 2 + .01); esf(chassi, fosco('#ff2a2a', {brilho: 1}), .06, .04, .02, sx * larg * .36, .22 + alto * .6, -comp / 2 - .01); }
        caixa(chassi, CINZA, larg * 1.02, .08, .08, 0, .26, comp / 2 + .03); caixa(chassi, CINZA, larg * 1.02, .08, .08, 0, .26, -comp / 2 - .03);
        if (tipo === 1 && r.cor2 === '#e0261f') { caixa(chassi, fosco('#e0261f'), larg * 1.03, .1, comp - .8, 0, .22 + alto + .2, -.35); esf(chassi, fosco('#2f7fd6', {brilho: 1}), .07, .05, .07, 0, .22 + alto + .5, comp / 2 - .35); }
      }
      const rodas: ThreeNS.Group[] = [], raioR = tipo === 3 ? .32 : .2;
      const eixos = tipo === 4 ? [1.25, .65, .25, -.35, -.75, -1.35] : tipo === 3 ? [.55, -.3] : [comp / 2 - .38, -comp / 2 + .38];
      for (const z of eixos) for (const sx of [-1, 1]) { const rr = tipo === 3 && z < 0 ? .38 : raioR, pv = grupo(corpo, sx * (larg / 2 + .02), rr, z); const pneu = cil(pv, PRETO, rr, .17, 0, 0, 0); pneu.rotation.z = Math.PI / 2; const calota = cil(pv, fosco('#c9ced6', {metal: .8, rugoso: .25}), rr * .55, .18, 0, 0, 0); calota.rotation.z = Math.PI / 2; for (let k = 0; k < 3; k++) { const ra = caixa(pv, CINZA, .19, rr * 1.0, .03); ra.rotation.x = k / 3 * Math.PI; } rodas.push(pv); }
      anim.push((t, mov) => { const gira = anda(mov) ? t / 1000 * 9 : 0; rodas.forEach(p => { p.rotation.x = gira; }); chassi.position.y = anda(mov) ? Math.sin(t / 90) * .006 : 0; });
    },
    bicicleta() {
      const moto = P.moto ?? 0, R = moto ? .32 : .34, quadro = moto ? M2 : M1, rodas: ThreeNS.Group[] = [];
      if (P.patinete) { caixa(corpo, quadro, .14, .04, .8, 0, .12, 0); tubo(corpo, quadro, [0, .12, .35], [0, 1.05, .42], .025); tubo(corpo, PRETO, [-.25, 1.05, .42], [.25, 1.05, .42], .02); for (const z of [-.42, .42]) { const pv = grupo(corpo, 0, .1, z); const p = cil(pv, PRETO, .1, .06); p.rotation.z = Math.PI / 2; rodas.push(pv); } anim.push((t, mov) => rodas.forEach(p => { p.rotation.x = anda(mov) ? t / 1000 * 12 : 0; })); return; }
      for (const z of [-.56, .56]) {
        const pv = grupo(corpo, 0, R, z); rodas.push(pv);
        const pneu = toro(pv, PRETO, R, moto ? .06 : .028); pneu.rotation.y = Math.PI / 2;
        const aro = toro(pv, fosco('#c9ced6', {metal: .8, rugoso: .25}), R * .9, .012); aro.rotation.y = Math.PI / 2;
        const cubo = cil(pv, CINZA, .04, .1); cubo.rotation.z = Math.PI / 2;
        if (moto) { const d = cil(pv, fosco('#c9ced6', {metal: .8, rugoso: .25}), R * .6, .05); d.rotation.z = Math.PI / 2; }
        else for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; tubo(pv, fosco('#d9dde3', {metal: .7, rugoso: .3}), [0, 0, 0], [0, Math.sin(a) * R * .88, Math.cos(a) * R * .88], .004); }
      }
      const tr: [number, number, number] = [0, R, -.56], fr: [number, number, number] = [0, R, .56], mov: [number, number, number] = [0, R - .02, -.04], sel: [number, number, number] = [0, R + .5, -.2], gt: [number, number, number] = [0, R + .52, .38], gb: [number, number, number] = [0, R + .36, .42];
      const rq = moto ? .05 : .022;
      tubo(corpo, quadro, mov, sel, rq); tubo(corpo, quadro, mov, gb, rq * 1.15); tubo(corpo, quadro, sel, gt, rq); tubo(corpo, quadro, mov, tr, rq * .8); tubo(corpo, quadro, sel, tr, rq * .8); tubo(corpo, quadro, gb, gt, rq * 1.2);
      for (const sx of [-1, 1]) tubo(corpo, quadro, [sx * .04, gb[1], gb[2]], [sx * .04, fr[1], fr[2]], rq * .8);
      tubo(corpo, quadro, gt, [0, gt[1] + .14, gt[2] - .04], rq);
      tubo(corpo, CINZA, [-.24, gt[1] + .14, gt[2] - .04], [.24, gt[1] + .14, gt[2] - .04], .018);
      for (const sx of [-1, 1]) cap(corpo, PRETO, .025, .12, sx * .27, gt[1] + .14, gt[2] - .04).rotation.z = Math.PI / 2;
      tubo(corpo, CINZA, sel, [0, sel[1] + .08, sel[2] - .02], .016);
      const banco = esf(corpo, PRETO, .07, .035, .14, 0, sel[1] + .1, sel[2] - .03); void banco;
      if (moto) { esf(corpo, M1, .16, .13, .3, 0, R + .45, .08); caixa(corpo, CINZA, .25, .25, .35, 0, R + .1, 0); esf(corpo, fosco('#fff6c9', {brilho: 1.4}), .08, .08, .05, 0, gt[1] + .02, gt[2] + .08); }
      const pedal = grupo(corpo, 0, mov[1], mov[2]); for (const sx of [-1, 1]) { tubo(pedal, CINZA, [sx * .06, 0, 0], [sx * .06, -.16 * sx, 0], .012); caixa(pedal, PRETO, .09, .02, .05, sx * .1, -.16 * sx, 0); }
      const coroa = toro(pedal, CINZA, .09, .012); coroa.rotation.y = Math.PI / 2;
      anim.push((t, m) => { const gira = anda(m) ? t / 1000 * 8 : 0; rodas.forEach(p => { p.rotation.x = gira; }); pedal.rotation.x = gira * .5; });
    },
    aviao() {
      aereo = true;
      const fus = cap(corpo, M1, .17, 1.9, 0, 0, 0); fus.rotation.x = Math.PI / 2;
      const nariz = esf(corpo, M1, .17, .17, .3, 0, 0, .85); void nariz;
      const asa = new T.Shape(); asa.moveTo(-1.1, -.15); asa.lineTo(1.1, -.15); asa.lineTo(1.1, .02); asa.lineTo(.2, .32); asa.lineTo(-.2, .32); asa.lineTo(-1.1, .02); asa.lineTo(-1.1, -.15);
      const a = extrudar(corpo, M1, asa, .04, .01); a.rotation.x = -Math.PI / 2; a.position.set(0, -.05, .05);
      const est = new T.Shape(); est.moveTo(-.38, -.05); est.lineTo(.38, -.05); est.lineTo(.1, .12); est.lineTo(-.1, .12); est.lineTo(-.38, -.05);
      const e = extrudar(corpo, M1, est, .03); e.rotation.x = -Math.PI / 2; e.position.set(0, .05, -.85);
      const der = new T.Shape(); der.moveTo(0, 0); der.lineTo(-.3, 0); der.lineTo(-.18, .42); der.lineTo(-.02, .42); der.lineTo(0, 0);
      const d = extrudar(corpo, M2, der, .03); d.rotation.y = Math.PI / 2; d.position.set(0, .1, -.7);
      caixa(corpo, M2, .345, .05, 1.6, 0, -.02, 0);
      for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) esf(corpo, fosco('#1d2f44', {rugoso: .1}), .015, .03, .03, sx * .165, .06, .6 - i * .16);
      caixa(corpo, fosco('#1d2f44', {rugoso: .1}), .2, .06, .1, 0, .1, .88).rotation.x = -.5;
      const helices: ThreeNS.Group[] = [];
      if (P.helice) { const h = grupo(corpo, 0, 0, 1.17); for (let k = 0; k < 3; k++) { const p = caixa(h, PRETO, .05, .55, .02, 0, 0, 0); p.rotation.z = k / 3 * Math.PI; } esf(h, M2, .07, .07, .08); helices.push(h); }
      else for (const sx of [-1, 1]) { const m = cil(corpo, CINZA, .09, .36, sx * .55, -.15, .25); m.rotation.x = Math.PI / 2; cil(corpo, PRETO, .07, .02, sx * .55, -.15, .44).rotation.x = Math.PI / 2; }
      anim.push(t => helices.forEach(h => { h.rotation.z = t / 1000 * 40; }));
    },
    aviao_papel() {
      aereo = true;
      const v = [0, 0, 1.05, -.62, .1, -.55, -.08, .02, -.55, 0, -.26, -.55, .08, .02, -.55, .62, .1, -.55];
      const idx = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5];
      const geo = g(new T.BufferGeometry()); geo.setAttribute('position', new T.Float32BufferAttribute(v, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      // as duas faces do papel com normais próprias (frente e verso iluminados de verdade)
      const ida = geo.getIndex()!.array, duplo: number[] = []; for (let i = 0; i < ida.length; i += 3) { const [a, b, c] = [ida[i], ida[i + 1], ida[i + 2]]; for (const k of [a, b, c, a, c, b]) duplo.push(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]); }
      const geoN = g(new T.BufferGeometry()); geoN.setAttribute('position', new T.Float32BufferAttribute(duplo, 3)); geoN.computeVertexNormals();
      malha(geoN, fosco('#f8f8f4', {rugoso: .9, brilho: .22}), corpo);
      // vincos e uma faixa colorida (se a pessoa disse cor)
      tubo(corpo, fosco('#cfd4dc'), [0, 0, 1.04], [-.08, .02, -.55], .004); tubo(corpo, fosco('#cfd4dc'), [0, 0, 1.04], [.08, .02, -.55], .004);
      if (r.cor !== '#f6f6f2' && r.cor !== '#f8f8f4') { const f = g(new T.BufferGeometry()); f.setAttribute('position', new T.Float32BufferAttribute([-.3, .07, -.3, -.55, .1, -.5, -.45, .09, -.52, .3, .07, -.3, .55, .1, -.5, .45, .09, -.52], 3)); f.computeVertexNormals(); malha(f, mat(r.cor, {lados: true}), corpo); }
      anim.push(t => { corpo.rotation.z = Math.sin(t / 600) * .12; });
    },
    helicoptero() {
      aereo = true;
      const rotores: ThreeNS.Group[] = [];
      if (P.drone) { caixa(corpo, M1, .45, .12, .45); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { tubo(corpo, M1, [0, 0, 0], [x * .45, .05, z * .45], .03); cil(corpo, CINZA, .05, .08, x * .45, .08, z * .45); const h = grupo(corpo, x * .45, .14, z * .45); caixa(h, fosco('#9aa3ad', {opaco: .8}), .5, .01, .05); rotores.push(h); } esf(corpo, fosco('#1d1d22', {rugoso: .1}), .06, .06, .03, 0, -.02, .23); }
      else {
        esf(corpo, M1, .42, .38, .6, 0, 0, .15); esf(corpo, fosco('#1d2f44', {rugoso: .08, metal: .4}), .34, .3, .35, 0, .08, .45);
        tubo(corpo, M1, [0, .05, -.3], [0, .15, -1.4], .08); const dt = caixa(corpo, M2, .03, .35, .25, 0, .28, -1.38); void dt;
        const tr = grupo(corpo, .06, .2, -1.38); for (let k = 0; k < 2; k++) caixa(tr, PRETO, .01, .42, .04).rotation.x = k * Math.PI / 2; rotores.push(tr);
        cil(corpo, CINZA, .04, .22, 0, .45, .15); const h = grupo(corpo, 0, .57, .15); for (let k = 0; k < 2; k++) caixa(h, PRETO, 2.1, .02, .1).rotation.y = k * Math.PI / 2; rotores.push(h);
        for (const sx of [-1, 1]) { tubo(corpo, CINZA, [sx * .3, -.55, .6], [sx * .3, -.55, -.4], .025); tubo(corpo, CINZA, [sx * .3, -.55, .3], [sx * .2, -.3, .3], .02); tubo(corpo, CINZA, [sx * .3, -.55, -.1], [sx * .2, -.3, -.1], .02); }
      }
      anim.push(t => rotores.forEach((h, i) => { if (P.drone || i === rotores.length - 1) h.rotation.y = t / 1000 * 35; else h.rotation.x = t / 1000 * 40; }));
    },
    barco() {
      if (P.submarino) { const c = cap(corpo, M1, .3, 1.8); c.rotation.x = Math.PI / 2; caixa(corpo, M1, .2, .35, .45, 0, .4, .1); cil(corpo, CINZA, .025, .3, 0, .7, .2); for (let i = 0; i < 3; i++) { const v = cil(corpo, fosco('#9fd6ff', {brilho: .4}), .07, .03, .3, 0, .4 - i * .35); v.rotation.z = Math.PI / 2; } const h = grupo(corpo, 0, 0, -.95); for (let k = 0; k < 3; k++) caixa(h, CINZA, .04, .35, .02).rotation.z = k / 3 * Math.PI; anim.push(t => { h.rotation.z = t / 1000 * 12; }); aereo = true; return; }
      const casco = new T.Shape(); casco.moveTo(-.85, .3); casco.lineTo(.85, .3); casco.quadraticCurveTo(.8, 0, .55, -.12); casco.lineTo(-.7, -.12); casco.quadraticCurveTo(-.85, 0, -.85, .3);
      const c = extrudar(corpo, M1, casco, P.canoa ? .32 : .55, .04); c.rotation.y = -Math.PI / 2;
      caixa(corpo, fosco(P.papel ? '#f6f6f2' : '#8a5a3a'), (P.canoa ? .3 : .52), .02, 1.6, 0, .29, 0);
      if (P.navio) { caixa(corpo, fosco('#f5f5f2'), .45, .3, .7, 0, .48, -.15); caixa(corpo, fosco('#f5f5f2'), .35, .2, .45, 0, .72, -.2); for (const z of [-.15, -.45]) { cil(corpo, M2, .07, .3, 0, .98, z); cil(corpo, PRETO, .072, .06, 0, 1.12, z); } }
      else if (!P.canoa) {
        cil(corpo, fosco('#6b4a2a'), .022, 1.3, 0, .95, .05);
        const vela = new T.Shape(); vela.moveTo(0, 0); vela.lineTo(0, 1.1); vela.quadraticCurveTo(.4, .5, .62, 0); vela.lineTo(0, 0);
        const v = extrudar(corpo, mat(r.cor2 === r.cor ? '#ffffff' : r.cor2, {lados: true}), vela, .01); v.rotation.y = -Math.PI / 2; v.position.set(0, .38, .08);
        const v2 = new T.Shape(); v2.moveTo(0, 0); v2.lineTo(0, .9); v2.lineTo(-.5, 0); v2.lineTo(0, 0); const vv = extrudar(corpo, mat('#f2f2ee', {lados: true}), v2, .01); vv.rotation.y = -Math.PI / 2; vv.position.set(0, .4, .02);
      }
      anim.push(t => { corpo.rotation.z = Math.sin(t / 700) * .08; corpo.rotation.x = Math.sin(t / 900) * .05; });
    },
    foguete() {
      aereo = true;
      const perfil: [number, number][] = []; for (let i = 0; i <= 16; i++) { const u = i / 16; perfil.push([.26 * Math.pow(Math.sin(Math.PI * (.5 + u * .5)), .55) * (u < .02 ? .9 : 1), -.6 + u * 1.5]); }
      torno(corpo, M1, perfil);
      const ponta = cone(corpo, M2, .13, .25, 0, .95, 0); void ponta;
      for (let k = 0; k < 3; k++) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(.3, -.2); s.lineTo(.3, -.38); s.lineTo(0, -.15); const a = extrudar(corpo, M2, s, .03); const pv = grupo(corpo, 0, -.25, 0); pv.rotation.y = k / 3 * TAU; pv.add(a); a.position.x = .2; }
      const jan = toro(corpo, CINZA, .09, .02); jan.position.set(0, .3, .25); esf(corpo, fosco('#7fd6ff', {brilho: .5, rugoso: .1}), .085, .085, .03, 0, .3, .24);
      cone(corpo, CINZA, .17, .18, 0, -.68, 0).rotation.x = Math.PI;
      const chama = grupo(corpo, 0, -.8, 0); const c1 = cone(chama, fosco('#ffb21a', {brilho: 2.2}), .14, .5, 0, -.2, 0); c1.rotation.x = Math.PI; const c2 = cone(chama, fosco('#ffffff', {brilho: 2.5}), .07, .3, 0, -.1, 0); c2.rotation.x = Math.PI;
      for (const m of [c1, c2]) m.castShadow = false;
      anim.push(t => { chama.scale.set(1 + Math.sin(t / 40) * .12, 1 + Math.sin(t / 27) * .25, 1 + Math.cos(t / 40) * .12); });
    },
    disco() {
      aereo = true;
      const d = esf(corpo, mat(r.cor, {metal: .8, rugoso: .25}), .9, .16, .9); void d;
      esf(corpo, fosco(r.cor2, {opaco: .6, rugoso: .05, brilho: .3}), .38, .32, .38, 0, .12, 0);
      const luzes = grupo(corpo); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; esf(luzes, fosco(i % 2 ? '#ffe24a' : '#7fffd4', {brilho: 2}), .045, .045, .045, Math.sin(a) * .8, -.02, Math.cos(a) * .8); }
      anim.push(t => { luzes.rotation.y = t / 600; corpo.rotation.z = Math.sin(t / 500) * .08; });
    },
    prato() {
      inclinacao = .55;
      const R = P.oval ? .75 : .7, perfil: [number, number][] = [[0, 0], [R * .55, 0], [R * .6, .02], [R * .62, .035], [R * .95, .085], [R, .1], [R * .97, .11], [R * .9, .08], [R * .6, .045], [0, .045]];
      const prato = torno(corpo, mat(r.cor, {lados: true}), perfil, 40); if (P.oval) prato.scale.z = .7;
      const faixa = toro(corpo, fosco(r.cor2), R * .92, .008); faixa.rotation.x = Math.PI / 2; faixa.position.y = .1; if (P.oval) faixa.scale.y = .7;
      porcoesNo(corpo, r.porcoes ?? [], R * .62, .045);
      marcarSaida(corpo, 0, .12, 0, R * 1.1, .12);
    },
    tigela() {
      inclinacao = .35;
      if (P.chapeu) { const c = torno(corpo, M1, [[0, .55], [.32, .55], [.33, .2], [.36, .06], [.7, .04], [.72, 0], [.36, .02], [0, .02]]); void c; const f = toro(corpo, M2, .34, .035); f.rotation.x = Math.PI / 2; f.position.y = .1; inclinacao = 0; return; }
      if (P.fritas) { torno(corpo, M1, [[0, 0], [.3, 0], [.38, .55], [.36, .56], [.28, .02], [0, .02]], 4).rotation.y = Math.PI / 4; for (let i = 0; i < 16; i++) { const b = caixa(corpo, fosco(r.cor2), .06, .5 + rnd(i) * .25, .06, (rnd(i, 1) - .5) * .4, .5, (rnd(i, 2) - .5) * .3); b.rotation.set((rnd(i, 3) - .5) * .4, rnd(i, 4), (rnd(i, 5) - .5) * .4); } inclinacao = 0; return; }
      const R = .6, perfil: [number, number][] = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; perfil.push([.25 + Math.sin(a) * (R - .25), .02 + (1 - Math.cos(a)) * .45]); }
      perfil.unshift([0, 0], [.25, 0]); perfil.push([R + .02, .47], [R - .02, .48]); for (let i = 10; i >= 0; i--) { const a = i / 10 * Math.PI / 2; perfil.push([.22 + Math.sin(a) * (R - .28), .05 + (1 - Math.cos(a)) * .42]); }
      torno(corpo, mat(r.cor, {lados: true}), perfil, 36);
      porcoesNo(corpo, r.porcoes ?? [{cor: '#f2a51a', forma: 'liquido'}], R * .85, .36);
      marcarSaida(corpo, 0, .45, 0, R * 1.2, .1);
    },
    copo() {
      if (P.garrafa) { torno(corpo, mat(r.cor, {opaco: .75, rugoso: .1}), [[0, 0], [.22, 0], [.23, .05], [.23, .7], [.1, .95], [.08, 1.2], [.09, 1.22], [0, 1.22]]); cil(corpo, fosco('#d62828'), .095, .06, 0, 1.23, 0); caixa(corpo, fosco('#f6f2ea'), .47, .25, .47, 0, .4, 0).scale.set(.465, .25, .465); marcarSaida(corpo, 0, 1.25, 0, .15, .1); return; }
      if (P.lata) { cil(corpo, M1, .22, .7, 0, .35, 0); cil(corpo, fosco('#c9ced6', {metal: .8, rugoso: .2}), .2, .04, 0, .72, 0); toro(corpo, fosco('#ffffff'), .222, .02).rotation.x = Math.PI / 2; marcarSaida(corpo, 0, .74, 0, .2, .1); return; }
      const xic = P.xicara, alt = xic ? (P.alto ? .62 : .42) : P.taca ? .5 : .75, R = xic ? .3 : .25;
      const vidro = xic ? M1 : fosco('#e8f4fb', {opaco: .3, rugoso: .05, lados: true});
      const base = P.taca ? [[0, 0], [.22, 0], [.22, .02], [.03, .05], [.03, .38]] as [number, number][] : [[0, 0], [R * .85, 0]] as [number, number][];
      const y0 = P.taca ? .38 : 0;
      torno(corpo, vidro, [...base, ...(P.taca ? [[.25, y0 + .1], [.27, y0 + alt * .8], [.25, y0 + alt]] : [[R, alt]]) as [number, number][], [R * .93, alt + y0], [R * .8, y0 + .04], [0, y0 + .04]], 32);
      const liq = r.porcoes?.[0]?.cor ?? (r.cor2 !== r.cor ? r.cor2 : '#f28a1a');
      if (!xic) torno(corpo, fosco(liq, {rugoso: .2, opaco: .9}), P.taca ? [[0, y0 + .08], [.18, y0 + .1], [.24, y0 + alt * .6], [0, y0 + alt * .6]] : [[0, .05], [R * .82, .05], [R * .9, alt * .7], [0, alt * .7]], 28);
      else { const l = cil(corpo, fosco(liq, {rugoso: .15}), R * .88, .01, 0, alt * .85, 0); void l; const al = toro(corpo, M1, .12, .03, Math.PI * 1.2); al.position.set(R + .04, alt * .5, 0); al.rotation.z = -Math.PI * .6; cil(corpo, M1, R * 1.6, .03, 0, .01, 0); }
      marcarSaida(corpo, 0, alt + y0, 0, R * 1.4, .08);
    },
    fruta() {
      const s = (P.grande ? 1.3 : 1) * (P.pequeno ? .7 : 1);
      if (P.banana) { const b = toro(corpo, M1, .5, .11, 1.9); b.rotation.z = Math.PI * .55; b.scale.z = .85; for (const a of [Math.PI * .55, Math.PI * .55 + 1.9]) { const p = esf(corpo, fosco(r.cor2), .05, .05, .05, Math.cos(a) * .5, Math.sin(a) * .5, 0); void p; } return; }
      if (P.uva) { for (let i = 0; i < 22; i++) { const lin = Math.floor(Math.sqrt(i * 2)), y = .6 - lin * .17, k = i - lin * (lin + 1) / 2, n = lin + 1; esf(corpo, M1, .11, .11, .11, (k - (n - 1) / 2) * .19 + (rnd(i) - .5) * .04, y, (rnd(i, 1) - .5) * .18); } tubo(corpo, fosco('#6b4a2a'), [0, .62, 0], [0, .85, 0], .02); esf(corpo, M2, .2, .02, .14, .12, .8, 0).rotation.z = .4; return; }
      const perfil: [number, number][] = [];
      for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI, raio = Math.sin(a) * .5 * s * (P.pera ? (a > 1.6 ? .55 + .45 * Math.sin(a) : 1.05) : 1) * (P.achatado ? 1.1 : 1); perfil.push([raio * (P.maca ? 1 - .1 * Math.exp(-Math.pow((a - .2) / .25, 2)) : 1), -Math.cos(a) * .5 * s * (P.oval ? 1.3 : P.achatado ? .75 : 1) * (P.pera ? 1.25 : 1) - (P.maca && i === 18 ? .04 : 0)]); }
      const f = torno(corpo, M1, perfil, 32); if (P.melancia) { f.scale.set(1.25, 1, 1); for (let i = 0; i < 8; i++) { const l = esf(corpo, fosco(r.cor2), .02, .5 * s, .02, 0, 0, 0); l.position.set(Math.sin(i / 8 * TAU) * .6, 0, Math.cos(i / 8 * TAU) * .49); l.scale.set(.06, .48, .06); } }
      if (P.abacaxi) { f.scale.set(.85, 1.3, .85); for (let i = 0; i < 30; i++) { const a = i * 2.4, y = -.5 + (i / 30) * 1.1; esf(corpo, fosco('#a3762a'), .05, .05, .05, Math.sin(a) * .41 * Math.sin(Math.acos(Math.max(-.99, Math.min(.99, y / .65)))), y, Math.cos(a) * .41 * Math.sin(Math.acos(Math.max(-.99, Math.min(.99, y / .65))))); } for (let k = 0; k < 9; k++) { const c = cone(corpo, M2, .06, .5, 0, .85, 0); c.rotation.set(Math.cos(k) * .5, 0, Math.sin(k) * .5); c.position.set(Math.sin(k) * .05, .85, Math.cos(k) * .05); } return; }
      tubo(corpo, fosco('#6b4a2a'), [0, .45 * s * (P.oval ? 1.3 : 1), 0], [.03, (.62 + (P.cabo === 2 ? .35 : 0)) * s, 0], .025 * s);
      const folha = esf(corpo, M2, .17 * s, .02 * s, .08 * s, .14 * s, .58 * s, 0); folha.rotation.z = .5;
      if (r.cor === '#f28a1a' && !P.oval) for (let i = 0; i < 40; i++) { const a = rnd(i) * TAU, b = Math.acos(rnd(i, 1) * 2 - 1); esf(corpo, fosco('#e07a10'), .012, .012, .012, Math.sin(b) * Math.cos(a) * .5, Math.cos(b) * .5, Math.sin(b) * Math.sin(a) * .5); }
    },
    morango() {
      const perfil: [number, number][] = []; for (let i = 0; i <= 18; i++) { const u = i / 18; perfil.push([.48 * Math.pow(Math.sin(u * Math.PI * .58), 1.15) * (1 - .15 * u * u), -.55 + u * .95]); }
      perfil.push([0, .4]); torno(corpo, M1, perfil, 28);
      const semente = fosco(r.cor3, {rugoso: .4});
      for (let i = 0; i < 46; i++) { const u = .08 + (i / 46) * .85, a = i * 2.4, raio = .48 * Math.pow(Math.sin(u * Math.PI * .58), 1.15) * (1 - .15 * u * u), y = -.55 + u * .95; const sm = esf(corpo, semente, .018, .03, .018, Math.sin(a) * raio, y, Math.cos(a) * raio); sm.rotation.set(0, a, .3); }
      for (let k = 0; k < 7; k++) { const pv = grupo(corpo, 0, .4, 0); pv.rotation.y = k / 7 * TAU; const fo = esf(pv, M2, .07, .025, .24, 0, 0, .18); fo.rotation.x = -.35; }
      tubo(corpo, M2, [0, .38, 0], [.03, .6, 0], .03);
    },
    bolo() {
      if (P.sushi) { const r0 = cil(corpo, fosco(r.cor3), .32, .4, 0, .2, 0); void r0; cil(corpo, fosco('#f6f6f4'), .29, .41, 0, .2, 0); const p = esf(corpo, fosco(r.cor2, {rugoso: .3}), .26, .08, .26, 0, .42, 0); void p; inclinacao = .4; return; }
      if (P.cupcake) { torno(corpo, M1, [[0, 0], [.3, 0], [.38, .4], [0, .4]], 14); for (let i = 0; i < 4; i++) esf(corpo, M2, .38 - i * .08, .16, .38 - i * .08, 0, .48 + i * .13, 0); esf(corpo, fosco(r.cor3, {rugoso: .2}), .09, .09, .09, 0, 1.02, 0); return; }
      const camadas = P.baixo ? 1 : 2, R = .62;
      for (let k = 0; k < camadas; k++) { cil(corpo, M1, R - k * .14, .3, 0, .15 + k * .36, 0); cil(corpo, M2, R - k * .14 + .01, .06, 0, .33 + k * .36, 0); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; esf(corpo, M2, .06, .1 + rnd(i + k * 20) * .08, .06, Math.sin(a) * (R - k * .14), .26 + k * .36, Math.cos(a) * (R - k * .14)); } }
      const topo = .36 * camadas;
      esf(corpo, fosco(r.cor3, {rugoso: .2}), .09, .09, .09, 0, topo + .06, 0); tubo(corpo, fosco('#3a7a2a'), [0, topo + .12, 0], [.05, topo + .25, 0], .01);
      for (let i = 0; i < 20; i++) caixa(corpo, fosco(['#e0261f', '#2f7fd6', '#f6c21a', '#2fa04a'][i % 4]), .05, .015, .015, (rnd(i, 3) - .5) * (R - .2), topo + .005, (rnd(i, 4) - .5) * (R - .2)).rotation.y = rnd(i, 5) * 3;
      cil(corpo, fosco('#f6f6f4'), R + .1, .03, 0, -.01, 0);
    },
    casquinha() {
      if (P.picole) { caixa(corpo, M1, .36, .6, .16, 0, .55, 0); caixa(corpo, M2, .36, .2, .165, 0, .35, 0); caixa(corpo, fosco('#e3c08a'), .06, .45, .04, 0, .05, 0); return; }
      const c = cone(corpo, fosco(r.cor3), .27, .8, 0, -.1, 0); c.rotation.x = Math.PI;
      for (let i = 0; i < 6; i++) { tubo(corpo, fosco('#b5843a'), [Math.sin(i) * .27, .3, Math.cos(i) * .27], [0, -.5, 0], .008); }
      esf(corpo, M1, .3, .27, .3, 0, .48, 0); esf(corpo, M2, .27, .25, .27, 0, .78, 0); esf(corpo, fosco('#d6142a', {rugoso: .2}), .07, .07, .07, 0, 1.06, 0);
    },
    hamburguer() {
      if (P.hotdog) { const p = cap(corpo, M1, .2, 1.1); p.rotation.z = Math.PI / 2; p.scale.z = .32; const s = cap(corpo, fosco(r.cor2, {rugoso: .4}), .1, 1.25, 0, .15, 0); s.rotation.z = Math.PI / 2; for (let i = 0; i < 5; i++) tubo(corpo, fosco('#f6c21a'), [-.45 + i * .2, .26, -.04], [-.35 + i * .2, .26, .04], .015); return; }
      const pao = fosco(r.cor);
      torno(corpo, pao, [[0, 0], [.55, 0], [.6, .06], [.58, .14], [0, .14]]);
      if (P.sanduiche) { caixa(corpo, fosco('#e8b07a'), 1, .12, 1, 0, .2, 0); caixa(corpo, fosco('#6abf4a'), 1.05, .03, 1.05, 0, .28, 0); caixa(corpo, fosco('#f6c84a'), 1, .04, 1, 0, .32, 0); caixa(corpo, fosco('#f0d9a6'), 1, .12, 1, 0, .4, 0); corpo.children.slice(-5).forEach(() => {}); return; }
      cil(corpo, fosco('#4a2416', {rugoso: .8}), .6, .14, 0, .21, 0);
      const q = caixa(corpo, fosco('#f6c21a', {rugoso: .4}), .95, .025, .95, 0, .29, 0); q.rotation.y = Math.PI / 4;
      const alface = toro(corpo, fosco('#5cb83a'), .52, .06); alface.rotation.x = Math.PI / 2; alface.position.y = .32; alface.scale.z = .5;
      cil(corpo, fosco('#e0261f', {rugoso: .4}), .5, .04, 0, .36, 0);
      const topo: [number, number][] = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; topo.push([Math.cos(a) * .6, .38 + Math.sin(a) * .38]); } topo.unshift([0, .38]); topo.reverse(); topo.unshift([0, .76]);
      torno(corpo, pao, topo.reverse());
      for (let i = 0; i < 18; i++) { const a = rnd(i) * TAU, b = rnd(i, 1) * 1.1; esf(corpo, fosco('#fff6dc'), .03, .015, .018, Math.sin(b) * Math.cos(a) * .56, .38 + Math.cos(b) * .37, Math.sin(b) * Math.sin(a) * .56); }
    },
    rosquinha() { const m = toro(corpo, M1, .45, .22); m.rotation.x = Math.PI / 2; const c = toro(corpo, fosco(r.cor2, {rugoso: .25}), .45, .2); c.rotation.x = Math.PI / 2; c.position.y = .06; c.scale.z = .85; for (let i = 0; i < 26; i++) { const a = rnd(i) * TAU, rr = .3 + rnd(i, 1) * .3; caixa(corpo, fosco(['#2f7fd6', '#f6c21a', '#2fa04a', '#ffffff', '#e0261f'][i % 5]), .05, .015, .015, Math.sin(a) * rr, .24, Math.cos(a) * rr).rotation.y = rnd(i, 2) * 3; } inclinacao = .5; },
    pizza() { inclinacao = .55; cil(corpo, fosco('#d9984a'), .72, .06, 0, 0, 0); const b = toro(corpo, fosco('#c9852e'), .7, .05); b.rotation.x = Math.PI / 2; b.position.y = .03; cil(corpo, fosco(r.cor2), .64, .02, 0, .04, 0); cil(corpo, fosco('#f6d77a', {rugoso: .4}), .6, .02, 0, .055, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = .15 + (i % 3) * .17; cil(corpo, fosco(r.cor3), .09, .02, Math.sin(a) * rr, .07, Math.cos(a) * rr); } for (let i = 0; i < 10; i++) esf(corpo, fosco('#2f7a2a'), .03, .01, .05, (rnd(i) - .5) * 1, .075, (rnd(i, 1) - .5) * 1); },
    pao() {
      if (P.croissant) { for (let i = 0; i < 5; i++) { const t2 = (i - 2) / 2, raio = .2 - Math.abs(t2) * .07; const s = esf(corpo, M1, raio, raio, raio * 1.2, Math.sin(t2 * 1.2) * .5, 0, -Math.cos(t2 * 1.2) * .3 + .3); s.rotation.y = t2; } return; }
      if (P.pastel) { const s = new T.Shape(); s.absarc(0, 0, .5, 0, Math.PI, false); s.lineTo(.5, 0); const p = extrudar(corpo, M1, s, .12, .06); p.rotation.x = -Math.PI / 2; p.scale.y = .8; return; }
      const p = cap(corpo, M1, .3, 1); p.rotation.z = Math.PI / 2; p.scale.z = P.sonho ? .6 : .5; if (P.sonho) { p.scale.set(.7, .35, .7); }
      for (let i = 0; i < 3; i++) { const c = esf(corpo, fosco(r.cor2), .04, .02, .2, -.22 + i * .22, .27, 0); c.rotation.y = .5; }
      if (P.sonho) esf(corpo, fosco('#ffffff'), .25, .05, .25, 0, .3, 0);
    },
    vulcao() {
      const perfil: [number, number][] = [[0, .55], [.2, .58], [.26, .66]]; for (let i = 0; i <= 12; i++) { const u = i / 12; perfil.push([.26 + Math.pow(u, 1.4) * .74, .66 - u * .66]); } perfil.push([0, 0]);
      const montanha = torno(corpo, M1, perfil.reverse(), 36); void montanha;
      // escorridos descendo a encosta (lava, chocolate)
      const corLava = P.neve ? '#ffffff' : r.cor2, lava = P.neve ? fosco('#ffffff') : mat(corLava, P.doce ? {rugoso: .18, metal: .05} : {brilho: 1.4, rugoso: .4});
      for (let i = 0; i < (P.neve ? 1 : 7); i++) {
        if (P.neve) { const n = torno(corpo, lava, [[0, .66], [.26, .66], [.45, .45], [0, .45]], 36); void n; break; }
        const a = i / 7 * TAU + .3, pts: ThreeNS.Vector3[] = [];
        for (let k = 0; k <= 8; k++) { const u = k / 8 * (.5 + rnd(i) * .45), raio = .27 + Math.pow(u, 1.4) * .74 + .01, y = .66 - u * .66; pts.push(new T.Vector3(Math.sin(a + Math.sin(k + i) * .08) * raio, y + .02, Math.cos(a + Math.sin(k + i) * .08) * raio)); }
        malha(g(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, .035 + rnd(i, 2) * .025, 8)), lava, corpo);
      }
      marcarSaida(corpo, 0, .6, 0, .3, .1);
      if (!P.lava) return;
      // erupção: bolhas que saem da boca e caem (para a frente e para os lados), em laço
      depois.push(() => {
        const bolhas: {m: ThreeNS.Mesh; vx: number; vy: number; vz: number; t0: number; s: number}[] = [];
        for (let i = 0; i < 26; i++) { const s = .06 + rnd(i, 7) * .08, m = esf(corpo, lava, s, s, s, 0, .6, 0); m.castShadow = false; bolhas.push({m, vx: (rnd(i, 1) - .5) * 1.4, vy: 1.7 + rnd(i, 2) * 1.2, vz: .8 + rnd(i, 3) * 3.6, t0: rnd(i, 4) * 1600, s}); }
        const fumaca = Array.from({length: P.doce ? 0 : 6}, (_, i) => { const m = esf(corpo, fosco(P.doce ? '#f3e3d0' : '#8a8a8a', {opaco: .45}), .12, .12, .12, 0, .7, 0); m.castShadow = false; return {m, t0: i * 400}; });
        anim.push(t => {
          for (const b of bolhas) { const u = ((t + b.t0) % 1600) / 1000; const y = .62 + b.vy * u - 2.6 * u * u; b.m.position.set(b.vx * u, Math.max(0, y), b.vz * u); b.m.visible = y > -.02; const k = 1 - Math.max(0, u - 1.2) * 2; b.m.scale.setScalar(b.s * Math.max(.2, k)); }
          for (const f of fumaca) { const u = ((t + f.t0) % 2400) / 2400; f.m.position.set(Math.sin(u * 5) * .05, .75 + u * .9, -.05); f.m.scale.setScalar(.1 + u * .3); (f.m.material as ThreeNS.MeshStandardMaterial).opacity = .45; f.m.visible = !P.doce || u < .8; }
        });
      });
    },
    casa() {
      const paredes = P.castelo ? fosco(r.cor) : M1;
      caixa(corpo, paredes, 1, .7, .8, 0, .35, 0);
      if (P.castelo) { for (const [x, z] of [[-.5, -.4], [.5, -.4], [-.5, .4], [.5, .4]] as const) { cil(corpo, paredes, .16, 1.1, x, .55, z); cone(corpo, M2, .2, .35, x, 1.27, z); } for (let i = 0; i < 6; i++) caixa(corpo, paredes, .1, .12, .1, -.4 + i * .16, .76, .4); }
      else { const tel = new T.Shape(); tel.moveTo(-.6, 0); tel.lineTo(.6, 0); tel.lineTo(0, .45); tel.lineTo(-.6, 0); const t2 = extrudar(corpo, M2, tel, .9, .02); t2.position.y = .7; caixa(corpo, fosco('#8a5a3a'), .12, .3, .12, .28, .95, -.1); if (P.torre) { caixa(corpo, M1, .3, .9, .3, 0, 1.1, .2); cone(corpo, M2, .25, .4, 0, 1.75, .2); tubo(corpo, fosco('#f6c21a', {metal: .7}), [0, 1.9, .2], [0, 2.1, .2], .015); tubo(corpo, fosco('#f6c21a', {metal: .7}), [-.07, 2.03, .2], [.07, 2.03, .2], .015); } }
      caixa(corpo, fosco('#6b3f1d'), .2, .36, .02, 0, .18, .405); esf(corpo, fosco('#f6c21a', {metal: .6}), .015, .015, .015, .06, .18, .42);
      for (const sx of [-1, 1]) { caixa(corpo, fosco('#bfe3f5', {brilho: .25, rugoso: .1}), .2, .18, .02, sx * .3, .42, .405); caixa(corpo, fosco('#f6f6f4'), .22, .02, .03, sx * .3, .42, .41); caixa(corpo, fosco('#f6f6f4'), .02, .2, .03, sx * .3, .42, .41); }
      cil(corpo, fosco('#5aa83a'), .9, .02, 0, 0, .1).scale.z = .7;
    },
    predio() {
      const alto = 1.9 * (P.alto ?? 1), larg = P.fino ? .35 : .6;
      caixa(corpo, M1, larg, alto, larg, 0, alto / 2, 0);
      const jan = fosco(r.cor2, {brilho: .9, rugoso: .2}), apag = fosco('#2a3442', {rugoso: .1});
      const nx = P.fino ? 2 : 3, ny = Math.round(alto / .16);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const lado of [0, 1]) { const acesa = rnd(i + j * 7 + lado * 101) > .35; const w = caixa(corpo, acesa ? jan : apag, larg / nx * .6, .09, .01, (i - (nx - 1) / 2) * larg / nx, .12 + j * .16, larg / 2 + .006); if (lado) { w.rotation.y = Math.PI / 2; w.position.set(larg / 2 + .006, .12 + j * .16, (i - (nx - 1) / 2) * larg / nx); } }
      cil(corpo, CINZA, .01, .3, 0, alto + .15, 0); esf(corpo, fosco('#ff2a2a', {brilho: 2}), .025, .025, .025, 0, alto + .31, 0);
    },
    arvore() {
      if (P.cacto) { cap(corpo, M1, .16, 1.2, 0, .6, 0); for (const sx of [-1, 1]) { tubo(corpo, M1, [0, .55 + sx * .1, 0], [sx * .32, .55 + sx * .1, 0], .1); cap(corpo, M1, .1, .45, sx * .32, .72 + sx * .1, 0); } for (let i = 0; i < 30; i++) { const a = rnd(i) * TAU; tubo(corpo, fosco(r.cor2), [Math.sin(a) * .15, .1 + rnd(i, 1) * 1, Math.cos(a) * .15], [Math.sin(a) * .2, .1 + rnd(i, 1) * 1, Math.cos(a) * .2], .004); } esf(corpo, fosco('#f28ab8'), .07, .05, .07, 0, 1.2, 0); return; }
      if (P.palmeira) { let a = new T.Vector3(); for (let i = 0; i < 6; i++) { const b = a.clone().add(new T.Vector3(.04 + i * .015, .25, 0)); tubo(corpo, M2, [a.x, a.y, a.z], [b.x, b.y, b.z], .07 - i * .006); a = b; } for (let k = 0; k < 7; k++) { const pv = grupo(corpo, a.x, a.y, a.z); pv.rotation.y = k / 7 * TAU; const f = esf(pv, M1, .08, .02, .45, 0, -.1, .4); f.rotation.x = .45; } for (let i = 0; i < 3; i++) esf(corpo, fosco('#6b4a2a'), .07, .07, .07, a.x + Math.sin(i * 2) * .08, a.y - .08, Math.cos(i * 2) * .08); return; }
      cil(corpo, M2, .09, .6, 0, .3, 0);
      if (P.pinheiro) { for (let k = 0; k < 4; k++) cone(corpo, M1, .55 - k * .11, .5, 0, .55 + k * .3, 0); esf(corpo, fosco('#f6c21a', {brilho: 1}), .05, .05, .05, 0, 1.6, 0); return; }
      for (let i = 0; i < 7; i++) esf(corpo, i % 2 ? M1 : mat(r.cor, {rugoso: .8}), .3 + rnd(i) * .12, .28 + rnd(i, 1) * .1, .3 + rnd(i, 2) * .12, (rnd(i, 3) - .5) * .5, .85 + rnd(i, 4) * .4, (rnd(i, 5) - .5) * .4);
    },
    flor() {
      if (P.folha) { const s = new T.Shape(); s.moveTo(0, -.5); s.quadraticCurveTo(.35, 0, 0, .5); s.quadraticCurveTo(-.35, 0, 0, -.5); extrudar(corpo, mat(r.cor, {lados: true}), s, .02); tubo(corpo, fosco(r.cor2), [0, -.6, .02], [0, .45, .02], .012); return; }
      const alt = .9; tubo(corpo, fosco('#3f9a3a'), [0, 0, 0], [0, alt, 0], .025);
      const fo = esf(corpo, fosco('#4fb04a'), .15, .02, .07, .1, .35, 0); fo.rotation.z = .5;
      const cab = grupo(corpo, 0, alt, 0); cab.rotation.x = .5;
      if (P.tulipa) { for (let k = 0; k < 5; k++) { const p = esf(cab, M1, .1, .22, .07, Math.sin(k / 5 * TAU) * .07, .1, Math.cos(k / 5 * TAU) * .07); p.rotation.y = k / 5 * TAU; } }
      else if (P.rosa) { for (let k = 0; k < 14; k++) { const a = k * 2.4, rr = .03 + k * .009; const p = esf(cab, k < 4 ? M2 : M1, .1, .08 + k * .004, .03, Math.sin(a) * rr, .05 - k * .004, Math.cos(a) * rr); p.rotation.y = a; p.rotation.x = -.3 - k * .05; } }
      else { const n = P.grande ? 18 : 9, R = P.grande ? .32 : .2; for (let k = 0; k < n; k++) { const a = k / n * TAU; const p = esf(cab, M1, .06, .015, R * .55, Math.sin(a) * R * .6, 0, Math.cos(a) * R * .6); p.rotation.y = a; } esf(cab, M2, R * .38, R * .2, R * .38, 0, .02, 0); }
      anim.push(t => { cab.rotation.z = Math.sin(t / 900) * .1; });
    },
    tela() {
      const tv = P.tv, tab = P.tablet, nb = P.notebook, w = tv || nb ? 1.4 : tab ? .9 : .56, h = tv || nb ? .85 : tab ? 1.2 : 1.15, esp = tv ? .06 : .045;
      const forma = new T.Shape(), rr = tv ? .03 : .07; forma.moveTo(-w / 2 + rr, -h / 2); forma.lineTo(w / 2 - rr, -h / 2); forma.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr); forma.lineTo(w / 2, h / 2 - rr); forma.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2); forma.lineTo(-w / 2 + rr, h / 2); forma.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr); forma.lineTo(-w / 2, -h / 2 + rr); forma.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
      const y0 = nb ? .05 : tv ? h / 2 + .2 : h / 2;
      const caixaT = extrudar(corpo, mat(r.cor, {rugoso: .3, metal: .5}), forma, esp, .012); caixaT.position.y = y0; if (nb) { caixaT.rotation.x = -.25; caixaT.position.set(0, h / 2 + .05, -.45); }
      // tela acesa com gradiente (vertex colors)
      const geo = g(new T.PlaneGeometry(w - .06, h - .08, 1, 8)), pos = geo.getAttribute('position'), cores = new Float32Array(pos.count * 3), c1 = new T.Color(r.cor2), c2 = new T.Color(r.cor2).lerp(new T.Color('#ffffff'), .55);
      for (let i = 0; i < pos.count; i++) { const u = (pos.getY(i) / (h - .08)) + .5, c = c1.clone().lerp(c2, u); cores.set([c.r, c.g, c.b], i * 3); }
      geo.setAttribute('color', new T.BufferAttribute(cores, 3));
      const matTela = new T.MeshStandardMaterial({vertexColors: true, emissive: new T.Color(r.cor2), emissiveIntensity: .55, roughness: .15}); materiais.push(matTela);
      const tela = new T.Mesh(geo, matTela); tela.position.set(0, 0, esp / 2 + .013); caixaT.add(tela); tela.position.z = esp / 2 + .013; tela.position.y = 0;
      if (!tv && !nb) { esf(caixaT, PRETO, .018, .018, .006, 0, h / 2 - .035, esp / 2 + .016); caixa(caixaT, fosco('#ffffff', {opaco: .7}), w * .3, .01, .005, 0, -h / 2 + .03, esp / 2 + .016); }
      for (let i = 0; i < (tv || nb ? 0 : 6); i++) caixa(caixaT, fosco('#ffffff', {opaco: .55, brilho: .3}), .1, .1, .004, -w / 2 + .12 + (i % 3) * .16, h / 2 - .2 - Math.floor(i / 3) * .18, esp / 2 + .018);
      if (tv) { cil(corpo, CINZA, .03, .2, 0, .1, 0); caixa(corpo, CINZA, .5, .03, .25, 0, .01, 0); }
      if (nb) { caixa(corpo, mat(r.cor, {rugoso: .3, metal: .5}), w, .04, .95, 0, .02, 0); caixa(corpo, fosco('#2a2a30'), w * .85, .005, .45, 0, .045, .05); }
      const s = new T.Object3D(); s.position.set(0, 0, esp / 2 + .03); caixaT.add(s); saida = s; saidaW = w * .8; saidaH = h * .7;
    },
    bola() {
      if (P.futebol) { esf(corpo, fosco('#f6f6f4', {rugoso: .4}), .5, .5, .5); for (let i = 0; i < 12; i++) { const a = rnd(i) * TAU, b = Math.acos(rnd(i, 1) * 2 - 1), v = new T.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const p = malha(g(new T.CircleGeometry(.11, 5)), PRETO, corpo); p.position.copy(v.multiplyScalar(.503)); p.lookAt(v.clone().multiplyScalar(3)); } return; }
      if (P.bolha) { esf(corpo, mat('#cfefff', {opaco: .28, rugoso: .02, metal: .2}), .5, .5, .5); esf(corpo, fosco('#ffffff', {opaco: .7, brilho: .5}), .1, .05, .02, -.2, .25, .45); return; }
      if (P.granulado) { esf(corpo, M1, .4, .4, .4); for (let i = 0; i < 60; i++) { const a = rnd(i) * TAU, b = Math.acos(rnd(i, 1) * 2 - 1); const p = caixa(corpo, fosco('#2a1408'), .04, .012, .012, Math.sin(b) * Math.cos(a) * .41, Math.cos(b) * .41, Math.sin(b) * Math.sin(a) * .41); p.rotation.set(a, b, 0); } cil(corpo, fosco('#c9985a'), .3, .1, 0, -.42, 0); return; }
      if (P.bala) { esf(corpo, M1, .4, .32, .32); for (const sx of [-1, 1]) { const c = cone(corpo, M1, .2, .3, sx * .5, 0, 0); c.rotation.z = -sx * Math.PI / 2; } for (let i = 0; i < 4; i++) { const f = toro(corpo, fosco(r.cor2), .32 - Math.abs(i - 1.5) * .02, .02); f.rotation.y = Math.PI / 2; f.position.x = -.2 + i * .13; } return; }
      for (let k = 0; k < 6; k++) malha(g(new T.SphereGeometry(.5, 12, 16, k / 6 * TAU, TAU / 6)), k % 2 ? M1 : (r.cor2 === r.cor ? M3 : M2), corpo);
    },
    balao() {
      aereo = true;
      if (P.pirulito) { const d = cil(corpo, M1, .45, .12, 0, .5, 0); d.rotation.x = Math.PI / 2; for (let k = 0; k < 3; k++) { const e = toro(corpo, fosco(r.cor2), .12 + k * .12, .03); e.position.set(0, .5, .065); } caixa(corpo, fosco('#f6f6f4'), .05, .9, .05, 0, -.4, 0); aereo = false; return; }
      if (P.guarda) { malha(g(new T.ConeGeometry(.8, .35, 8, 1, true)), mat(r.cor, {lados: true}), corpo).position.y = .7; tubo(corpo, PRETO, [0, .9, 0], [0, -.4, 0], .02); const c = toro(corpo, PRETO, .1, .02, Math.PI); c.position.set(-.1, -.4, 0); c.rotation.z = Math.PI; aereo = false; return; }
      torno(corpo, M1, Array.from({length: 17}, (_, i) => { const u = i / 16; return [.42 * Math.pow(Math.sin(Math.PI * u), .8) * (1 - .25 * (1 - u)), -.5 + u * 1.05] as [number, number]; }), 30);
      cone(corpo, M1, .05, .07, 0, -.53, 0).rotation.x = Math.PI;
      const fio = grupo(corpo, 0, -.56, 0); tubo(fio, fosco('#f6f6f4'), [0, 0, 0], [.05, -.35, 0], .004); tubo(fio, fosco('#f6f6f4'), [.05, -.35, 0], [-.03, -.75, 0], .004);
      esf(corpo, fosco('#ffffff', {opaco: .6}), .07, .12, .03, -.18, .2, .36);
      anim.push(t => { fio.rotation.z = Math.sin(t / 500) * .25; });
    },
    astro() {
      aereo = true;
      if (P.sol) { esf(corpo, fosco(r.cor, {brilho: 1.4}), .5, .5, .5); const raios = grupo(corpo); for (let k = 0; k < 12; k++) { const c = cone(raios, fosco(r.cor2, {brilho: 1.4}), .08, .3, 0, 0, 0); const a = k / 12 * TAU; c.position.set(Math.sin(a) * .65, Math.cos(a) * .65, 0); c.rotation.z = -a; } anim.push(t => { raios.rotation.z = t / 2000; }); return; }
      esf(corpo, M1, .5, .5, .5);
      if (P.terra) for (let i = 0; i < 9; i++) { const a = rnd(i) * TAU, b = .4 + rnd(i, 1) * 2.2; const c = esf(corpo, fosco(r.cor2), .2 + rnd(i, 2) * .1, .2 + rnd(i, 3) * .1, .04, Math.sin(b) * Math.cos(a) * .47, Math.cos(b) * .47, Math.sin(b) * Math.sin(a) * .47); c.lookAt(c.position.clone().multiplyScalar(3)); }
      if (P.lua) for (let i = 0; i < 10; i++) { const a = rnd(i) * TAU, b = rnd(i, 1) * Math.PI; const c = esf(corpo, fosco(r.cor2), .07 + rnd(i, 2) * .06, .07 + rnd(i, 2) * .06, .02, Math.sin(b) * Math.cos(a) * .49, Math.cos(b) * .49, Math.sin(b) * Math.sin(a) * .49); c.lookAt(c.position.clone().multiplyScalar(3)); }
      if (P.anel) { const a = toro(corpo, fosco(r.cor2, {lados: true}), .78, .06); a.rotation.x = Math.PI / 2 - .4; a.scale.z = .15; for (let i = 0; i < 5; i++) { const f = esf(corpo, fosco(r.cor3), .5, .02, .5, 0, (i - 2) * .12, 0); f.scale.set(.502 * Math.sqrt(1 - ((i - 2) * .24) ** 2), .03, .502 * Math.sqrt(1 - ((i - 2) * .24) ** 2)); } }
      anim.push(t => { corpo.rotation.y = t / 3000; });
    },
    estrela() {
      const s = new T.Shape(), n = P.floco ? 6 : 5;
      if (P.floco) { for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; tubo(corpo, M1, [0, 0, 0], [Math.sin(a) * .5, Math.cos(a) * .5, 0], .03); for (const f of [.25, .38]) for (const sx of [-1, 1]) tubo(corpo, M1, [Math.sin(a) * f, Math.cos(a) * f, 0], [Math.sin(a) * f + Math.sin(a + sx * .9) * .12, Math.cos(a) * f + Math.cos(a + sx * .9) * .12, 0], .02); } return; }
      for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? .22 : .55; if (i === 0) s.moveTo(Math.sin(a) * rr, Math.cos(a) * rr); else s.lineTo(Math.sin(a) * rr, Math.cos(a) * rr); }
      extrudar(corpo, mat(r.cor, {brilho: .35}), s, .12, .05);
      for (const sx of [-1, 1]) olho(corpo, .05, sx * .09, .05, .12);
    },
    coracao() {
      const s = new T.Shape(); s.moveTo(0, -.5); s.bezierCurveTo(-.1, -.35, -.55, -.15, -.55, .15); s.bezierCurveTo(-.55, .45, -.2, .55, 0, .3); s.bezierCurveTo(.2, .55, .55, .45, .55, .15); s.bezierCurveTo(.55, -.15, .1, -.35, 0, -.5);
      extrudar(corpo, M1, s, .18, .08); esf(corpo, fosco('#ffffff', {opaco: .55}), .08, .05, .02, -.28, .25, .17);
      anim.push(t => { const b = 1 + Math.max(0, Math.sin(t / 1000 * 8)) * .08; corpo.scale.setScalar(b); });
    },
    nuvem() {
      aereo = !P.pipoca;
      const n = P.pipoca ? 26 : 9;
      for (let i = 0; i < n; i++) { const s = P.pipoca ? .12 + rnd(i) * .05 : .25 + rnd(i) * .15; esf(corpo, P.pipoca ? (i % 4 ? M1 : M2) : M1, s, s * (P.pipoca ? .9 : .8), s, (rnd(i, 1) - .5) * (P.pipoca ? .6 : 1.1), (P.pipoca ? rnd(i, 2) * .4 : (rnd(i, 2) - .3) * .35), (rnd(i, 3) - .5) * (P.pipoca ? .5 : .4)); }
      if (P.pipoca) { torno(corpo, mat('#e0261f', {lados: true}), [[0, -.45], [.3, -.45], [.36, .05], [.34, .05], [0, -.43]], 8).position.y = 0; }
    },
    gota() {
      if (P.fantasma) { aereo = true; torno(corpo, mat(r.cor, {opaco: .9}), Array.from({length: 14}, (_, i) => { const u = i / 13; return [u < .7 ? .38 * Math.sin(Math.acos(1 - u / .7 * 1)) : .38 + Math.sin(u * 40) * .03, .55 - u * 1.1] as [number, number]; })); for (const sx of [-1, 1]) esf(corpo, PRETO, .07, .1, .03, sx * .13, .3, .35); esf(corpo, PRETO, .07, .09, .03, 0, .08, .37); anim.push(t => { corpo.rotation.z = Math.sin(t / 600) * .1; }); return; }
      if (P.ovo) { torno(corpo, M1, Array.from({length: 17}, (_, i) => { const a = i / 16 * Math.PI; return [Math.sin(a) * .38 * (1 - .15 * Math.cos(a)), -Math.cos(a) * .5] as [number, number]; })); return; }
      const perfil = Array.from({length: 17}, (_, i) => { const u = i / 16, a = u * Math.PI; return [Math.sin(a) * .38 * Math.pow(u, P.coxinha ? .5 : .9) * (P.coxinha ? 1.1 : 1), .55 - u * 1.05] as [number, number]; });
      torno(corpo, P.coxinha ? fosco(r.cor, {rugoso: .9}) : mat(r.cor, {opaco: .85, rugoso: .05}), perfil);
      if (!P.coxinha) esf(corpo, fosco('#ffffff', {opaco: .7}), .06, .1, .02, -.12, -.15, .3);
    },
    caixa() {
      if (P.skate) { const s = cap(corpo, M1, .22, 1.3); s.rotation.x = Math.PI / 2; s.scale.y = .02 * 30; s.scale.set(.44, .65, .03); s.rotation.set(Math.PI / 2, 0, 0); const rodas: ThreeNS.Mesh[] = []; for (const z of [-.42, .42]) for (const sx of [-1, 1]) { const rr = cil(corpo, fosco('#f6f2ea'), .06, .05, sx * .15, -.08, z); rr.rotation.z = Math.PI / 2; rodas.push(rr); } return; }
      if (P.queijo) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(.8, 0); s.lineTo(0, .5); s.lineTo(0, 0); const q = extrudar(corpo, M1, s, .45, .02); q.rotation.x = -Math.PI / 2; for (let i = 0; i < 6; i++) { const b = esf(corpo, fosco(r.cor2), .05 + rnd(i) * .04, .05 + rnd(i) * .04, .02, .1 + rnd(i, 1) * .5, .05 + rnd(i, 2) * .3, .23); void b; } return; }
      if (P.barra) { caixa(corpo, M1, .6, .12, 1, 0, .06, 0); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) caixa(corpo, M2, .24, .06, .2, -.14 + i * .28, .14, -.36 + j * .24); caixa(corpo, fosco('#d62828'), .62, .14, .4, 0, .06, -.32); return; }
      const lado = P.cubo ? .8 : 1;
      caixa(corpo, M1, lado, P.cubo ? .8 : .7, P.cubo ? .8 : .8, 0, 0, 0);
      if (P.dado) { for (const [x, y] of [[0, 0], [-.22, .22], [.22, -.22]]) esf(corpo, PRETO, .06, .06, .02, x, y, .405); for (const [x, z] of [[-.2, -.2], [.2, .2]]) esf(corpo, PRETO, .06, .02, .06, x, .405, z); return; }
      if (P.laco) { caixa(corpo, M2, lado + .02, .72, .14); caixa(corpo, M2, .14, .72, .82); for (const sx of [-1, 1]) { const l = toro(corpo, M2, .13, .045); l.position.set(sx * .13, .42, 0); l.rotation.set(0, sx * .5, 0); } }
      else { caixa(corpo, fosco('#b5843a'), lado + .02, .08, .25, 0, .33, 0); }
    },
    livro() { caixa(corpo, M1, .08, 1.1, .8, -.36, 0, 0); caixa(corpo, M1, .7, 1.1, .03, 0, 0, .4); caixa(corpo, M1, .7, 1.1, .03, 0, 0, -.4); caixa(corpo, fosco(r.cor2), .66, 1.05, .76, .02, 0, 0); caixa(corpo, fosco('#f6c21a', {metal: .5}), .02, .3, .6, -.32, .2, .41).rotation.x = 0; },
    moeda() {
      if (P.relogio) { const c = cil(corpo, M1, .5, .12); c.rotation.x = Math.PI / 2; const f = cil(corpo, fosco(r.cor2), .44, .02, 0, 0, .065); f.rotation.x = Math.PI / 2; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; caixa(corpo, PRETO, .02, .06, .01, Math.sin(a) * .37, Math.cos(a) * .37, .08).rotation.z = -a; } const pt = grupo(corpo, 0, 0, .085); caixa(pt, PRETO, .03, .3, .01, 0, .14, 0); const pg = grupo(corpo, 0, 0, .09); caixa(pg, fosco('#d6142a'), .015, .36, .01, 0, .17, 0); anim.push(t => { pt.rotation.z = -t / 4000; pg.rotation.z = -t / 300; }); return; }
      if (P.confete) { const c = caixa(corpo, M1, .6, .4, .02); void c; return; }
      const c = cil(corpo, P.biscoito ? fosco(r.cor, {rugoso: .9}) : mat(r.cor, {metal: .85, rugoso: .22}), .5, .08); c.rotation.x = Math.PI / 2;
      if (P.biscoito) { for (let i = 0; i < 9; i++) esf(corpo, fosco(r.cor2), .05, .05, .03, (rnd(i) - .5) * .7, (rnd(i, 1) - .5) * .7, .045); return; }
      const borda = toro(corpo, mat(r.cor2, {metal: .85, rugoso: .25}), .46, .035); void borda;
      const s = new T.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU, rr = i % 2 ? .1 : .24; if (i) s.lineTo(Math.sin(a) * rr, Math.cos(a) * rr); else s.moveTo(Math.sin(a) * rr, Math.cos(a) * rr); }
      for (const z of [-.045, .045]) { const e = extrudar(corpo, mat(r.cor2, {metal: .85, rugoso: .25}), s, .01); e.position.z = z; }
      anim.push(t => { corpo.rotation.y = t / 700; });
    },
    joia() {
      if (P.coroa) { torno(corpo, mat(r.cor, {metal: .85, rugoso: .2, lados: true}), [[.5, 0], [.5, .3], [.48, .3], [.48, .02]], 32); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; const c = cone(corpo, mat(r.cor, {metal: .85, rugoso: .2}), .1, .3, Math.sin(a) * .49, .45, Math.cos(a) * .49); void c; esf(corpo, mat(r.cor2, {rugoso: .05}), .04, .04, .04, Math.sin(a) * .49, .62, Math.cos(a) * .49); esf(corpo, mat(['#d6142a', '#2f7fd6', '#2fa04a'][k % 3], {rugoso: .05}), .05, .05, .03, Math.sin(a) * .51, .15, Math.cos(a) * .51).lookAt(new T.Vector3(Math.sin(a) * 3, .15, Math.cos(a) * 3)); } return; }
      if (P.anel) { const a = toro(corpo, mat(r.cor, {metal: .85, rugoso: .2}), .35, .06); void a; const d = malha(g(new T.OctahedronGeometry(.16)), mat(r.cor2, {opaco: .8, rugoso: .02}), corpo); d.position.y = .45; return; }
      if (P.oculos) { for (const sx of [-1, 1]) { const a = toro(corpo, M1, .22, .03); a.position.x = sx * .28; const l = cil(corpo, fosco(r.cor2, {opaco: .5}), .21, .01, sx * .28, 0, 0); l.rotation.x = Math.PI / 2; tubo(corpo, M1, [sx * .5, .05, 0], [sx * .55, .08, -.7], .025); } tubo(corpo, M1, [-.07, .05, 0], [.07, .05, 0], .025); return; }
      const d = malha(g(new T.OctahedronGeometry(.5, 0)), mat(r.cor, {opaco: .72, rugoso: .02, metal: .1, plano: true}), corpo); d.scale.y = 1.25;
      anim.push(t => { corpo.rotation.y = t / 900; });
    },
    generico() {
      // coisa nova sem forma conhecida: um objeto arredondado bem-acabado, na cor dita, com faixa e brilho
      if (P.pedra) { const geo = g(new T.IcosahedronGeometry(.5, 1)); const pos = geo.getAttribute('position'); for (let i = 0; i < pos.count; i++) { const k = .8 + acaso(Math.round(pos.getX(i) * 100 + pos.getY(i) * 1000 + pos.getZ(i) * 10000), 3) * .3; pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * .7, pos.getZ(i) * k); } geo.computeVertexNormals(); malha(geo, mat(r.cor, {plano: true, rugoso: .9}), corpo); return; }
      const forma = semente % 3;
      if (forma === 0) { const c = cap(corpo, M1, .32, 1.1); c.rotation.z = Math.PI / 2; const f = toro(corpo, M2, .33, .04); f.rotation.y = Math.PI / 2; }
      else if (forma === 1) { const geo = g(new T.BoxGeometry(.9, .7, .7, 4, 4, 4)); const pos = geo.getAttribute('position'), v = new T.Vector3(); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const n = v.clone().normalize().multiplyScalar(.45); v.lerp(n, .45); pos.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); malha(geo, M1, corpo); const f = toro(corpo, M2, .37, .035); f.rotation.x = Math.PI / 2; }
      else { torno(corpo, M1, [[0, -.45], [.35, -.42], [.45, -.1], [.4, .25], [.25, .45], [0, .5]], 28); const f = toro(corpo, M2, .44, .035); f.rotation.x = Math.PI / 2; f.position.y = -.12; }
      esf(corpo, fosco('#ffffff', {opaco: .5}), .08, .05, .02, -.18, .18, .4);
    },
  };

  /** Porções de comida num círculo de raio R (pratos e tigelas). */
  function porcoesNo(pai: ThreeNS.Object3D, porcoes: Porcao[], R: number, y0: number) {
    const lista = porcoes.length ? porcoes : [{cor: '#c98a5a', forma: 'monte' as const}], n = lista.length;
    const liq = lista.find(p => p.forma === 'liquido');
    if (liq) { const l = cil(pai, fosco(liq.cor, {rugoso: .2}), R * (n > 1 ? .85 : .95), .02, 0, y0 + .005, 0); void l; }
    const solidos = lista.filter(p => p.forma !== 'liquido'), m = solidos.length;
    solidos.forEach((q, k) => {
      const a = (k / Math.max(1, m)) * TAU + .4, d = m === 1 ? 0 : R * (m > 3 ? .52 : .45), cx = Math.sin(a) * d, cz = Math.cos(a) * d, rr = m === 1 ? R * .85 : R * (m > 3 ? .42 : .55);
      const M = fosco(q.cor, {rugoso: q.forma === 'fios' ? .45 : .7});
      switch (q.forma) {
        case 'graos': { esf(pai, M, rr * .9, rr * .45, rr * .9, cx, y0 + rr * .12, cz); for (let i = 0; i < 26; i++) { const b = rnd(i + k * 50) * TAU, rad = Math.sqrt(rnd(i + k * 50, 1)) * rr * .8, h = Math.sqrt(Math.max(0, 1 - (rad / (rr * .9)) ** 2)) * rr * .45; esf(pai, M, rr * .13, rr * .09, rr * .1, cx + Math.sin(b) * rad, y0 + rr * .12 + h, cz + Math.cos(b) * rad).rotation.y = b; } break; }
        case 'monte': esf(pai, M, rr * .85, rr * .5, rr * .85, cx, y0 + rr * .1, cz); break;
        case 'fatia': for (let i = 0; i < 3; i++) { const s = cil(pai, M, rr * .45, rr * .1, cx + (i - 1) * rr * .35, y0 + rr * .25 + i * .01, cz); s.scale.set(rr * .45, rr * .08, rr * .45); s.rotation.set(.9, a, 0); const casca = toro(pai, fosco(q.cor === '#f28a1a' ? '#e07010' : '#f6f2ea'), rr * .45, rr * .03); casca.position.copy(s.position); casca.rotation.copy(s.rotation); casca.rotateX(Math.PI / 2); } break;
        case 'folha': for (let i = 0; i < 7; i++) { const f = esf(pai, M, rr * .45, rr * .06, rr * .25, cx + (rnd(i + k * 9) - .5) * rr, y0 + rr * .1 + i * .012, cz + (rnd(i + k * 9, 1) - .5) * rr); f.rotation.set((rnd(i, 2) - .5) * .6, rnd(i, 3) * 3, (rnd(i, 4) - .5) * .6); } break;
        case 'pedaco': for (let i = 0; i < 4; i++) { const p = caixa(pai, M, rr * .45, rr * .3, rr * .4, cx + (rnd(i + k * 7) - .5) * rr * .9, y0 + rr * .18, cz + (rnd(i + k * 7, 1) - .5) * rr * .9); p.rotation.set((rnd(i, 2) - .5) * .4, rnd(i, 3) * 3, (rnd(i, 4) - .5) * .4); } break;
        case 'fios': { // ninho de macarrão: tubos curvos enrolados
          for (let i = 0; i < 16; i++) { const pts: ThreeNS.Vector3[] = []; const fase = rnd(i + k * 30) * TAU, raio = rr * (.3 + rnd(i + k * 30, 1) * .55); for (let j = 0; j <= 14; j++) { const b = fase + j / 14 * TAU * 1.4; pts.push(new T.Vector3(cx + Math.sin(b) * raio, y0 + rr * (.08 + .3 * (1 - raio / rr)) + Math.sin(j * .9 + i) * rr * .06, cz + Math.cos(b) * raio)); } malha(g(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, rr * .035, 6)), M, pai); }
          break;
        }
      }
    });
  }

  montar[r.arquetipo]();
  // normaliza: lado maior = 2, centro na origem
  raiz.updateMatrixWorld(true);
  const caixaB = new T.Box3().setFromObject(raiz), tam = caixaB.getSize(new T.Vector3()), cen = caixaB.getCenter(new T.Vector3());
  const k = 2 / Math.max(tam.x, tam.y, tam.z, 1e-3) * (P.escala ?? 1) * (P.escala ? 1 : 1);
  const interno = new T.Group(); interno.add(corpo); interno.scale.setScalar(k); interno.position.copy(cen).multiplyScalar(-k); raiz.add(interno);
  for (const f of depois) f();
  raiz.traverse(o => { if ((o as ThreeNS.Mesh).isMesh) o.frustumCulled = false; });
  return {
    raiz, largura: tam.x * k, altura: tam.y * k, profundidade: tam.z * k, saida, larguraSaida: saidaW * k, alturaSaida: saidaH * k, inclinacao, aereo,
    animar: (ms, mov, v) => { for (const a of anim) a(ms, mov, v); }, geometrias, materiais,
  };
}
