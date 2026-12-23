// "Criar meu Telão 3D": a cena 3D a olho nu montada com os elementos que a PESSOA criou (descrição ou galeria).
// Usa a mesma caixa anamórfica do Telão 3D (telaoCena.ts: caixa atrás da tela, moldura no plano da tela,
// palco que sai da tela, câmera fora do eixo + giroscópio) e põe cada elemento como objeto 3D em relevo
// (imagem recortada + profundidade neural, peça sólida) ou como fios flexíveis com física de corda
// (macarrão, cordas, mel...). Os movimentos são procedurais e vêm na direção de quem olha, passando da moldura.
// Mesmo tempo = mesmo quadro (os fios são simulados em passos fixos a partir do zero), então o vídeo exportado,
// a camada do Animar e o leitor do PDF mostram a mesma coisa. Roda no aparelho (three/webgpu) e no computador.
import type * as ThreeNS from 'three';
import {criarTelao, acaso, chaves, type Three, type Olho} from './telaoCena.ts';
import {malhaDeRelevo} from './relevo3D.ts';
import {construirModelo, type Modelo} from './telaoModeloCena.ts';
import {validarCenaCriada, type CenaCriada, type ElementoCriado} from './telaoCriado.ts';
import type {Imagem} from './profundidadeImagem.ts';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const PALCO = 1.15; // o palco sai da tela até z = 1,15 (igual ao telaoCena.ts)

export type TelaoCriado = {
  scene: ThreeNS.Scene; camera: ThreeNS.PerspectiveCamera; cena: CenaCriada;
  atualizar: (ms: number, olho?: Olho) => void; liberar: () => void;
  /** Para testes: posição de cada objeto visível (por elemento) e pontas dos fios. */
  sondas: () => Record<string, ThreeNS.Vector3[]>;
};

/** Tamanho (lado maior, em meias-alturas da tela) de cada elemento conforme o papel dele na cena. */
export function tamanhoDoElemento(e: ElementoCriado, ehBase: boolean, largura: number) {
  const modelo = e.forma === 'modelo';
  if (ehBase) return modelo ? Math.min(.92, largura * 1.9) : Math.min(1.05, largura * 1.95);
  if (e.movimento === 'chover') return modelo ? 0.2 : 0.15;
  if (e.quantidade > 1) return e.quantidade > 10 ? (modelo ? .2 : 0.16) : e.quantidade <= 4 ? (modelo ? .5 : .3) : 0.22;
  if (e.movimento === 'explodir') return 0.55;
  if (modelo && e.movimento === 'voar' && e.modelo && ['aviao', 'aviao_papel', 'ave', 'helicoptero', 'disco', 'inseto'].includes(e.modelo.arquetipo)) return 1;
  return modelo ? 0.78 : 0.62;
}

type Instancia = {malha: ThreeNS.Object3D; fantasmas: ThreeNS.Mesh[]; sombra: ThreeNS.Mesh; matSombra: ThreeNS.MeshBasicMaterial};
/** Movimentos em que o modelo 3D vira para onde vai (patas para a frente, bico/nariz na direção do voo). */
const COM_RUMO = new Set(['aproximar', 'voar', 'nadar', 'quicar', 'pular']);

