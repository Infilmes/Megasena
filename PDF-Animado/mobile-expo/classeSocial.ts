// Classe social da pessoa na imagem. Sem dizer, o motor puxava brasileiros para a pobreza (avaliação da proprietária,
// 31/12/2026: pescador "extremamente pobre", senhora "um pouco acima de pobre", homem descalço "pobre"). O padrão agora é
// classe média; pobre, rico ou qualquer outra só quando o pedido diz. Nunca é deduzida de origem ou cor de pele.
export type Classe = 'pobre' | 'baixa' | 'media' | 'alta';
export function classePedida(t: string): Classe | null {
  if (/\b(poor|poverty|beggar|homeless|destitute|slum|favela|ragged|torn clothes)\b/i.test(t)) return 'pobre';
  if (/\b(lower[- ]middle[- ]class|working[- ]class|low[- ]income|humble)\b/i.test(t)) return 'baixa';
  if (/\b(wealthy|rich|rich-looking|(?:multi)?(?:m|b)illionaires?|upper[- ]class|high society|luxur\w*|elegant|socialite|heiress)\b/i.test(t)) return 'alta';
  return /\bmiddle[- ]class\b/i.test(t) ? 'media' : null;
}
const APARENCIA: Record<Classe, string> = {
  pobre: 'simple worn faded clothes, in a poor humble home or street with unfinished walls',
  baixa: 'inexpensive simple clean clothes, in a small modest working-class home or neighborhood with simple worn furniture and walls',
  media: 'comfortable middle-class person, well-groomed hair, good quality well-fitting casual clothes',
  // Exemplo dela de homem rico: roupa sob medida, sapato lustrado, relógio, cabelo cuidado e postura firme.
  alta: 'wealthy confident person with upright posture, impeccably styled hair, healthy well-cared skin, perfectly tailored expensive clothes, fine watch or discreet jewelry, polished leather shoes, upscale surroundings',
};
const ROUPA = /\b(wearing|dressed|shirt|t-shirt|dress|suit|uniform|jacket|coat|blouse|trousers|jeans|skirt|clothes|clothing|costume|naked|shirtless|swimsuit|bikini)\b/i;
// Sem roupa no pedido, todo mundo saía de camiseta lisa azul ou branca (31/12). Sorteia; o lugar nunca é mudado pela classe média,
// que pedia "modern surroundings" e trocou a praça por uma varanda (run 53051757591).
const ROUPAS = {
  mulher: ['a patterned blouse', 'a light linen shirt', 'a colorful knit top', 'a denim jacket over a plain top', 'a floral summer dress', 'a striped button-up shirt', 'a soft green cardigan over a white top'],
  homem: ['a plaid button-up shirt', 'a burgundy polo shirt', 'a light linen shirt', 'a denim jacket over a t-shirt', 'a knit sweater', 'a striped button-up shirt', 'an olive green overshirt'],
};
/** Roupa descrita não é trocada; época antiga não recebe "moderno". */
export function aparenciaDaClasse(t: string, epoca: string | null, semente?: number) {
  let a = APARENCIA[classePedida(t) ?? 'media'];
  if (epoca) a = a.replace('fine watch or discreet jewelry', 'fine jewelry').replace('casual clothes', 'clothes');
  const sexo = /\bwoman\b/i.test(t) ? 'mulher' : /\bman\b/i.test(t) ? 'homem' : null;
  if (semente !== undefined && sexo && !epoca && !ROUPA.test(t) && ['media', null].includes(classePedida(t)) && !/\b(beach|pool|swimming|running|gym|boy|girl|child)\b/i.test(t))
    a = a.replace('good quality well-fitting casual clothes', 'well-fitting casual clothes, wearing ' + ROUPAS[sexo][Math.abs(semente * 5 + 2) % ROUPAS[sexo].length]);
  if (ROUPA.test(t)) a = a.split(', ').filter(x => !/clothes|shoes|wearing/.test(x)).join(', ');
  return a;
}
const NOME = '(?:man|woman|person|lady|gentleman|grandfather|grandmother|fisherman|farmer|worker|teacher|doctor|nurse|father|mother|cook|baker|driver|artist|writer)';
/** Classe média dita no fim do pedido não bastou: o senhor de 70 saiu humilde e com 80 (nota dela, 31/12). Junto da pessoa, como "wealthy", pesa mais. */
export function comClasseMedia(t: string) {
  return t.replace(new RegExp('\\ban? ((?:[\\w-]+ ){0,4}?' + NOME + '\\b)', 'i'), 'a middle-class $1');
}
