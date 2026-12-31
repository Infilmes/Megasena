// Biblioteca de fotografia e filmagem da proprietária (31/12/2026): 120 comandos. 1 a 100 valem para imagem e vídeo;
// 101 a 120 são movimentos de câmera, só para vídeo/animação. Enquadramento, ângulo, lente, foco, composição e luz são
// controles independentes e podem ser combinados.
// [número, jeitos de escrever em português sem acento separados por "|", descrição em inglês para o motor]
export const COMANDOS_IMAGEM: [number, string, string][] = [
  [1, 'plano extremamente aberto|grande plano geral|plano bem aberto|plano muito aberto', 'extreme wide shot with tiny figures in the scene'],
  [2, 'plano geral|plano aberto|camera aberta|camera de longe|foto de longe|vista de longe|visto de longe|vista ao longe', 'wide shot'],
  [3, 'plano de estabelecimento|plano de ambientacao', 'establishing shot'], [4, 'plano conjunto|plano de conjunto|plano de grupo', 'group shot with everyone inside the frame'],
  [5, 'plano inteiro|de corpo inteiro|corpo inteiro|da cabeca aos pes', 'full body shot from head to toe'],
  [6, 'plano medio aberto|dos joelhos para cima', 'medium long shot from the knees up'], [7, 'plano americano|do meio das coxas para cima', 'cowboy shot from mid-thigh up'],
  [8, 'plano medio|meio corpo|da cintura para cima', 'medium shot from the waist up'], [9, 'meio primeiro plano|do peito para cima', 'medium close-up from the chest up'],
  [10, 'primeiro plano no rosto|primeiro plano do rosto|primeiro plano|plano fechado|close no rosto|close do rosto|close-up|close', 'close-up'],
  [11, 'primeirissimo plano|super close|close extremo|close nos olhos', 'extreme close-up'], [12, 'plano detalhe|plano de detalhe', 'detail insert shot'],
  [13, 'plano individual', 'single shot of one person'], [14, 'plano de duas pessoas', 'two-shot of two people together'], [15, 'plano de tres pessoas', 'three-shot of three people together'],
  [16, 'plano sobre o ombro|por cima do ombro|sobre o ombro', 'over-the-shoulder shot'], [17, 'plano subjetivo|camera subjetiva|ponto de vista da personagem|ponto de vista do personagem', 'first-person point-of-view shot'],
  [18, 'plano de reacao', 'reaction shot focused on the facial expression'], [19, 'plano mestre', 'master shot showing the complete action'], [20, 'retrato de cabeca e ombros|cabeca e ombros', 'head-and-shoulders portrait'],
  [21, 'vista frontal|visto de frente|vista de frente', 'front view'], [22, 'vista posterior|vista de tras|visto de tras|visto de costas|vista de costas|de costas', 'rear view, seen from behind'],
  [23, 'perfil lateral esquerdo|perfil esquerdo', 'left profile view'], [24, 'perfil lateral direito|perfil direito', 'right profile view'],
  [25, 'vista frontal em tres quartos|frontal em tres quartos|vista em tres quartos|em tres quartos', 'front three-quarter view'], [26, 'vista traseira em tres quartos|traseira em tres quartos', 'rear three-quarter view, seen from behind'],
  [27, 'angulo a altura dos olhos|na altura dos olhos|a altura dos olhos', 'eye-level shot'], [28, 'angulo alto|contra-mergulho de cima|plongee|plongée', 'high-angle shot looking down'],
  [29, 'angulo baixo|contra-plongee|contraplongee|contra plongee', 'low-angle shot looking up'], [30, 'vista aerea|visao aerea|foto aerea', 'aerial view'],
  [31, 'vista vertical de cima|vista de cima|visto de cima|de cima para baixo na vertical', 'top-down shot, camera directly above looking straight down'], [32, 'vista de passaro|visao de passaro|olho de passaro', "bird's-eye view from very high"],
  [33, 'vista de verme|visao de verme|vista de formiga', "worm's-eye view from the ground looking up"], [34, 'camera rente ao chao|rente ao chao|no nivel do chao', 'ground-level shot'],
  [35, 'camera a altura da cintura|camera na altura da cintura', 'waist-level camera'], [36, 'camera a altura dos joelhos|camera na altura dos joelhos', 'knee-level camera'],
  [37, 'angulo holandes|horizonte inclinado|camera inclinada', 'Dutch angle with tilted horizon'], [38, 'fotografia aerea obliqua|vista aerea obliqua|aerea obliqua', 'oblique aerial view'],
  [39, 'perspectiva de drone|vista de drone|visao de drone|foto de drone|imagem de drone', 'drone aerial view'], [40, 'perspectiva isometrica|vista isometrica|isometrico|isometrica', 'isometric view'],
  [41, 'lente olho de peixe|olho de peixe', 'fisheye lens'], [42, 'lente ultra grande-angular|lente ultra grande angular|ultra grande-angular|ultra grande angular', '14mm ultra-wide-angle lens'],
  [43, 'camera grande angular|camera grande-angular|lente grande-angular|lente grande angular|grande-angular|grande angular|grandeangular', 'wide-angle lens'], [44, 'lente de 35 mm|lente 35 mm|lente de 35mm|lente 35mm', '35mm lens'],
  [45, 'lente normal de 50 mm|lente de 50 mm|lente 50 mm|lente de 50mm|lente 50mm', '50mm standard lens'], [46, 'lente de retrato de 85 mm|lente de retrato|lente de 85 mm|lente 85 mm|lente de 85mm|lente 85mm', '85mm portrait lens'],
  [47, 'teleobjetiva curta|lente de 105 mm', '105mm short telephoto lens'], [48, 'teleobjetiva|lente tele|lente de 200 mm', 'telephoto lens'], [49, 'superteleobjetiva|super teleobjetiva|lente de 600 mm', '600mm super-telephoto lens'],
  [50, 'lente macro|fotografia macro|foto macro|macro', 'macro lens'], [51, 'lente anamorfica|anamorfico|anamorfica', 'anamorphic lens with oval bokeh and horizontal flares'], [52, 'lente tilt-shift|tilt-shift|tilt shift', 'tilt-shift lens with straight vertical lines'],
  [53, 'lente esferica', 'spherical cinema lens'], [54, 'compressao de perspectiva', 'telephoto lens perspective compression'], [55, 'perspectiva exagerada', 'exaggerated perspective, wide-angle lens close to the foreground'],
  [56, 'profundidade de campo rasa|pouca profundidade de campo|fundo desfocado|desfoque de fundo|fundo borrado', 'shallow depth of field, blurred background bokeh'], [57, 'grande profundidade de campo|tudo nitido|tudo em foco', 'deep depth of field, everything in focus'],
  [58, 'foco seletivo', 'selective focus'], [59, 'foco suave', 'soft focus'], [60, 'foco nos olhos', 'eyes in sharp focus'], [61, 'foco no primeiro plano', 'foreground in focus, blurred background'],
  [62, 'foco no fundo', 'background in focus, blurred foreground'], [63, 'foco no infinito', 'focus on the distant horizon'], [64, 'foco hiperfocal|hiperfocal', 'hyperfocal deep depth of field, sharp from near to far'],
  [65, 'bokeh', 'soft circular bokeh lights'], [66, 'empilhamento de foco', 'focus stacking, entire subject sharp'], [67, 'desfoque de movimento', 'motion blur'], [68, 'movimento congelado', 'frozen motion, sharp in midair'],
  [69, 'longa exposicao', 'long exposure light trails'], [70, 'desfoque radial de zoom|desfoque radial', 'radial zoom blur'],
  [71, 'regra dos tercos', 'rule of thirds composition'], [72, 'composicao centralizada', 'centered composition'], [73, 'composicao simetrica', 'symmetrical composition'], [74, 'composicao assimetrica', 'asymmetrical composition'],
  [75, 'linhas de conducao|linhas guia', 'leading lines'], [76, 'composicao diagonal', 'diagonal composition'], [77, 'proporcao aurea|espiral aurea', 'golden ratio composition'], [78, 'espaco negativo', 'generous negative space around the subject'],
  [79, 'moldura natural', 'natural framing through foreground elements'], [80, 'composicao em camadas', 'layered composition with foreground, middle ground and background'], [81, 'perspectiva de um ponto', 'one-point perspective'],
  [82, 'perspectiva de dois pontos', 'two-point perspective'], [83, 'perspectiva de tres pontos', 'three-point perspective'], [84, 'composicao em padrao|padrao repetido', 'repeating pattern composition'], [85, 'em silhueta|silhueta', 'dark silhouette against a bright background'],
  [86, 'luz principal', 'strong key light'], [87, 'luz de preenchimento', 'soft fill light'], [88, 'contraluz|contra luz|contra-luz', 'backlight'], [89, 'luz de contorno|luz de recorte', 'rim light'], [90, 'luz frontal', 'front lighting'],
  [91, 'luz lateral', 'side lighting'], [92, 'luz superior|luz de cima', 'top lighting'], [93, 'luz inferior|luz de baixo', 'underlighting from below'], [94, 'luz dura', 'hard light with sharp shadows'], [95, 'luz suave', 'soft light'],
  [96, 'luz natural', 'natural light'], [97, 'hora dourada|por do sol dourado', 'golden hour light'], [98, 'hora azul', 'blue hour twilight light'], [99, 'iluminacao de baixa intensidade dramatica|iluminacao dramatica|luz dramatica', 'low-key lighting with dramatic shadows'],
  [100, 'iluminacao clara|luz clara e abundante', 'high-key lighting, bright and low contrast'],
];

