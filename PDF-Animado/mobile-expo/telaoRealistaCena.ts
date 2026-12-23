// Cena 3D do Telão REALISTA (three; roda com WebGPU no aparelho e WebGL no computador): plano da tela em z = 0 com a
// moldura (buraco transparente = janela), caixa de estúdio atrás do buraco, e o sujeito da foto como MALHA deslocada
// pela profundidade neural. O que fica atrás de z = 0 só aparece pela janela (a moldura cobre); o que vem para a frente
// passa por cima da moldura e do fundo — é o efeito "sai da tela" (3D a olho nu), com câmera fora do eixo
// (giroscópio/dedo no aparelho; balanço suave no vídeo). A animação é deformação local guiada pela profundidade
// (respiração, cabeça, mão que vem tocar a tela), salto com arco, ou fios de massa com textura da própria foto
// escorrendo por cima da moldura. Mesmo tempo = mesmo quadro (sem estado), então vídeo e tela mostram o mesmo.
import type * as ThreeNS from 'three';
import type {Three, Olho} from './telaoCena.ts';
import {OLHO_MAX} from './telaoCena.ts';
import {validarCenaRealista, texturaDaMoldura, molduraDe, colocacao, type CenaRealista} from './telaoRealista.ts';
import {base64ParaBytes} from './relevo3D.ts';
import type {Imagem} from './profundidadeImagem.ts';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const passo = (a: number, b: number, x: number) => suave((x - a) / (b - a));
const DIST = 3.2, OLHO_ESCALA = 1.8, TAU = Math.PI * 2;

/** Ponto de vista no vídeo exportado: balanço suave, como quem inclina o celular (mostra o volume e a saída da tela). */
export function olhoDoVideo(ms: number): Olho { return {x: .32 * Math.sin(ms / 8000 * TAU), y: .1 * Math.sin(ms / 4000 * TAU)}; }

export type TelaoRealista = {scene: ThreeNS.Scene; camera: ThreeNS.PerspectiveCamera; cena: CenaRealista; atualizar: (ms: number, olho?: Olho) => void; liberar: () => void;
  /** Para testes: profundidade z mínima/máxima do sujeito no último quadro e fração de vértices à frente da tela. */
  sonda: () => {zMin: number; zMax: number; frente: number}};

/** Pose do sujeito no tempo (sem estado): deslocamento, inclinação e quanto já saiu. */
export function poseRealista(animacao: CenaRealista['animacao'], ms: number, D: number) {
  const t = ((ms % D) + D) % D, p = t / D;
  if (animacao === 'pular' || animacao === 'voar') {
    const ida = passo(.1, .38, p), volta = passo(.86, 1, p), s = ida * (1 - volta);
    const arco = Math.sin(Math.PI * clamp((p - .1) / .28)) * (p < .38 ? 1 : 0) + Math.sin(Math.PI * clamp((p - .86) / .14)) * (p >= .86 ? 1 : 0);
    const flutua = animacao === 'voar' ? .05 * Math.sin(TAU * t / 1700) * s : .015 * Math.abs(Math.sin(TAU * t / 900)) * s;
    return {z: -.75 + 1.3 * s, y: (animacao === 'voar' ? .28 : .3) * arco + (animacao === 'voar' ? .06 : -.3) * s + flutua - .03 * (1 - s) * Math.sin(TAU * t / 700) ** 2,
      x: animacao === 'voar' ? .05 * Math.sin(TAU * t / 2900) * s : 0, inclina: -.32 * arco * (p < .5 ? 1 : -1), saiu: s};
  }
  const s = passo(.03, .25, p) * (1 - passo(.93, 1, p));
  return {z: -.7 + (animacao === 'escorrer' ? .74 : .78) * s, y: 0, x: 0, inclina: 0, saiu: s};
}

