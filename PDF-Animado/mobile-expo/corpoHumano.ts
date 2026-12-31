// Anatomia por fase da vida e por sexo (pedido da proprietária, 31/12/2026). Fontes: proporção da cabeça por idade (LibreTexts,
// Domljan 2024); arco do pé na infância e diferenças entre meninos e meninas (PMC6057271); mão que envelhece: gordura some e
// aparecem veias, tendões e juntas, com manchas e pele fina (Aesthetic Surgery Journal 42/10, PMC8862723, AAD); unha mais
// plana com a idade e em homens (Int. J. Cosmetic Science). Menores: só proporção e idade, sem diferença entre os sexos.
export type Fase = 'bebe' | 'crianca' | 'adolescente' | 'jovem' | 'adulto' | 'meia' | 'idoso';
export type Sexo = 'mulher' | 'homem' | null;
const H = /\b(man|male|gentleman|father|dad|husband|groom|brother|uncle|grandfather|grandpa|fisherman|he|his)\b/i, M = /\b(woman|female|lady|mother|mom|wife|bride|sister|aunt|grandmother|grandma|actress|she|her)\b/i;
export function sexoPedido(t: string): Sexo { const h = H.test(t), m = M.test(t); return h === m ? null : m ? 'mulher' : 'homem'; }
/** Fase de quem aparece. Vários na cena ou adulto com criança: null (uma descrição só estragaria os outros). */
export function fasePedida(t: string, idade: number | null): Fase | null {
  const menor = /\b(child|children|kids?|bab(y|ies)|newborn|infant|toddlers?|teen(ager)?s?|girls?|boys?|son|daughter)\b/i.test(t), crescido = H.test(t.replace(/\b(his|he)\b/gi, '')) || M.test(t.replace(/\b(her|she)\b/gi, ''));
  if (menor && crescido || /\b(people|crowd|couples?|friends|famil(y|ies)|children|kids|men|women|group|babies|girls|boys)\b/i.test(t)) return null;
  if (idade !== null) return idade < 2 ? 'bebe' : idade < 13 ? 'crianca' : idade < 18 ? 'adolescente' : idade < 30 ? 'jovem' : idade < 45 ? 'adulto' : idade < 60 ? 'meia' : 'idoso';
  if (/\b(baby|newborn|infant)\b/i.test(t)) return 'bebe';
  if (/\b(teen(ager)?)\b/i.test(t)) return 'adolescente';
  if (menor) return 'crianca';
  if (/\b(elderly|old (man|woman|lady)|senior|grand(mother|father|ma|pa))\b/i.test(t)) return 'idoso';
  if (/\bmiddle-aged\b/i.test(t)) return 'meia';
  return null;
}
type Partes = {corpo: string; cabelo: string; maos: string; pes: string};
const FASES: Record<Fase, Partes> = {
  bebe: {corpo: 'baby proportions with a large head and short limbs', cabelo: 'fine soft baby hair', maos: 'tiny chubby hands with dimpled knuckles and very small nails', pes: 'tiny chubby feet with flat soles'},
  crianca: {corpo: "child's proportions for that age, head large in relation to the body", cabelo: 'fine child hair', maos: 'small soft hands with short fingers and small nails', pes: 'small feet with short toes'},
  adolescente: {corpo: 'teenage proportions for that age', cabelo: 'natural teenage hair', maos: 'smooth hands with natural short nails', pes: 'natural feet'},
  jovem: {corpo: 'adult proportions', cabelo: 'full natural hair with flyaways', maos: 'firm smooth skin on the hands with fine knuckle lines', pes: 'natural adult feet with visible arch'},
  adulto: {corpo: 'adult proportions', cabelo: 'natural hair with flyaways', maos: 'adult hands with visible knuckle lines and faint veins', pes: 'natural adult feet with visible arch and slight tendons'},
  meia: {corpo: 'natural middle-aged body', cabelo: 'natural hair with flyaways', maos: 'middle-aged hands with fine lines and lightly visible veins', pes: 'middle-aged feet with fine lines'},
  idoso: {corpo: 'healthy older body, upright posture', cabelo: 'neat gray hair', maos: 'older hands with soft wrinkles, lightly visible veins and straight well-formed fingers', pes: 'older feet with soft wrinkles and lightly visible veins'},
};
const SEXO: Record<'mulher' | 'homem', {maos: string; pes: string}> = {
  mulher: {maos: 'narrower female hands with slimmer wrists and slightly arched nails', pes: 'narrower female feet'},
  homem: {maos: 'broader male hands, flatter wide nails and some hair on the forearms', pes: 'broader male feet'},
};
const CABELO_DITO = /\b(hair|haired|bald|blonde|gray|grey|curls?|braids?|ponytail)\b/i;
const PES = /\b(feet|foot|barefoot|toes?|sandals|flip-flops)\b/i;
/** Só entra o que vai aparecer: mãos fora do close; pés só descalço, de sandália ou quando pedidos. */
export function anatomia(t: string, idade: number | null, q: {maos: boolean; rosto: boolean; cabelo?: string}) {
  const f = fasePedida(t, idade); if (!f) return [] as string[];
  const p = FASES[f], s = f === 'bebe' || f === 'crianca' || f === 'adolescente' ? null : sexoPedido(t), saida: string[] = [];
  if (f !== 'jovem' && f !== 'adulto') saida.push(p.corpo);
  if (q.rosto && !CABELO_DITO.test(t)) saida.push(f === 'idoso' && q.cabelo ? q.cabelo : p.cabelo, ...(f !== 'idoso' && q.cabelo ? [q.cabelo] : []));
  if (q.maos && !/\bgloves?\b/i.test(t)) saida.push(p.maos, ...(s ? [SEXO[s].maos] : []));
  if (PES.test(t.replace(/head to toe|head and feet/gi, '')) && !/\b(shoes?|boots|sneakers|pumps|loafers|suit)\b/i.test(t)) saida.push(p.pes, 'five toes on each foot', ...(s ? [SEXO[s].pes] : []));
  return saida;
}
