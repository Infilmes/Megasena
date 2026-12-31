// Cada imagem nova recebe uma pessoa diferente (pedido da proprietária, 31/12/2026): sem isso o motor repete o mesmo rosto
// "médio". A semente da imagem escolhe os traços que a pessoa NÃO descreveu; o que ela descreveu nunca é trocado.
// Traços são só de formato (rosto, nariz, sobrancelha, dedos...). Origem, cor de pele e idade vêm sempre do pedido.
type Grupo = {ja: RegExp; opcoes: string[]};
const ROSTO: Grupo[] = [
  {ja: /\bface shape|(round|oval|square|long|heart-shaped|angular) face\b|\bjaw\w*/i, opcoes: ['round face', 'oval face', 'square face with a strong jaw', 'long narrow face', 'heart-shaped face', 'broad face with high cheekbones', 'angular face with a soft chin']},
  {ja: /\bnose\b/i, opcoes: ['short rounded nose', 'long straight nose', 'broad nose', 'slightly crooked nose', 'narrow nose with a small bump', 'button nose']},
  {ja: /\beyes?\b/i, opcoes: ['wide-set eyes', 'close-set eyes', 'deep-set eyes', 'large round eyes', 'small narrow eyes', 'heavy-lidded eyes']},
  {ja: /\b(eye)?brows?\b/i, opcoes: ['thick straight eyebrows', 'thin arched eyebrows', 'sparse eyebrows', 'dense slightly uneven eyebrows']},
  {ja: /\blips?\b|\bmouth\b/i, opcoes: ['full lips', 'thin lips', 'wide mouth', 'small mouth with a defined upper lip']},
  {ja: /\bears?\b|\bdimples?\b|\bfreckl\w*|\bmoles?\b|\bscars?\b/i, opcoes: ['ears that stick out a little', 'dimples', 'light freckles', 'a small mole on the cheek', 'a faint scar on one eyebrow', 'slightly asymmetrical smile']},
];
// Mãos: o osso da ponta do dedo decide se a unha é plana, arqueada ou curva (Nail anatomy); unhas são mais planas em homens,
// em mãos largas e com a idade (Int. J. Cosmetic Science; APS 2015). Dedo, ponta e unha são sorteados separados.
const DEDOS = ['long slender fingers', 'short sturdy fingers', 'medium-length fingers', 'thick fingers and broad palms', 'thin fingers with prominent knuckles', 'slightly tapered fingers'];
const PONTAS = ['rounded fingertips', 'squarish fingertips', 'narrow fingertips', 'wide flattened fingertips'];
const UNHAS = ['short square nails', 'round nails', 'oval nails', 'wide flat nails', 'narrow arched nails', 'small nails with visible half-moons'];
/** Cuidado com a mão conforme a vida que o pedido descreve. Mão comum: limpa, lavada só com água e sabão (a aprovada em 31/12). */
export function cuidadoDaMao(t: string) {
  if (/\b(farm\w*|fisherm[ae]n|construction|bricklayers?|mechanics?|carpenters?|blacksmiths?|labou?rers?|gardeners?|hard life|sun-weathered)\b/i.test(t)) return 'hard-working hands with straight well-formed fingers, dry skin, light calluses and short nails';
  if (/\b(wealthy|rich|luxur\w*|elegant|millionaire|high society|heiress|socialite)\b/i.test(t)) return 'well cared-for moisturized hands with neat cuticles, still with natural knuckle lines and pores';
  return 'clean ordinary hands, ' + (/\bnails?\b/i.test(t) ? '' : 'bare nails, ') + 'natural knuckle lines and faint veins';
}
const MAOS_DITAS = /\bfingers?\b|\bnails?\b|\bfingertips?\b/i;
/** Sorteio repetível: mesma semente, mesmos traços (refazer a imagem dá a mesma pessoa). */
function sorteio(semente: number) { let s = (semente ^ 0x9e3779b9) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const VARIOS = /\b(people|crowd|couples?|friends?|famil(y|ies)|children|kids|men|women|group|two|three|four|five|workers|students|soldiers|dancers|players|brothers|sisters|parents)\b/i;
export function tracosDaPessoa(t: string, semente: number, comMaos = true) {
  if (VARIOS.test(t)) return ['every person has a clearly different face, body type and hair'];
  const r = sorteio(semente), livres = ROSTO.filter(g => !g.ja.test(t));
  // Três traços bastam para mudar a pessoa; mais que isso vira caricatura.
  for (let i = livres.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [livres[i], livres[j]] = [livres[j], livres[i]]; }
  const saida = livres.slice(0, 3).map(g => g.opcoes[Math.floor(r() * g.opcoes.length)]);
  if (comMaos) { const um = (l: string[]) => l[Math.floor(r() * l.length)]; if (!MAOS_DITAS.test(t)) saida.push(um(DEDOS), um(PONTAS), um(UNHAS)); saida.push(cuidadoDaMao(t)); }
  return saida;
}
/** Época pedida ("in 1820", "18th century"): roupas, casas e objetos têm que ser daquele tempo. */
export function epocaPedida(t: string) {
  const a = /\b(?:in|from|of|year|during|around|circa)\s+(?:the\s+)?(?:year\s+)?(1\d{3}|[5-9]\d{2})s?\b/i.exec(t), c = /\b(\d{1,2})(?:st|nd|rd|th)[- ]century\b/i.exec(t);
  if (a && +a[1] < 1990) return a[1];
  return c && +c[1] < 20 ? c[0] : null;
}
