// Telão 3D levado do Criar em 3D para o Animar: guardado aqui até o Animar abrir e acrescentar a camada.
import type {Timeline} from './timelineModel.ts';
import {layerKind} from './timelineModel.ts';
import type {Personagem} from './telaoCena.ts';
import type {CenaCriada} from './telaoCriado.ts';
export type TelaoEntregue = {personagem: Personagem; som: string | null} | {criado: CenaCriada; folha: string; som: string | null};
let pendente: (TelaoEntregue & {em: number}) | null = null;
export function entregarTelao(t: Timeline, agora = Date.now()) {
  const l = t.layers.find(x => layerKind(x) === 'telao3d');
  if (!l?.telao3d) throw Error('Animação sem Telão 3D.');
  const som = t.media?.[0]?.localPath ?? null;
  pendente = l.telao3d.criado ? {criado: l.telao3d.criado, folha: l.image!, som, em: agora} : {personagem: l.telao3d.personagem!, som, em: agora};
}
/** Devolve uma única vez (válido por 10 minutos). */
export function retirarTelao(agora = Date.now()): TelaoEntregue | null {
  const p = pendente; pendente = null;
  if (!p || agora - p.em > 600000) return null;
  const {em: _em, ...resto} = p; return resto;
}
