// Quais vozes o app mostra: as da PMI quando houver alguma aprovada; senão, as 42 do motor anterior.
// Por dentro, as da PMI têm número fixo de 101 a 111, para a escolha guardada nunca apontar para outra pessoa.
import { VOZES_PMI, vozesDisponiveis, bytesDoMotor, type FichaPmi, type LetraVoz } from './vozesPmiLogica.ts';
import * as antigas from './vozesRapidoLogica.ts';

const BASE = 101;
export const usaPmi = (aprovadas?: readonly LetraVoz[]) => vozesDisponiveis(aprovadas).length > 0;
export const fichaPmi = (voz: number): FichaPmi | null => VOZES_PMI[voz - BASE] ?? null;
export const numeroPmi = (id: LetraVoz) => BASE + VOZES_PMI.findIndex(v => v.id === id);
export const listaVozes = (aprovadas?: readonly LetraVoz[]) => usaPmi(aprovadas) ? vozesDisponiveis(aprovadas).map(v => numeroPmi(v.id)) : antigas.listaVozes();
export const nomeVoz = (voz: number) => fichaPmi(voz)?.nome ?? antigas.nomeVoz(voz);
export const rotuloVoz = (voz: number) => fichaPmi(voz)?.nome ?? antigas.rotuloVoz(voz);
export const vozValida = (voz: number, aprovadas?: readonly LetraVoz[]) => listaVozes(aprovadas).includes(voz);
export const totalVozes = () => listaVozes().length;
/** Número que o motor em uso entende. */
export function falanteDaVoz(voz: number, aprovadas?: readonly LetraVoz[]): number {
  if (!vozValida(voz, aprovadas)) throw Error('Escolha uma voz da lista.');
  return fichaPmi(voz) ? voz : antigas.falanteDaVoz(voz);
}
/** Escolha guardada; se a voz não existir mais, volta para a primeira da lista. */
export function vozGuardada(json: string | null | undefined, aprovadas?: readonly LetraVoz[]): number {
  try { const v = JSON.parse(json ?? '').voz; if (vozValida(v, aprovadas)) return v; } catch { /* nada guardado */ }
  return listaVozes(aprovadas)[0];
}
export const tamanhoVozes = () => usaPmi() ? (bytesDoMotor() / 1e9).toFixed(1).replace('.', ',') + ' GB' : '270 MB';
