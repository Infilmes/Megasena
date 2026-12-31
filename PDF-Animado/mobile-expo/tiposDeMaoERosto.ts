// Pranchas que a proprietária enviou em 31/12/2026: 40 formatos de mão e unha (1 a 40) e 24 origens de rosto (9 a 32).
// [número, jeitos de escrever sem acento separados por "|", descrição em inglês]
// Ordem dela (31/12/2026): o que o pedido diz vale ao pé da letra; só o que ele não diz pode ser sorteado, e entre os formatos comuns.
// Condição de saúde, unha de salão e mão muito idosa só quando pedidas. Origem nunca é sorteada nem deduzida.
export const TIPOS_DE_MAO: [number, string, string][] = [
  [1, 'mao retangular|maos retangulares', 'balanced rectangular hands with straight medium-length fingers'], [2, 'mao quadrada|maos quadradas', 'square hands with wide palms and firm blunt fingers'],
  [3, 'mao alongada|maos alongadas|mao esguia|maos esguias', 'long narrow hands with slender fingers'], [4, 'mao conica|maos conicas|mao afilada|maos afiladas', 'conic hands with fingers that taper gradually'],
  [5, 'mao espatulada|maos espatuladas', 'spatulate hands with slightly widened flat fingertips'], [6, 'mao nodosa|maos nodosas', 'knotty hands with marked finger joints'],
  [7, 'mao ossuda|maos ossudas|mao magra|maos magras', 'thin bony hands with visible tendons and veins'], [8, 'mao cheia|maos cheias|mao gordinha|maos gordinhas|mao almofadada|maos almofadadas', 'full fleshy hands with soft smooth skin and subtle knuckle dimples'],
  [9, 'mao calejada|maos calejadas|mao pesada|maos pesadas', 'heavy calloused hands with thick rough skin and strong fingers'], [10, 'mao de pianista|maos de pianista', 'pianist hands with very long flexible fingers'],
  [11, 'mao curta|maos curtas|mao compacta|maos compactas', 'short compact hands with short thick fingers'], [12, 'mao arqueada|maos arqueadas|mao concava|maos concavas', 'relaxed cupped hands with slightly bent fingers'],
  [13, 'polegar dominante|polegar grosso', 'hands with a wide sturdy thumb'], [14, 'anelar proeminente|anelar comprido', 'hands with the ring finger longer than the index finger'],
  [15, 'indicador longo|dedo indicador comprido', 'hands with a long index finger'], [16, 'mao delicada|maos delicadas', 'small delicate hands with thin fingers'],
  [17, 'mao senil|maos senis|mao pergaminhada|maos pergaminhadas', 'very old hands with thin translucent skin, age spots and raised veins'], [18, 'mao atletica|maos atleticas|mao escultorica|maos escultoricas', 'strong athletic hands with firm tendons'],
  [19, 'maos assimetricas', 'hands where the dominant one is slightly sturdier'], [20, 'mao macica|maos macicas', 'wide dense hands with short fingers that taper quickly'],
  [31, 'polegar de carona', 'hands with thumbs that bend backward'], [32, 'indicador maior que o anelar', 'hands with the index finger longer than the ring finger'], [33, 'anelar prolongado|anelar maior que o indicador', 'hands with a very long ring finger'],
  [34, 'dedo minimo curvo|mindinho curvo|clinodactilia', 'hands with little fingers gently curved inward'], [35, 'dedos espalhados|dedos abertos', 'hands with naturally wide-spaced fingers'], [36, 'articulacoes hipermoveis|dedos hipermoveis', 'flexible hands with fingers that bend slightly backward'],
  [37, 'pontas bulbosas|dedos de ponta grossa', 'hands with full rounded fingertips'], [38, 'pontas afiladas|dedos de ponta fina', 'hands with fingers narrowing to fine tips'],
  [39, 'maos em repouso', 'relaxed resting hands with a natural curve in the fingers'], [40, 'veias marcadas nas maos|maos com veias marcadas|maos com veias', 'hands with raised branching veins on the back'],
];
export const TIPOS_DE_UNHA: [number, string, string][] = [
  [21, 'unha amendoada|unhas amendoadas', 'almond-shaped nails'], [22, 'unha squoval|unhas squoval|unha quadrada arredondada|unhas quadradas arredondadas', 'squoval nails'], [23, 'unha caixao|unhas caixao|unha bailarina|unhas bailarina', 'long coffin-shaped nails'],
  [24, 'unha estileto|unhas estileto|unha stiletto|unhas stiletto', 'long pointed stiletto nails'], [25, 'unha em leque|unhas em leque', 'fan-shaped nails wider at the tip'], [26, 'unha em colher|unhas em colher|coiloniquia', 'spoon-shaped concave nails'],
  [27, 'unha abaulada|unhas abauladas|unha convexa|unhas convexas', 'rounded convex nails'], [28, 'unha estriada|unhas estriadas', 'nails with natural vertical ridges'], [29, 'unha estreita|unhas estreitas', 'narrow elongated nails'], [30, 'unhas curtas e largas|unha curta e larga', 'short wide nails'],
];
export const ORIGENS: [number, string, string][] = [
  [9, 'japones', 'Japanese'], [10, 'japonesa de okinawa|okinawa', 'Japanese from Okinawa'], [11, 'chines do norte|chinesa do norte', 'northern Chinese'], [12, 'chines do sul|chinesa do sul', 'southern Chinese'], [13, 'coreano|coreana', 'Korean'],
  [14, 'sudeste asiatico|vietnamita|tailandes|tailandesa', 'Southeast Asian'], [15, 'mongol', 'Mongolian'], [16, 'sul-asiatico|sul-asiatica|indiano|indiana|bengali', 'South Asian'], [17, 'africa oriental|etiope', 'East African'], [18, 'africa ocidental|nigeriano|nigeriana|ioruba', 'West African'],
  [19, 'africa central|congoles|congolesa', 'Central African'], [20, 'africa austral|sul-africano|sul-africana|xhosa', 'Southern African'], [21, 'sahel|saheliano|saheliana', 'Sahelian African'], [22, 'afro-brasileiro|afro-brasileira|afrobrasileiro|afrobrasileira', 'Afro-Brazilian'],
  [23, 'afro-caribenho|afro-caribenha', 'Afro-Caribbean'], [24, 'afro-americano|afro-americana', 'African American'], [25, 'escandinavo|escandinava|europeu do norte|europeia do norte', 'Scandinavian'], [26, 'europeu central|europeia central|alpino|alpina', 'Central European'],
  [27, 'mediterraneo|mediterranea', 'Mediterranean'], [28, 'eslavo|eslava|europeu oriental|europeia oriental', 'Slavic Eastern European'], [29, 'norte-americano|norte-americana|anglo-saxao|anglo-saxa', 'North American of Anglo-Saxon descent'],
  [30, 'latino mestico|latina mestica', 'Latin American mestizo'], [31, 'euro-brasileiro|euro-brasileira', 'Brazilian of European descent'], [32, 'eurasiatico|eurasiatica|euro-asiatico|euro-asiatica', 'Eurasian'],
];
// Palavras soltas do dia a dia: "unhas curtas", "dedos grossos", "mãos ásperas". [feminino singular, masculino singular, inglês]
const JEITOS: [string, string, string][] = [
  ['quadrada', 'quadrado', 'square'], ['curta', 'curto', 'short'], ['longa', 'longo', 'long'], ['comprida', 'comprido', 'long'], ['fina', 'fino', 'thin'], ['grossa', 'grosso', 'thick'], ['delicada', 'delicado', 'delicate'], ['pequena', 'pequeno', 'small'],
  ['redonda', 'redondo', 'round'], ['arredondada', 'arredondado', 'rounded'], ['larga', 'largo', 'wide'], ['aspera', 'aspero', 'rough'], ['macia', 'macio', 'soft'], ['lisa', 'liso', 'smooth'], ['pontuda', 'pontudo', 'pointed'], ['reta', 'reto', 'straight'], ['torta', 'torto', 'crooked'], ['bem cuidada', 'bem cuidado', 'well-kept'],
];
const plural = (x: string) => x.replace(/a$|o$/, m => m + 's').replace(/^bem (\w+)$/, 'bem $1');
const prontos = new Set([...TIPOS_DE_MAO, ...TIPOS_DE_UNHA].flatMap(x => x[1].split('|')));
const SOLTAS: [string, string][] = [];
const junta = (pts: string[], en: string) => { const v = [...new Set(pts)].filter(x => !prontos.has(x)); v.forEach(x => prontos.add(x)); if (v.length) SOLTAS.push([v.join('|'), en]); };
for (const [f, m, en] of [...JEITOS, ['oval', 'oval', 'oval'], ['grande', 'grande', 'large']] as [string, string, string][]) {
  const fp = f === 'oval' ? 'ovais' : f === 'grande' ? 'grandes' : plural(f), mp = m === 'oval' ? 'ovais' : m === 'grande' ? 'grandes' : plural(m);
  junta(['unhas ' + fp, 'unha ' + f], en + ' nails'); junta(['dedos ' + mp, 'dedo ' + m], en + ' fingers'); junta(['maos ' + fp, 'mao ' + f], en + ' hands');
  junta(['dedos e as unhas ' + fp, 'dedos e unhas ' + fp, 'unhas e os dedos ' + mp, 'unhas e dedos ' + mp], en + ' fingers and ' + en + ' nails');
  junta(['maos e as unhas ' + fp, 'maos e unhas ' + fp], en + ' hands and ' + en + ' nails');
  for (const [f2, , en2] of JEITOS) if (f2 !== f && en2 !== en) junta(['unhas ' + fp + ' e ' + plural(f2)], en + ' ' + en2 + ' nails');
}
export const GLOSSARIO_PRANCHAS: [string, string][] = [...[...TIPOS_DE_MAO, ...TIPOS_DE_UNHA, ...ORIGENS].map(([, pt, en]): [string, string] => [pt, en]), ...SOLTAS];
const PALAVRAS = JEITOS.map(x => x[2]).join('|') + '|oval|large|big|slender|slim|chubby|calloused|manicured|painted|elegant|wrinkled|bony|strong';
const DITA = new RegExp('\\b(' + PALAVRAS + ')(?:,? (?:and )?[\\w-]+)? (hands?|fingers?|finger ?nails?|nails?)\\b', 'i');
/** A pessoa descreveu a mão, os dedos ou as unhas? Então vale só a descrição dela. */
export function maoDescrita(t: string) { const b = t.toLowerCase(); return DITA.test(t) || [...TIPOS_DE_MAO, ...TIPOS_DE_UNHA].some(x => b.includes(x[2].toLowerCase())); }
const SO_PEDIDO = new Set([6, 7, 9, 17, 31, 34, 36, 40, 23, 24, 26, 28]);
const comuns = (l: [number, string, string][]) => l.filter(x => !SO_PEDIDO.has(x[0])).map(x => x[2]);
export const MAOS_COMUNS = comuns(TIPOS_DE_MAO), UNHAS_COMUNS = comuns(TIPOS_DE_UNHA);
