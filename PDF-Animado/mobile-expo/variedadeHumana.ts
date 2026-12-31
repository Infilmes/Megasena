import {maoDescrita, MAOS_COMUNS, UNHAS_COMUNS} from './tiposDeMaoERosto.ts';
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
// Mão, dedo e unha: descritos, valem ao pé da letra; não descritos, são sorteados entre os comuns (ordem dela, 31/12/2026).
/** Cuidado com a mão conforme a vida que o pedido descreve. Mão comum: limpa, lavada só com água e sabão (a aprovada em 31/12). */
export function cuidadoDaMao(t: string) {
  if (/\b(farm\w*|fisherm[ae]n|construction|bricklayers?|mechanics?|carpenters?|blacksmiths?|labou?rers?|gardeners?|hard life|sun-weathered)\b/i.test(t)) return 'hard-working hands with straight well-formed fingers, dry skin, light calluses and short nails';
  if (/\b(wealthy|rich|luxur\w*|elegant|millionaire|high society|heiress|socialite)\b/i.test(t)) return 'well cared-for moisturized hands with neat cuticles, still with natural knuckle lines and pores';
  if (/\b(poor|low-income|poverty)\b/i.test(t)) return 'clean everyday-work hands with slightly dry skin, short bare nails and natural knuckle lines';
  return 'clean ordinary hands, ' + (/\bnails?\b/i.test(t) ? '' : 'bare nails, ') + 'natural knuckle lines and faint veins';
}
/** Sorteio repetível: mesma semente, mesmos traços (refazer a imagem dá a mesma pessoa). */
function sorteio(semente: number) { let s = (semente ^ 0x9e3779b9) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Só traços de rosto no fim do pedido não bastaram: quatro sementes deram a mesma mulher (run 53010430689). Cabelo, corpo e
// expressão mudam a pessoa de verdade, e agora vão colados nela, no começo do pedido.
const CABELO_M = ['short bob hair', 'long loose wavy hair', 'hair tied in a low bun', 'very short cropped hair', 'shoulder-length straight hair with bangs', 'thick curly hair', 'long hair in a side braid', 'layered medium hair with side part'];
const CABELO_H = ['short neat hair with side part', 'closely shaved hair', 'receding short hair', 'thick wavy hair combed back', 'medium-length tousled hair', 'short curly hair', 'bald head with a short beard', 'short hair with a full trimmed beard'];
const CORPO = ['slim build', 'average build', 'stocky build', 'heavyset build', 'athletic build', 'tall lean build'];
const EXPRESSAO = ['calm closed-mouth expression', 'laughing expression', 'thoughtful expression', 'confident expression', 'gentle half-smile', 'relaxed natural expression'];
export function pessoaSorteada(t: string, semente: number, sexo: 'mulher' | 'homem' | null) {
  if (VARIOS.test(t)) return [] as string[];
  const r = sorteio(semente * 31 + 7), um = (l: string[]) => l[Math.floor(r() * l.length)], saida: string[] = [];
  const rosto = um(ROSTO[0].opcoes), cabelo = um(sexo === 'homem' ? CABELO_H : CABELO_M), corpo = um(CORPO), cara = um(EXPRESSAO);
  if (!ROSTO[0].ja.test(t)) saida.push(rosto);
  if (sexo && !/\b(hair|haired|bald|beard|blonde?|brunette|redhead|curls?|braids?|ponytail|hijab|veil|turban|helmet)\b/i.test(t)) saida.push(cabelo);
  if (!/\b(slim|thin|fat|heavy|chubby|muscular|athletic|strong|build|overweight|skinny|plus-size|pregnant|petite|tall|short (man|woman))\b/i.test(t)) saida.push(corpo);
  if (!/\b(smil\w*|laugh\w*|cry\w*|sad|happy|angry|serious|surprised|scared|expression|tears|calm|sleeping|shouting|screaming)\b/i.test(t)) saida.push(cara);
  return saida;
}
/** "a 40-year-old woman in a market" -> "a 40-year-old woman with round face, short bob hair and stocky build in a market". */
export function colarNaPessoa(t: string, tracos: string[]) {
  if (!tracos.length) return t;
  const lista = tracos.length > 1 ? tracos.slice(0, -1).join(', ') + ' and ' + tracos[tracos.length - 1] : tracos[0];
  const m = /\b(\w*(?:wom[ae]n|m[ae]n)|lady|gentleman|person|mother|father|grandmother|grandfather|grandma|grandpa|doctor|nurse|teacher|lawyer|engineer|baker|farmer|chef|singer|dancer|actor|actress|worker|driver)\b/i.exec(t);
  if (!m) return t + ', ' + lista;
  const fim = m.index + m[0].length; return t.slice(0, fim) + ' with ' + lista + (/^\s+with\b/i.test(t.slice(fim)) ? ',' : '') + t.slice(fim);
}
const VARIOS = /\b(people|crowd|couples?|friends?|famil(y|ies)|children|kids|men|women|group|two|three|four|five|workers|students|soldiers|dancers|players|brothers|sisters|parents)\b/i;
export function tracosDaPessoa(t: string, semente: number, comMaos = true) {
  if (VARIOS.test(t)) return ['every person has a clearly different face, body type and hair'];
  const r = sorteio(semente), livres = ROSTO.slice(1).filter(g => !g.ja.test(t)); // o formato do rosto vai em pessoaSorteada
  // Três traços bastam para mudar a pessoa; mais que isso vira caricatura.
  for (let i = livres.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [livres[i], livres[j]] = [livres[j], livres[i]]; }
  const saida = livres.slice(0, 3).map(g => g.opcoes[Math.floor(r() * g.opcoes.length)]);
  if (comMaos && !maoDescrita(t)) { const um = (l: string[]) => l[Math.floor(r() * l.length)]; saida.push(um(MAOS_COMUNS), um(UNHAS_COMUNS), cuidadoDaMao(t)); }
  return saida;
}
/** Época pedida ("in 1820", "18th century"): roupas, casas e objetos têm que ser daquele tempo. */
export function epocaPedida(t: string) {
  const a = /\b(?:in|from|of|year|during|around|circa)\s+(?:the\s+)?(?:year\s+)?(1\d{3}|[5-9]\d{2})s?\b/i.exec(t), c = /\b(\d{1,2})(?:st|nd|rd|th)[- ]century\b/i.exec(t);
  if (a && +a[1] < 1990) return a[1];
  return c && +c[1] < 20 ? c[0] : null;
}
/** Cabelo branco vem mais da genética que da idade ou da classe social: há quem tenha aos 19 e quem só tenha aos 60 (31/12/2026).
 *  Cada pessoa sorteia o seu. Antes dos 40 só aparece se o pedido disser: hoje quase todo mundo pinta;
 *  quem não tem recurso pode ter fios discretos a partir dos 35 (ela, 31/12/2026). */
export function grisalho(idade: number | null, semente: number, semRecurso = false) {
  if (idade === null || idade < (semRecurso ? 35 : 40)) return '';
  const l = idade < 45 ? ['', ...(semRecurso ? [] : ['', '']), 'a few discreet gray strands in the hair'] : idade < 60 ? ['', 'a few gray strands in the hair', 'salt-and-pepper hair', 'hair with gray at the temples'] : ['gray hair', 'white hair', 'salt-and-pepper hair', 'hair with only a few gray strands', 'hair still in its full original color'];
  return l[Math.floor(sorteio(semente * 17 + 3)() * l.length)];
}