export function criarTelaoCriado(T: Three, cenaEntrada: CenaCriada, folha: Imagem, aspecto = 9 / 16, opcoes: {sombras?: boolean; detalhe?: number} = {}): TelaoCriado {
  const cena = validarCenaCriada(cenaEntrada);
  if (folha.width !== cena.atlas.largura || folha.height !== cena.atlas.altura || folha.data.length !== folha.width * folha.height * 4) throw Error('A folha de imagens não confere com a cena.');
  const base = criarTelao(T, 'gato', aspecto, {sombras: opcoes.sombras, detalhe: 8, semPersonagem: true});
  const {scene, camera, janela} = base, B = janela.base, Wj = janela.x, Tp = janela.topo, F = janela.fundo;
  const sombras = opcoes.sombras !== false, D = cena.duracaoMs;
  const geometrias: ThreeNS.BufferGeometry[] = [], materiais: ThreeNS.Material[] = [], texturas: ThreeNS.Texture[] = [];
  const grupo = new T.Group(); grupo.name = 'criado'; scene.add(grupo);

  const tex = new T.DataTexture(folha.data, folha.width, folha.height, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace; tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter; tex.flipY = false; tex.needsUpdate = true; texturas.push(tex);
  // sombra macia (gradiente radial) para o contato com o chão, mesmo quando o objeto está voando
  const S = 64, sd = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = Math.hypot(x - S / 2 + .5, y - S / 2 + .5) / (S / 2); sd.set([0, 0, 0, Math.round(255 * clamp(1 - r) ** 1.6)], (y * S + x) * 4); }
  const texSombra = new T.DataTexture(sd, S, S, T.RGBAFormat); texSombra.needsUpdate = true; texSombra.magFilter = T.LinearFilter; texSombra.minFilter = T.LinearFilter; texturas.push(texSombra);
  const discoSombra = new T.PlaneGeometry(1, 1); geometrias.push(discoSombra);

  const ancorados = new Set(cena.elementos.map(e => e.ancora).filter(Boolean) as string[]);
  /** Centro de cada base e, se o modelo tiver, a região de onde as coisas saem (tela do celular, boca do vulcão). */
  const centros = new Map<string, {x: number; y: number; z: number; w: number; h: number; saida?: {x: number; y: number; z: number; w: number; h: number}}>();
  const animadores: ((ms: number) => void)[] = [], sondas: Record<string, () => ThreeNS.Vector3[]> = {};

  // ---------- elemento em relevo (peça 3D sólida feita da imagem + profundidade) ----------
  function geometriaRelevo(e: ElementoCriado, forca: number) {
    const a = e.atlas!, asp = a.w / a.h;
    const m = malhaDeRelevo({...e.profundidade!, strength: forca, cutout: .1, solid: true}, asp);
    const uv = new Float32Array(m.uvs.length);
    for (let i = 0; i < m.uvs.length; i += 2) { uv[i] = (a.x + m.uvs[i] * a.w) / cena.atlas.largura; uv[i + 1] = (a.y + (1 - m.uvs[i + 1]) * a.h) / cena.atlas.altura; }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(m.positions, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(m.indices, 1));
    g.computeVertexNormals(); g.computeBoundingBox(); geometrias.push(g);
    return {g, w: asp >= 1 ? 2 : 2 * asp, h: asp >= 1 ? 2 / asp : 2};
  }
  function instancias(e: ElementoCriado, g: ThreeNS.BufferGeometry, n: number, comRastro: boolean): Instancia[] {
    const mat = new T.MeshStandardMaterial({map: tex, alphaTest: .45, roughness: .55, metalness: 0}); materiais.push(mat);
    const matsRastro = comRastro ? [.34, .2, .1].map(o => { const x = new T.MeshBasicMaterial({map: tex, transparent: true, opacity: o, depthWrite: false, alphaTest: .05}); materiais.push(x); return x; }) : [];
    return Array.from({length: n}, () => {
      const malha = new T.Mesh(g, mat); malha.castShadow = sombras; malha.frustumCulled = false; grupo.add(malha);
      const fantasmas = matsRastro.map(x => { const f = new T.Mesh(g, x); f.frustumCulled = false; f.visible = false; grupo.add(f); return f; });
      return {malha, fantasmas, ...novaSombra()};
    });
  }
  function novaSombra() {
    const matSombra = new T.MeshBasicMaterial({map: texSombra, transparent: true, depthWrite: false, opacity: 0}); materiais.push(matSombra);
    const sombra = new T.Mesh(discoSombra, matSombra); sombra.rotation.x = -Math.PI / 2; sombra.renderOrder = 1; grupo.add(sombra);
    return {sombra, matSombra};
  }
  /** Sombra no chão (caixa + palco), mais fraca e maior quanto mais alto o objeto estiver. */
  function poeSombra(k: Instancia, tam: number) {
    const p = k.malha.position, alto = Math.max(0, p.y - B), noChao = p.z <= PALCO && p.z >= F && k.malha.visible;
    k.sombra.visible = noChao; if (!noChao) return;
    k.sombra.position.set(p.x, B + .003, p.z); const s = tam * (.9 + alto * .8) * k.malha.scale.x / Math.max(1e-6, k.malha.userData.escala ?? 1);
    k.sombra.scale.set(s, s * .55, 1); k.matSombra.opacity = .42 * clamp(1 - alto / 1.3);
  }

  const tempoLaco = (ms: number) => { const t = ms % D; return t < 0 ? t + D : t; };

  for (const e of cena.elementos) {
    const ehBase = ancorados.has(e.id) || (e.movimento === 'parado' && cena.elementos.length > 1 && cena.elementos[0].id === e.id);
    if (e.forma === 'fio') { montarFios(e); continue; }
    const lado = tamanhoDoElemento(e, ehBase, Wj), esc = lado / 2;
    const n = e.movimento === 'explodir' ? Math.max(12, e.quantidade) + 1 : e.quantidade;
    let largura: number, altura: number, lista: Instancia[], modelos: Modelo[] = [];
    if (e.forma === 'modelo') {
      // modelo 3D procedural (receita da descrição): partes articuladas, sem imagem
      modelos = Array.from({length: n}, (_, i) => construirModelo(T, e.modelo!, i + 1, sombras));
      for (const md of modelos) { geometrias.push(...md.geometrias); materiais.push(...md.materiais); md.raiz.traverse(o => { o.castShadow = sombras && (o as ThreeNS.Mesh).isMesh; }); grupo.add(md.raiz); }
      lista = modelos.map(md => ({malha: md.raiz, fantasmas: [], ...novaSombra()}));
      largura = modelos[0].largura * esc; altura = (modelos[0].inclinacao ? modelos[0].altura * Math.cos(modelos[0].inclinacao) + modelos[0].profundidade * Math.sin(modelos[0].inclinacao) : modelos[0].altura) * esc;
    } else {
      const forca = e.quantidade > 1 ? .28 : ehBase ? .32 : .4;
      const {g, w, h} = geometriaRelevo(e, forca);
      largura = w * esc; altura = h * esc;
      lista = instancias(e, g, n, e.movimento === 'voar' || e.movimento === 'aproximar');
    }
    for (const k of lista) { k.malha.userData.escala = esc; k.malha.scale.setScalar(esc); }
    const elev = modelos.length ? .004 : .06;
    // posição de descanso do elemento (bases ficam logo atrás da tela, para o que sai delas cruzar a moldura)
    const zBase = ehBase ? -.26 : modelos.length && cena.elementos.length === 1 ? -.3 : -.9;
    centros.set(e.id, {x: 0, y: B + altura / 2, z: zBase, w: largura, h: altura});
    const semente = e.id.length * 13 + e.nome.length;
    const r = (i: number, s: number) => acaso(i, semente + s);
    const pose = (k: Instancia, t: number, i: number): void => {
      const m = k.malha; m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(esc);
      const u = t / D;
      switch (e.movimento) {
        case 'parado': { m.position.set(0, B + altura * (modelos.length ? .5 : .48), zBase); m.rotation.set(modelos.length ? 0 : -.28, Math.sin(t / 1600) * (modelos.length ? (ehBase ? 0 : .6) : .22), 0); break; }
        case 'aproximar': {
          const atraso = i * 650, tt = (t - atraso + D) % D;
          const z = chaves(tt, [[0, -2.1], [800, -2.1], [3600, 1.05], [6400, 1.05], [9200, -2.1], [10000, -2.1]]);
          const x = (i - (n - 1) / 2) * .28 + (modelos.length ? Math.sin((z + 2.1) / 3.15 * Math.PI * 1.5) * .3 : Math.sin(tt / 900) * .04);
          m.position.set(x, B + altura * .5 + elev + Math.abs(Math.sin(tt / 380)) * .02, z);
          m.rotation.set(-.08, Math.sin(tt / 1300) * .35, Math.sin(tt / 700) * .05); break;
        }
        case 'voar': {
          const fase = r(i, 1) * Math.PI * 2, vel = 2 * Math.PI / (5000 + r(i, 2) * 2500) * (r(i, 3) < .5 ? 1 : -1), a = t * vel + fase;
          const raio = .3 + r(i, 4) * .22;
          const frente = clamp(Math.cos(a)), lado = r(i, 7) < .5 ? -1 : 1; // na frente da tela a órbita abre para os lados e passa da moldura
          m.position.set(Math.sin(a + .9 * lado) * raio * (1 + .7 * frente), .02 + Math.sin(2 * a + fase) * .26 * (1 + .5 * frente) + (r(i, 5) - .5) * .25, -.45 + Math.cos(a) * (1.05 + r(i, 6) * .35));
          m.rotation.set(Math.sin(a * 1.7) * .3, Math.sin(a) * .55, a * 1.2); break; // gira de frente (o relevo nunca fica de perfil)
        }
        case 'quicar': {
          const atraso = r(i, 1) * D, tt = (t + atraso) % D, v = tt / D, quiques = 5;
          const ida = v < .5 ? v * 2 : (1 - v) * 2, z = -2 + ida * 3, fq = (v * quiques * 2) % 1;
          const y = B + altura * .5 + Math.sin(fq * Math.PI) * (.55 - .2 * ida);
          m.position.set((i - (n - 1) / 2) * .22 + Math.sin(v * 6) * .08, y, z);
          const amasso = fq < .08 || fq > .92 ? .8 : 1; m.scale.set(esc / Math.sqrt(amasso), esc * amasso, esc); m.rotation.set(0, v * 8, 0); break;
        }
        case 'pular': {
          // pula vindo de dentro da caixa para fora da tela, fica pulando na frente e volta (em fila, um atrás do outro)
          const per = 900 + r(i, 1) * 250, fq = ((t + r(i, 2) * per) % per) / per, tt = (t - i * 420 + D) % D;
          const z = chaves(tt, [[0, -1.9], [600, -1.9], [4300, .95 - (i % 3) * .12], [6700, .95 - (i % 3) * .12], [9400, -1.9], [10000, -1.9]]);
          const x0 = (i - (n - 1) / 2) * Math.min(.36, 1.2 * Wj / Math.max(1, n)); // abrem um pouco ao chegar perto (passam das bordas)
          m.position.set(x0 * (1 + (z + 1.9) * .1) + (n === 1 ? Math.sin((z + 1.9) * 1.3) * .25 : 0), B + altura * .5 + Math.sin(fq * Math.PI) * .42 + elev, z);
          m.rotation.set(0, Math.sin(t / 900 + i) * .5, Math.sin(fq * Math.PI * 2) * .15); break;
        }
        case 'nadar': {
          // nada em zigue-zague de dentro da caixa até passar da tela, dá a volta e retorna
          const tt = (t - i * 700 + D) % D;
          const z = chaves(tt, [[0, -2.1], [500, -2.1], [4200, 1.0], [6400, 1.0], [9300, -2.1], [10000, -2.1]]);
          m.position.set((i - (n - 1) / 2) * .3 + Math.sin(tt / 650) * .16, -.02 + Math.sin(tt / 1100 + i) * .12, z);
          m.rotation.set(0, Math.sin(tt / 650) * .3, 0); break;
        }
        case 'girar': {
          const a = i / n * Math.PI * 2 + t / 2600, raio = n > 1 ? .32 : 0;
          m.position.set(Math.sin(a) * raio, -.02 + Math.sin(t / 1100 + i) * .06, .35 + Math.cos(a) * raio * .9);
          m.rotation.set(Math.sin(t / 1900) * .25, t / 1000 * Math.PI * .8 + i, 0); break;
        }
        case 'cair': {
          const per = 2600 + r(i, 1) * 900, fq = ((t + r(i, 2) * per) % per) / per, zz = .05 + r(i, 3) * .85;
          const y = 1.55 - suave(fq / .75) * (1.55 - (B + altura * .5)) ;
          m.position.set((r(i, 4) - .5) * 1.3 * Wj * 2, fq < .75 ? y : B + altura * .5, zz);
          m.rotation.set(Math.sin(fq * 5 + i) * .5, Math.sin(fq * 3 + i) * .6, fq * 6 + i); m.visible = fq < .95; break;
        }
        case 'chover': {
          const per = 1800 + r(i, 1) * 1400, fq = ((t + r(i, 2) * per) % per) / per, zz = -1.9 + r(i, 3) * 3.1;
          m.position.set((r(i, 4) - .5) * 2.2 * Wj * (1 + clamp(zz) * .8), 1.6 - fq * (1.6 - B + .1), zz);
          m.rotation.set(Math.sin(t / 400 * (r(i, 5) + .3)) * .55, Math.sin(t / 500 * (r(i, 6) + .2)) * .6, t / 300 * (r(i, 5) - .5)); m.visible = m.position.y > B - .02; break;
        }
        case 'explodir': {
          // 0–2,5 s inteiro tremendo; 2,5 s estoura em pedaços que vêm para fora; 7,5–9,5 s voltam; 9,5 s inteiro de novo
          const inteiro = i === 0, estouro = 2500, volta = 7500, junta = 9500;
          if (inteiro) { m.visible = t < estouro || t >= junta; m.position.set(Math.sin(t / 30) * .012 * (t / estouro), B + altura * .5 + .05, -.5); m.rotation.set(-.1, Math.sin(t / 1500) * .2, 0); break; }
          const vida = t < estouro ? 0 : t < volta ? (t - estouro) / 1000 : Math.max(0, (junta - t) / (junta - volta)) * (volta - estouro) / 1000;
          m.visible = t >= estouro && t < junta;
          const dir = new T.Vector3(r(i, 1) - .5, r(i, 2) * .9 + .2, .6 + r(i, 3)).normalize(), v0 = 1.1 + r(i, 4) * .9;
          const tempo = Math.min(vida, 3.2), arr = Math.exp(-tempo * .6);
          m.position.set(dir.x * v0 * (1 - arr) / .6, Math.max(B + .05, B + altura * .5 + .05 + dir.y * v0 * (1 - arr) / .6 - .25 * tempo * tempo), -.5 + dir.z * v0 * (1 - arr) / .6);
          m.scale.setScalar(esc * .42); m.rotation.set(Math.sin(tempo * r(i, 5) * 6) * .5, Math.sin(tempo * r(i, 6) * 5) * .6, tempo * 3 * (r(i, 7) - .5)); break;
        }
        case 'escorrer': {
          // objeto que não é mole: pinga em gotas do tamanho dele, caindo da base (ou do alto) para fora da tela
          const per = 2200 + r(i, 1) * 800, fq = ((t + r(i, 2) * per) % per) / per, b0 = e.ancora ? centros.get(e.ancora) : undefined, b = b0?.saida ?? b0;
          const x0 = b ? b.x + (r(i, 3) - .5) * b.w * .7 : (r(i, 3) - .5) * 1.6 * Wj, y0 = b ? b.y + b.h * (b0?.saida ? (r(i, 8) - .5) * .7 : .2) : Tp - .05, z0 = b ? b.z + (b0?.saida ? .03 : .15) : -.2;
          const zz = z0 + fq * 1.3, y = y0 - fq * fq * 2.6;
          m.position.set(x0, Math.max(y, zz <= PALCO ? B + altura * .5 : -3), zz); m.scale.set(esc * (1 - fq * .2), esc * (1 + fq * .5), esc); m.visible = fq < .97; break;
        }
      }
    };
    animadores.push(ms => {
      const t = tempoLaco(ms);
      lista.forEach((k, i) => {
        pose(k, t, i);
        const md = modelos[i];
        if (md) {
          // o modelo 3D olha para onde vai: rumo pela posição um pouco antes e um pouco depois (sem estado: mesmo tempo = mesmo quadro)
          let vel = 0;
          if (COM_RUMO.has(e.movimento)) {
            pose(k, (t - 120 + D) % D, i); const a = k.malha.position.clone(); pose(k, (t + 120) % D, i); const b = k.malha.position.clone(); pose(k, t, i);
            const vx = b.x - a.x, vy = b.y - a.y, vz = b.z - a.z, h = Math.hypot(vx, vz); vel = h;
            // parado na frente: gira devagar para mostrar o volume (3/4), em vez de ficar chapado de frente
            const w = md.inclinacao ? 0 : suave(h / .07), rumo = w * Math.atan2(vx + .002, vz) + (1 - w) * Math.sin(t / 1300 + i) * (md.inclinacao ? .35 : .65), passo = md.aereo ? -Math.atan2(vy, Math.max(h, .02)) * .55 * w : 0;
            k.malha.rotation.set(passo + md.inclinacao, rumo, e.movimento === 'voar' ? -Math.sin(t / 900 + i) * .25 : 0, 'YXZ');
          } else if (e.movimento === 'parado') { k.malha.rotation.set(md.inclinacao, k.malha.rotation.y, 0, 'YXZ'); }
          md.animar(t, e.movimento, vel);
        }
        // rastro: o mesmo objeto alguns instantes antes, cada vez mais transparente
        k.fantasmas.forEach((f, j) => { const p0 = k.malha.position.clone(), r0 = k.malha.rotation.clone(), s0 = k.malha.scale.clone(), v0 = k.malha.visible; pose(k, (t - (j + 1) * 55 + D) % D, i); f.position.copy(k.malha.position); f.rotation.copy(k.malha.rotation); f.scale.copy(k.malha.scale); f.visible = k.malha.visible && k.malha.position.z > -.6; k.malha.position.copy(p0); k.malha.rotation.copy(r0); k.malha.scale.copy(s0); k.malha.visible = v0; });
        poeSombra(k, largura);
      });
      if (ehBase) {
        const c = centros.get(e.id)!, p = lista[0].malha.position; c.x = p.x; c.y = p.y; c.z = p.z;
        const sd = modelos[0]?.saida;
        if (sd) { lista[0].malha.updateMatrixWorld(true); const q = sd.getWorldPosition(new T.Vector3()); c.saida = {x: q.x, y: q.y, z: q.z, w: modelos[0].larguraSaida * esc, h: modelos[0].alturaSaida * esc}; }
      }
    });
    sondas[e.id] = () => lista.filter(k => k.malha.visible).map(k => k.malha.position.clone());
  }

  // ---------- fios (macarrão, corda, mel...): tubos com física simples de corda (Verlet, passos fixos) ----------
  function montarFios(e: ElementoCriado) {
    const N = Math.max(4, Math.min(28, e.quantidade)), P = 30, ANEIS = 7;
    const cor = new T.Color(e.cor), claro = cor.clone().lerp(new T.Color('#ffffff'), .12);
    const raio = /macarr|espaguet|talharim|miojo|lamen|fio|linha|cabelo/i.test(e.nome) ? .0105 : .026;
    const mats = [cor, claro].map(c => { const m = new T.MeshStandardMaterial({color: c, roughness: .42, metalness: 0, emissive: c, emissiveIntensity: .22}); materiais.push(m); return m; });
    type Fio = {pos: Float32Array; ant: Float32Array; geo: ThreeNS.BufferGeometry; malha: ThreeNS.Mesh; ax: number; ay: number; az: number; vento: number; comp: number; atraso: number};
    const fios: Fio[] = [];
    const indices: number[] = [];
    for (let p = 0; p < P - 1; p++) for (let a = 0; a < ANEIS; a++) { const i0 = p * ANEIS + a, i1 = p * ANEIS + (a + 1) % ANEIS, j0 = i0 + ANEIS, j1 = i1 + ANEIS; indices.push(i0, j0, i1, i1, j0, j1); }
    const semente = e.nome.length * 7 + 3;
    for (let k = 0; k < N; k++) {
      const geo = new T.BufferGeometry(); geometrias.push(geo);
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(P * ANEIS * 3), 3));
      geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(P * ANEIS * 3), 3));
      geo.setIndex(indices);
      const malha = new T.Mesh(geo, mats[k % 2]); malha.castShadow = sombras; malha.frustumCulled = false; grupo.add(malha);
      fios.push({pos: new Float32Array(P * 3), ant: new Float32Array(P * 3), geo, malha, ax: 0, ay: 0, az: 0, vento: .5 + acaso(k, semente) * .9, comp: 1.55 + acaso(k, semente + 1) * .9, atraso: acaso(k, semente + 2) * 1600});
    }
    let tSim = -1;
    const dt = 1 / 90, G = -3.4;
    const ancoraDe = (f: Fio, k: number) => {
      const b0 = e.ancora ? centros.get(e.ancora) : undefined, sd = b0?.saida;
      if (sd) { f.ax = sd.x + (acaso(k, semente + 3) - .5) * sd.w * .85; f.ay = sd.y + (acaso(k, semente + 4) - .5) * sd.h * .8; f.az = sd.z + .01 + acaso(k, semente + 5) * .02; return; }
      const b = b0;
      if (b) { f.ax = b.x + (acaso(k, semente + 3) - .5) * b.w * .62; f.ay = b.y + b.h * (.05 + acaso(k, semente + 4) * .18); f.az = b.z + .12 + acaso(k, semente + 5) * .06; }
      else { f.ax = (acaso(k, semente + 3) - .5) * 1.7 * Wj; f.ay = Tp - .03; f.az = -.35; }
    };
    /** Comprimento do fio no instante t: sai devagar (0–6 s), fica balançando e volta para dentro no fim do laço. */
    const compEm = (f: Fio, t: number) => f.comp * suave((t - f.atraso) / 4200) * (1 - suave((t - 8400) / 1500)) + .04;
    const reiniciar = () => {
      fios.forEach((f, k) => { ancoraDe(f, k); for (let p = 0; p < P; p++) { f.pos.set([f.ax, f.ay, f.az + p * .002], p * 3); f.ant.set([f.ax, f.ay, f.az + p * .002], p * 3); } });
      tSim = 0;
    };
    const passo = (t: number) => {
      fios.forEach((f, k) => {
        ancoraDe(f, k);
        const L = compEm(f, t) / (P - 1), q = f.pos, o = f.ant;
        const ventoZ = f.vento * (2.4 + .6 * Math.sin(t / 700 + k)), ventoX = Math.sin(t / 900 + k * 1.7) * .35;
        for (let p = 1; p < P; p++) {
          const i = p * 3; const vx = (q[i] - o[i]) * .985, vy = (q[i + 1] - o[i + 1]) * .985, vz = (q[i + 2] - o[i + 2]) * .985;
          o[i] = q[i]; o[i + 1] = q[i + 1]; o[i + 2] = q[i + 2];
          q[i] += vx + ventoX * dt * dt; q[i + 1] += vy + G * dt * dt; q[i + 2] += vz + ventoZ * dt * dt;
        }
        for (let it = 0; it < 10; it++) {
          q[0] = f.ax; q[1] = f.ay; q[2] = f.az;
          for (let p = 0; p < P - 1; p++) {
            const a = p * 3, b = a + 3, dx = q[b] - q[a], dy = q[b + 1] - q[a + 1], dz = q[b + 2] - q[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9, c = (d - L) / d;
            const wa = p === 0 ? 0 : .5, wb = p === 0 ? 1 : .5;
            q[a] += dx * c * wa; q[a + 1] += dy * c * wa; q[a + 2] += dz * c * wa; q[b] -= dx * c * wb; q[b + 1] -= dy * c * wb; q[b + 2] -= dz * c * wb;
          }
          // chão da caixa e do palco (o que passa da beira do palco cai para fora da tela)
          for (let p = 1; p < P; p++) { const i = p * 3; if (q[i + 2] <= PALCO && q[i + 2] >= F && q[i + 1] < B + raio && o[i + 1] >= B - .02) q[i + 1] = B + raio; else if (q[i + 2] < PALCO + .02 && q[i + 1] < B - .01 && o[i + 2] >= PALCO) q[i + 2] = PALCO + .02; if (q[i] < -Wj * 3) q[i] = -Wj * 3; if (q[i] > Wj * 3) q[i] = Wj * 3; if (q[i + 2] > PALCO + .5) q[i + 2] = PALCO + .5; }
        }
        // no chão: some a velocidade para baixo e há um pouco de atrito (o fio desliza para fora, não quica)
        for (let p = 1; p < P; p++) { const i = p * 3; if (q[i + 1] <= B + raio + 1e-4 && q[i + 2] <= PALCO && q[i + 2] >= F) { if (o[i + 1] < q[i + 1]) o[i + 1] = q[i + 1]; o[i] = q[i] - (q[i] - o[i]) * .97; o[i + 2] = q[i + 2] - (q[i + 2] - o[i + 2]) * .97; } }
      });
    };
    const tubo = (f: Fio) => {
      const pos = f.geo.getAttribute('position') as ThreeNS.BufferAttribute, nor = f.geo.getAttribute('normal') as ThreeNS.BufferAttribute;
      const q = f.pos, tg = new T.Vector3(), n = new T.Vector3(1, 0, 0), b = new T.Vector3(), tmp = new T.Vector3();
      for (let p = 0; p < P; p++) {
        const a = Math.max(0, p - 1) * 3, c = Math.min(P - 1, p + 1) * 3;
        tg.set(q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]); if (tg.lengthSq() < 1e-12) tg.set(0, 0, 1); tg.normalize();
        // transporte paralelo do eixo do anel (sem torção brusca)
        tmp.copy(n).addScaledVector(tg, -n.dot(tg)); if (tmp.lengthSq() < 1e-8) tmp.set(0, 1, 0).addScaledVector(tg, -tg.y); n.copy(tmp.normalize()); b.crossVectors(tg, n);
        const r = raio * (p === P - 1 ? .55 : 1);
        for (let k = 0; k < ANEIS; k++) {
          const ang = k / ANEIS * Math.PI * 2, cx = Math.cos(ang), sy = Math.sin(ang), nx = n.x * cx + b.x * sy, ny = n.y * cx + b.y * sy, nz = n.z * cx + b.z * sy, v = p * ANEIS + k;
          pos.setXYZ(v, q[p * 3] + nx * r, q[p * 3 + 1] + ny * r, q[p * 3 + 2] + nz * r); nor.setXYZ(v, nx, ny, nz);
        }
      }
      pos.needsUpdate = true; nor.needsUpdate = true; f.geo.computeBoundingSphere();
    };
    animadores.push(ms => {
      const t = tempoLaco(ms);
      if (tSim < 0 || t < tSim - 1e-6) reiniciar();
      while (tSim + dt * 1000 <= t + 1e-6) { tSim += dt * 1000; passo(tSim); }
      fios.forEach(tubo);
    });
    sondas[e.id] = () => fios.map(f => new T.Vector3(f.pos[(P - 1) * 3], f.pos[(P - 1) * 3 + 1], f.pos[(P - 1) * 3 + 2]));
  }

  // as bases primeiro (os fios e gotas usam a posição delas)
  const ordem = animadores.map((a, i) => ({a, i}));
  const atualizar = (ms: number, olho: Olho = {x: 0, y: 0}) => {
    if (!Number.isFinite(ms)) throw Error('Tempo do telão inválido.');
    base.atualizar(ms, olho);
    for (const {a} of ordem) a(ms);
    scene.updateMatrixWorld(true);
  };
  atualizar(0);
  return {
    scene, camera, cena, atualizar,
    sondas: () => Object.fromEntries(Object.entries(sondas).map(([k, f]) => [k, f()])),
    liberar: () => { for (const g of geometrias) g.dispose(); for (const m of materiais) m.dispose(); for (const t of texturas) t.dispose(); base.liberar(); },
  };
}