/** Movimentos (101 a 120). `camada` = o mesmo efeito feito na camada do Animar; null = precisa de cena filmada ou gerada. */
export const COMANDOS_MOVIMENTO: [number, string, string | null][] = [
  [101, 'camera fixa|camera parada|camera imovel|static shot', 'espera 2 segundos'],
  [102, 'panoramica a esquerda|panoramica para a esquerda|panoramica pra esquerda|pan left', 'aumenta 30% enquanto vai de leve para a direita'],
  [103, 'panoramica a direita|panoramica para a direita|panoramica pra direita|pan right', 'aumenta 30% enquanto vai de leve para a esquerda'],
  [104, 'inclinacao para cima|inclinacao da camera para cima|tilt up', 'aumenta 30% enquanto desce de leve'], [105, 'inclinacao para baixo|inclinacao da camera para baixo|tilt down', 'aumenta 30% enquanto sobe de leve'],
  [106, 'aproximacao fisica|aproximacao da camera|camera se aproxima|camera aproxima|dolly in', 'aumenta 40%'], [107, 'afastamento fisico|afastamento da camera|camera se afasta|camera afasta|dolly out', 'diminui 70%'],
  [108, 'deslocamento lateral da camera|deslocamento lateral|truck shot', 'aumenta 30% enquanto vai de leve para a esquerda'], [109, 'plano de acompanhamento|camera acompanhando|camera acompanha|tracking shot', null],
  [110, 'movimento orbital da camera|movimento orbital|camera orbital|camera orbita|orbit shot', null], [111, 'movimento em arco da camera|movimento em arco|arc shot', null],
  [112, 'elevacao vertical da camera|camera sobe|pedestal up', 'aumenta 30% enquanto desce de leve'], [113, 'descida vertical da camera|camera desce|pedestal down', 'aumenta 30% enquanto sobe de leve'],
  [114, 'movimento de grua|camera de grua|crane shot', null], [115, 'sobrevoo de drone|sobrevoo|aerial flyover', null], [116, 'camera na mao|handheld shot|handheld', 'treme de leve'], [117, 'camera estabilizada|gimbal shot', null],
  [118, 'zoom de aproximacao|zoom de entrada|zoom in', 'aumenta 40%'], [119, 'zoom de afastamento|zoom de saida|zoom out', 'diminui 70%'], [120, 'mudanca de foco|transferencia de foco|rack focus', null],
];
const sem = (s: string) => [...s].map(c => c.normalize('NFD')[0].toLowerCase()).join('');
const MOV = COMANDOS_MOVIMENTO.flatMap(([n, pt, camada]) => pt.split('|').map(v => ({n, v, camada}))).sort((a, b) => b.v.length - a.v.length);
function trocar(texto: string, por: (m: typeof MOV[number], achado: string) => string) {
  let t = texto; const guardados: string[] = [];
  for (const m of MOV) {
    const re = new RegExp('(^|[^a-z0-9-])(' + m.v + ')(?=$|[^a-z0-9-])');
    for (let x = re.exec(sem(t)); x; x = re.exec(sem(t))) { const i = x.index + x[1].length; guardados.push(por(m, t.slice(i, i + m.v.length))); t = t.slice(0, i) + '\u0002' + (guardados.length - 1) + '\u0003' + t.slice(i + m.v.length); }
  }
  return t.replace(/\u0002(\d+)\u0003/g, (_, i) => guardados[+i]);
}
/** Imagem parada: tira o movimento de câmera do pedido (fica só o enquadramento). */
export function semMovimento(texto: string) {
  const tirados: string[] = [];
  const t = trocar(texto, (_, a) => { tirados.push(a); return ''; });
  if (!tirados.length) return {texto, tirados};
  return {texto: t.replace(/\b(com|em|e|with|and)\s*(?=[,.;]|$)/gi, '').replace(/\s+/g, ' ').replace(/(\s*[,;]\s*)+/g, ', ').replace(/^[\s,.;]+|[\s,;]+$/g, ''), tirados};
}
/** Animar: movimento de câmera vira movimento da camada (a câmera vai para a esquerda, a imagem vai para a direita). */
export function movimentoDaCamada(texto: string) {
  const semCena: string[] = [];
  const t = trocar(texto, (m, a) => { if (m.camada) return m.camada; semCena.push(a); return ' , '; });
  return {texto: t, semCena};
}

