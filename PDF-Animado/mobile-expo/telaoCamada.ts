// Telão 3D como camada do Animar e do PDF Animado (lógica pura, testada no Node).
import {DURACAO_MS, NOME_PERSONAGEM, type Personagem} from './telaoCena.ts';
import {validate, type Layer, type Timeline} from './timelineModel.ts';
import type {TimedAudio} from './timedAudio.ts';
import type {CenaCriada} from './telaoCriado.ts';

export function camadaTelao(id: string, personagem: Personagem, inicio = 0, fim = DURACAO_MS[personagem]): Layer {
  return {id, name: 'Telão 3D: ' + NOME_PERSONAGEM[personagem], text: '', kind: 'telao3d', telao3d: {personagem}, visible: true, start: inicio, end: fim, tracks: {}};
}

/** Faixa de som do telão (WAV sintetizado, uma volta do laço) começando em `inicio`, cortada no fim da animação. */
export function faixaSomTelao(id: string, personagem: Personagem, somUri: string, inicio: number, duracaoTotal: number): TimedAudio | null {
  const fonte = DURACAO_MS[personagem], cabe = Math.min(fonte, duracaoTotal - inicio);
  if (!(cabe > 0)) return null;
  return {id, title: 'Som do Telão 3D (' + NOME_PERSONAGEM[personagem] + ')', kind: 'EFFECT', localPath: somUri, startMs: inicio, sourceDurationMs: fonte, sourceInMs: 0, sourceOutMs: cabe, volume: 1, muted: false};
}

/** Animação pronta (9:16, 30 qps, fundo preto do telão) com o telão e, se houver, o som. */
export function linhaDoTempoTelao(personagem: Personagem, somUri: string | null, id = 'telao-' + Date.now().toString(36)): Timeline {
  const d = DURACAO_MS[personagem], som = somUri ? faixaSomTelao(id + '-som', personagem, somUri, 0, d) : null;
  return validate({duration: d, layers: [camadaTelao(id, personagem)], ...(som ? {media: [som]} : {}), settings: {fps: 30, background: '#030507', aspect: '9:16'}});
}

/** Acrescenta o telão numa animação existente do Animar (a camada ocupa do cursor até o fim, no máximo uma volta). */
export function acrescentarTelao(t: Timeline, id: string, personagem: Personagem, cursor: number, somUri: string | null): Timeline {
  const inicio = Math.max(0, Math.min(t.duration - 1, Math.round(cursor))), fim = Math.min(t.duration, inicio + DURACAO_MS[personagem]);
  const media = [...(t.media ?? [])], som = somUri ? faixaSomTelao(id + '-som', personagem, somUri, inicio, t.duration) : null;
  if (som && media.length < 12) media.push(som);
  return validate({...t, layers: [...t.layers, camadaTelao(id, personagem, inicio, fim)], ...(media.length ? {media} : {})});
}

// ---------- Telão 3D criado pela pessoa ("Criar meu Telão 3D") ----------
/** Camada com a cena criada; `folha` é a folha de imagens dos elementos (PNG local). */
export function camadaTelaoCriado(id: string, cena: CenaCriada, folha: string, inicio = 0, fim = cena.duracaoMs): Layer {
  const nome = cena.elementos.map(e => e.nome).join(', ');
  return {id, name: 'Telão 3D: ' + (nome.length > 40 ? nome.slice(0, 39) + '…' : nome), text: '', kind: 'telao3d', telao3d: {criado: cena}, image: folha, visible: true, start: inicio, end: fim, tracks: {}};
}
/** Faixa de som da cena criada (WAV de uma volta), começando em `inicio`. */
export function faixaSomCriado(id: string, cena: CenaCriada, somUri: string, inicio: number, duracaoTotal: number): TimedAudio | null {
  const fonte = cena.duracaoMs, cabe = Math.min(fonte, duracaoTotal - inicio);
  if (!(cabe > 0)) return null;
  return {id, title: 'Som do Telão 3D criado', kind: 'EFFECT', localPath: somUri, startMs: inicio, sourceDurationMs: fonte, sourceInMs: 0, sourceOutMs: cabe, volume: 1, muted: false};
}
/** Animação pronta (9:16, 30 qps, fundo preto do telão) com a cena criada e, se houver, o som. */
export function linhaDoTempoCriado(cena: CenaCriada, folha: string, somUri: string | null, id = 'telao-' + Date.now().toString(36)): Timeline {
  const som = somUri ? faixaSomCriado(id + '-som', cena, somUri, 0, cena.duracaoMs) : null;
  return validate({duration: cena.duracaoMs, layers: [camadaTelaoCriado(id, cena, folha)], ...(som ? {media: [som]} : {}), settings: {fps: 30, background: '#030507', aspect: '9:16'}});
}
/** Acrescenta a cena criada numa animação existente do Animar (do cursor até o fim, no máximo uma volta). */
export function acrescentarCriado(t: Timeline, id: string, cena: CenaCriada, folha: string, cursor: number, somUri: string | null): Timeline {
  const inicio = Math.max(0, Math.min(t.duration - 1, Math.round(cursor))), fim = Math.min(t.duration, inicio + cena.duracaoMs);
  const media = [...(t.media ?? [])], som = somUri ? faixaSomCriado(id + '-som', cena, somUri, inicio, t.duration) : null;
  if (som && media.length < 12) media.push(som);
  return validate({...t, layers: [...t.layers, camadaTelaoCriado(id, cena, folha, inicio, fim)], ...(media.length ? {media} : {})});
}