export function criarTelaoRealista(T: Three, cenaEntrada: CenaRealista, foto: Imagem, aspecto = 9 / 16): TelaoRealista {
  const cena = validarCenaRealista(cenaEntrada);
  if (foto.width !== cena.foto.largura || foto.height !== cena.foto.altura || foto.data.length !== foto.width * foto.height * 4) throw Error('A foto não confere com a cena realista.');
  const D = cena.duracaoMs, m = molduraDe(cena.fundo, aspecto), b = m.buraco, lugar = colocacao(cena, m);
  const scene = new T.Scene(); scene.background = new T.Color('#05080c');
  const geos: ThreeNS.BufferGeometry[] = [], mats: ThreeNS.Material[] = [], texs: ThreeNS.Texture[] = [];
  const textura = (img: Imagem) => { const t = new T.DataTexture(img.data, img.width, img.height, T.RGBAFormat); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearFilter; t.flipY = false; t.needsUpdate = true; texs.push(t); return t; };

  // ----- câmera fora do eixo (a janela z = 0 fica parada na tela; o resto ganha paralaxe) -----
  const camera = new T.PerspectiveCamera(30, aspecto, .05, 40), olho = {x: 0, y: 0};
  camera.updateProjectionMatrix = function (this: ThreeNS.PerspectiveCamera) {
    const n = this.near, ex = olho.x, ey = olho.y;
    this.projectionMatrix.makePerspective((-aspecto - ex) * n / DIST, (aspecto - ex) * n / DIST, (1 - ey) * n / DIST, (-1 - ey) * n / DIST, n, this.far, this.coordinateSystem, (this as unknown as {reversedDepth?: boolean}).reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };
  const posicionar = (o: Olho) => { olho.x = clamp(o.x, -OLHO_MAX, OLHO_MAX) * OLHO_ESCALA; olho.y = clamp(o.y, -OLHO_MAX, OLHO_MAX) * OLHO_ESCALA; camera.position.set(olho.x, olho.y, DIST); camera.rotation.set(0, 0, 0); camera.updateMatrixWorld(true); camera.updateProjectionMatrix(); };
  posicionar({x: 0, y: 0});

  // ----- plano da tela com a moldura (o buraco é transparente) -----
  const mold = texturaDaMoldura(cena.fundo, aspecto, 1280), gm = new T.PlaneGeometry(2 * aspecto, 2); geos.push(gm);
  { const uv = gm.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); } // textura de cima para baixo
  const mm = new T.MeshBasicMaterial({map: textura(mold), alphaTest: .5, toneMapped: false}); mats.push(mm);
  const plano = new T.Mesh(gm, mm); plano.renderOrder = 1; scene.add(plano);

  // ----- estúdio atrás da janela: parede do fundo e laterais na cor do fundo da foto, com luz -----
  const cf = new T.Color(cena.corFundo), fundoZ = -1.1;
  const caixa = new T.BufferGeometry(), pos: number[] = [], cor: number[] = [];
  const quad = (a: number[], bb: number[], c: number[], d: number[], ka: number, kb: number, kc: number, kd: number) => {
    for (const [p, k] of [[a, ka], [bb, kb], [c, kc], [a, ka], [c, kc], [d, kd]] as [number[], number][]) { pos.push(...p); cor.push(cf.r * k, cf.g * k, cf.b * k); }
  };
  const {x0, x1, y0, y1} = b;
  quad([x0, y0, fundoZ], [x1, y0, fundoZ], [x1, y1, fundoZ], [x0, y1, fundoZ], .82, .82, 1.02, 1.02); // fundo
  quad([x0, y0, 0], [x1, y0, 0], [x1, y0, fundoZ], [x0, y0, fundoZ], .78, .78, .84, .84); // chão
  quad([x0, y1, fundoZ], [x1, y1, fundoZ], [x1, y1, 0], [x0, y1, 0], .95, .95, .9, .9); // teto
  quad([x0, y0, 0], [x0, y0, fundoZ], [x0, y1, fundoZ], [x0, y1, 0], .7, .78, .9, .8); // esquerda
  quad([x1, y0, fundoZ], [x1, y0, 0], [x1, y1, 0], [x1, y1, fundoZ], .78, .7, .8, .9); // direita
  caixa.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); caixa.setAttribute('color', new T.Float32BufferAttribute(cor, 3)); geos.push(caixa);
  const mc = new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false}); mats.push(mc);
  scene.add(new T.Mesh(caixa, mc));

  // ----- sujeito: malha deslocada pela profundidade -----
  const C = cena.profundidade.columns, R = cena.profundidade.rows, prof = base64ParaBytes(cena.profundidade.samples), n = C * R;
  const dn = new Float32Array(n); for (let i = 0; i < n; i++) dn[i] = prof[i] / 255;
  const posicoes = new Float32Array(n * 3), uvs = new Float32Array(n * 2);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const k = j * C + i; uvs[2 * k] = (i + .5) / C; uvs[2 * k + 1] = (j + .5) / R; }
  // a borda do sujeito vem da textura (alfa); na grade, cada vértice de fora copia a profundidade do vizinho de dentro mais perto
  const dv = new Float32Array(dn), fora = (k: number) => prof[k] === 0;
  for (let volta = 0; volta < 3; volta++) for (let k = 0; k < n; k++) if (fora(k) && dv[k] === 0) {
    const i = k % C, j = (k - i) / C; let s = 0, c = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + di, J = j + dj; if (I >= 0 && J >= 0 && I < C && J < R && dv[J * C + I] > 0) { s += dv[J * C + I]; c++; } }
    if (c) dv[k] = s / c;
  }
  // degraus de profundidade (mão na frente do rosto): o que está perto encolhe 2 células (mínimo na vizinhança) e depois
  // suaviza bem (o relevo fica nas formas grandes, sem cristas finas que engordam dedos e fios); a transição cai DENTRO do objeto da frente, então a malha dobra com a textura dele em vez de esticar o fundo
  for (let volta = 0; volta < 2; volta++) {
    const src = Float32Array.from(dv);
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { let mn = src[j * C + i]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const I = i + di, J = j + dj; if (I >= 0 && J >= 0 && I < C && J < R && src[J * C + I] > 0) mn = Math.min(mn, src[J * C + I]); } dv[j * C + i] = mn; }
  }
  for (let volta = 0; volta < 7; volta++) {
    const src = Float32Array.from(dv);
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { let sm = 0, c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const I = i + di, J = j + dj; if (I >= 0 && J >= 0 && I < C && J < R) { sm += src[J * C + I]; c++; } } dv[j * C + i] = sm / c; }
  }
  const idx: number[] = [];
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < C - 1; i++) {
    const a = j * C + i, bq = a + 1, c = a + C, d = c + 1, q = [a, bq, c, d];
    if (q.every(fora)) continue; // longe do sujeito
    idx.push(a, c, bq, bq, c, d);
  }
  const gs = new T.BufferGeometry(); gs.setAttribute('position', new T.BufferAttribute(posicoes, 3)); gs.setAttribute('uv', new T.BufferAttribute(uvs, 2)); gs.setIndex(idx); geos.push(gs);
  const tf = textura(foto), ms = new T.MeshBasicMaterial({map: tf, alphaTest: .5, side: T.FrontSide, toneMapped: false}); mats.push(ms);
  const sujeito = new T.Mesh(gs, ms); sujeito.frustumCulled = false; sujeito.renderOrder = 2; scene.add(sujeito);
  // ----- fios de massa (escorrer): tiras com a textura da própria foto, penduradas na borda da frente -----
  type Fio = {u: number; v0: number; x: number; comp: number; larg: number; fase: number; atraso: number};
  const fios: Fio[] = [], SEG = 18;
  let gf: ThreeNS.BufferGeometry | null = null, pf: Float32Array | null = null;
  if (cena.animacao === 'escorrer') {
    // ponto de partida: base do sujeito em colunas do meio (onde há sujeito)
    let semente = 9; const acaso = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    const NF = 24;
    for (let f = 0; f < NF; f++) {
      const u = .2 + .6 * (f + acaso() * .9) / NF;
      fios.push({u, v0: .5 + acaso() * .14, x: 0, comp: .45 + acaso() * .75, larg: .011 + acaso() * .007, fase: acaso() * TAU, atraso: acaso() * 1800});
    }
    pf = new Float32Array(fios.length * SEG * 2 * 3); const uf = new Float32Array(fios.length * SEG * 2 * 2), ix: number[] = [];
    fios.forEach((fi, f) => { for (let s = 0; s < SEG; s++) { const o = (f * SEG + s) * 2; for (const lado of [0, 1]) { uf[(o + lado) * 2] = fi.u + (lado - .5) * .004; uf[(o + lado) * 2 + 1] = fi.v0 + .06 * s / (SEG - 1); } if (s < SEG - 1) ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } });
    gf = new T.BufferGeometry(); gf.setAttribute('position', new T.BufferAttribute(pf, 3)); gf.setAttribute('uv', new T.BufferAttribute(uf, 2)); gf.setIndex(ix); geos.push(gf);
    // a textura do fio é a da massa (opaca: sem alfa da borda)
    const mf = new T.MeshBasicMaterial({map: tf, side: T.DoubleSide, toneMapped: false}); mats.push(mf);
    const mfios = new T.Mesh(gf, mf); mfios.frustumCulled = false; mfios.renderOrder = 2; scene.add(mfios);
  }

  let ultimo = {zMin: 0, zMax: 0, frente: 0};
  function atualizar(msTotal: number, o: Olho = {x: 0, y: 0}) {
    posicionar(o);
    const t = ((msTotal % D) + D) % D, pose = poseRealista(cena.animacao, t, D), rel = lugar.relevo;
    const cy = lugar.y0 + lugar.h * .5, ci = Math.cos(pose.inclina), si = Math.sin(pose.inclina);
    const resp = Math.sin(TAU * t / 3200), cab = Math.sin(TAU * t / 3800), toque = .5 - .5 * Math.cos(TAU * t / 2000);
    let zMin = Infinity, zMax = -Infinity, frente = 0, dentro = 0;
    for (let k = 0; k < n; k++) {
      const u = uvs[2 * k], v = uvs[2 * k + 1], yn = 1 - v, d = dv[k];
      let x = lugar.x0 + u * lugar.w, y = lugar.y0 + yn * lugar.h, z = (d - .5) * rel;
      if (cena.animacao === 'vivo') {
        z -= .38 * (1 - passo(.04, .26, yn)); // a parte de baixo (corte da foto) fica presa dentro da moldura
        const perto = passo(.68, 1, d), alto = passo(.5, 1, yn);
        y = lugar.y0 + (y - lugar.y0) * (1 + .009 * resp);
        x += .014 * alto * cab + .012 * perto * Math.sin(TAU * t / 2000);
        z += .05 * perto * toque + .012 * alto * cab;
        y += .01 * perto * Math.sin(TAU * t / 1000) * toque;
      } else if (cena.animacao === 'escorrer') {
        z += .1 * passo(.4, 0, yn) * pose.saiu; // a borda da frente do prato avança um pouco mais
      }
      // inclinação (salto) em torno do centro do sujeito
      if (pose.inclina) { const yy = y - cy, zz = z; y = cy + yy * ci - zz * si; z = yy * si + zz * ci; }
      x += pose.x; y += pose.y; z += pose.z;
      posicoes[3 * k] = x; posicoes[3 * k + 1] = y; posicoes[3 * k + 2] = z;
      if (!fora(k)) { dentro++; if (z > zMax) zMax = z; if (z < zMin) zMin = z; if (z > 0) frente++; }
    }
    gs.attributes.position.needsUpdate = true;
    if (gf && pf) {
      fios.forEach((fi, f) => {
        const cresce = passo(1200 + fi.atraso, 5200 + fi.atraso, t) * (1 - passo(7200, 7900, t));
        // sai da massa, passa por cima da borda da frente do prato (vem para a frente) e cai pendurado
        const L = fi.comp * cresce, x0f = lugar.x0 + fi.u * lugar.w + pose.x, y0f = lugar.y0 + lugar.h * .42 + pose.y, z0f = pose.z + .14;
        for (let s = 0; s < SEG; s++) {
          const q = s / (SEG - 1), balanco = .025 * q * q * Math.sin(TAU * t / 1900 + fi.fase);
          const x = x0f + balanco + .03 * (fi.u - .5) * q + .01 * q * Math.sin(q * 9 + fi.fase), y = y0f - .03 * passo(0, .15, q * L / .2) - L * q, z = z0f + .18 * passo(0, .25, q * Math.max(L, .01) / .25), o = (f * SEG + s) * 2;
          for (const lado of [0, 1]) { const w = fi.larg * (1 - .35 * q) * (lado ? .5 : -.5); pf![(o + lado) * 3] = x + w; pf![(o + lado) * 3 + 1] = y; pf![(o + lado) * 3 + 2] = z; }
        }
      });
      gf.attributes.position.needsUpdate = true;
    }
    ultimo = {zMin, zMax, frente: dentro ? frente / dentro : 0};
  }
  atualizar(0);
  return {
    scene, camera, cena, atualizar, sonda: () => ultimo,
    liberar() { for (const g of geos) g.dispose(); for (const x of mats) x.dispose(); for (const x of texs) x.dispose(); },
  };
}