// Escolhas que não cabem na mesma imagem: só uma de cada grupo vale.
const EXCLUSIVOS: number[][] = [
  [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 20], // tamanho do plano
  [21, 22, 23, 24, 25, 26],                 // lado de que se vê
  [27, 28, 29, 30, 31, 32, 33, 38, 39],     // altura da câmera
  [41, 42, 43, 44, 45, 46, 47, 48, 49, 50], // lente
  [56, 57], [56, 64], [94, 95], [97, 98], [99, 100], [73, 74],
];
const IMG = COMANDOS_IMAGEM.flatMap(([n, pt]) => pt.split('|').map(v => ({n, v}))).sort((a, b) => b.v.length - a.v.length);
/** Comandos do pedido, na ordem em que aparecem (o termo mais longo ganha: "vista aérea oblíqua" não conta como "vista aérea"). */
export function comandosDoPedido(texto: string) {
  let s = sem(texto); const achados: {n: number; i: number; dito: string}[] = [];
  for (const {n, v} of IMG) {
    const re = new RegExp('(^|[^a-z0-9-])(' + v + ')(?=$|[^a-z0-9-])');
    for (let m = re.exec(s); m; m = re.exec(s)) { const i = m.index + m[1].length; achados.push({n, i, dito: texto.slice(i, i + v.length)}); s = s.slice(0, i) + '\u0000'.repeat(v.length) + s.slice(i + v.length); }
  }
  return achados.sort((a, b) => a.i - b.i);
}
/** Contradições do pedido. Vale o que foi dito primeiro; `texto` já vem sem o que sobrou. */
export function resolverContradicoes(texto: string) {
  const c = comandosDoPedido(texto), fora = new Set<typeof c[number]>(), pares: {fica: string; sai: string}[] = [];
  for (const g of EXCLUSIVOS) {
    const d = c.filter(x => g.includes(x.n) && !fora.has(x));
    for (const x of d.slice(1)) if (x.n !== d[0].n) { fora.add(x); pares.push({fica: d[0].dito, sai: x.dito}); }
  }
  if (!pares.length) return {texto, pares};
  let t = texto;
  for (const x of [...fora].sort((a, b) => b.i - a.i)) t = t.slice(0, x.i) + t.slice(x.i + x.dito.length);
  return {texto: t.replace(/\b(com|em|e)\s*(?=[,.;]|$)/gi, '').replace(/\s+/g, ' ').replace(/(\s*[,;]\s*)+/g, ', ').replace(/^[\s,.;]+|[\s,;]+$/g, ''), pares};
}
