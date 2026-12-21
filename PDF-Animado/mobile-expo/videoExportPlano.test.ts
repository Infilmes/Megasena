import assert from 'node:assert/strict';
import test from 'node:test';
import {bitratePara, nomeDoVideo, repetirVolta, tamanhoDaCaptura, tamanhoSaida, temposDosQuadros, trabalhoVideo, trechosDeAudio, validarTrabalho, textoProgresso, VIDEO_MAX_MS} from './videoExportPlano.ts';
import type {TimedAudio} from './timedAudio.ts';

test('tamanho do MP4 por proporção: múltiplos de 16 e proporção preservada', () => {
  assert.deepEqual(tamanhoSaida('9:16'), {largura: 720, altura: 1280});
  assert.deepEqual(tamanhoSaida('16:9'), {largura: 1280, altura: 720});
  assert.deepEqual(tamanhoSaida('1:1'), {largura: 720, altura: 720});
  assert.deepEqual(tamanhoSaida('4:5'), {largura: 720, altura: 896});
  assert.deepEqual(tamanhoSaida('9:16', 1080), {largura: 1088, altura: 1920});
  for (const p of ['9:16', '16:9', '1:1', '4:5']) for (const lado of [720, 1080]) {
    const t = tamanhoSaida(p, lado);
    assert.equal(t.largura % 16, 0); assert.equal(t.altura % 16, 0);
    assert.ok(Math.max(t.largura, t.altura) <= 1920);
    const [a, b] = p.split(':').map(Number);
    assert.ok(Math.abs(t.largura / t.altura - a / b) < 0.02, p + ' ' + lado);
  }
  assert.throws(() => tamanhoSaida('x'), /Proporção/);
  assert.deepEqual(tamanhoDaCaptura(1080, 608), {largura: 1088, altura: 608});
  assert.deepEqual(tamanhoDaCaptura(4000, 2000), {largura: 1920, altura: 960});
});

test('instantes dos quadros seguem fps e duração do Animar', () => {
  const t = temposDosQuadros(10000, 30);
  assert.equal(t.length, 300);
  assert.equal(t[0], 0); assert.equal(t[1], 33); assert.equal(t[3], 100); assert.equal(t[299], 9967);
  assert.equal(temposDosQuadros(1000, 24).length, 24);
  assert.equal(temposDosQuadros(1001, 24).length, 25);
  assert.throws(() => temposDosQuadros(10000, 31), /Quadros por segundo/);
  assert.throws(() => temposDosQuadros(VIDEO_MAX_MS + 1, 30), /10 minutos/);
  assert.throws(() => temposDosQuadros(0, 30), /10 minutos/);
});

test('faixas de áudio: mudas e volume zero saem, trecho é cortado no fim do vídeo', () => {
  const base: TimedAudio = {id: 'a', title: 'Trilha', kind: 'SOUNDTRACK', localPath: 'file:///doc/a.mp3', startMs: 2000, sourceDurationMs: 60000, sourceInMs: 1000, sourceOutMs: 21000, volume: 0.8, muted: false};
  const r = trechosDeAudio([base, {...base, id: 'b', muted: true}, {...base, id: 'c', volume: 0}, {...base, id: 'd', startMs: 10000}, {...base, id: 'v', kind: 'VIDEO', localPath: 'file:///doc/v.mp4', startMs: 0, sourceInMs: 0, sourceOutMs: 3000, volume: 1}], 10000);
  assert.deepEqual(r, [
    {uri: 'file:///doc/a.mp3', inicioMs: 2000, deMs: 1000, ateMs: 9000, volume: 0.8},
    {uri: 'file:///doc/v.mp4', inicioMs: 0, deMs: 0, ateMs: 3000, volume: 1},
  ]);
});

test('órbita 3D: volta repetida até pelo menos 6 s', () => {
  const v = repetirVolta(36, 30);
  assert.equal(v.length, 180);
  assert.equal(v[35], 35); assert.equal(v[36], 0);
  assert.equal(repetirVolta(72, 30).length, 216);
  assert.equal(repetirVolta(360, 30).length, 360);
  assert.throws(() => repetirVolta(1, 30), /quadros/);
});

test('trabalho completo é validado antes de ir ao módulo nativo', () => {
  const quadros = Array.from({length: 60}, (_, i) => 'file:///cache/q-' + i + '.jpg');
  const job = trabalhoVideo({quadros, fps: 30, largura: 720, altura: 1280, duracaoMs: 2000, saida: 'file:///doc/videos/a.mp4', media: [{id: 'n', title: 'Narração', kind: 'NARRATION', localPath: 'file:///doc/n.m4a', startMs: 500, sourceDurationMs: 5000, sourceInMs: 0, sourceOutMs: 5000, volume: 1, muted: false}]});
  assert.equal(job.bitrate, bitratePara(720, 1280, 30));
  assert.equal(job.bitrate, 2764800);
  assert.deepEqual(job.audio, [{uri: 'file:///doc/n.m4a', inicioMs: 500, deMs: 0, ateMs: 1500, volume: 1}]);
  assert.throws(() => validarTrabalho({...job, largura: 721}), /Tamanho/);
  assert.throws(() => validarTrabalho({...job, saida: 'https://x/a.mp4'}), /Destino/);
  assert.throws(() => validarTrabalho({...job, saida: 'file:///doc/a.mov'}), /Destino/);
  assert.throws(() => validarTrabalho({...job, quadros: []}), /Nenhum quadro/);
  assert.throws(() => validarTrabalho({...job, quadros: [...quadros, ...quadros]}), /Quadros demais/);
  assert.throws(() => validarTrabalho({...job, quadros: ['https://x/q.jpg']}), /fora do aparelho/);
  assert.throws(() => validarTrabalho({...job, audio: [{uri: 'file:///a.mp3', inicioMs: 1900, deMs: 0, ateMs: 500, volume: 1}]}), /áudio inválida/);
  assert.equal(bitratePara(100, 100, 12), 1_000_000);
  assert.equal(bitratePara(1920, 1088, 60), 12_000_000);
});

test('nome do arquivo e textos de progresso', () => {
  assert.equal(nomeDoVideo('Órbita 3D', new Date('2026-12-16T10:20:30.400Z')), 'orbita-3d-2026-12-16T10-20-30.mp4');
  assert.equal(textoProgresso('quadros', 30, 300), 'Preparando quadro 30 de 300 (10%)');
  assert.equal(textoProgresso('video', 150, 300), 'Montando o vídeo: 50%');
  assert.equal(textoProgresso('audio', 1, 1), 'Juntando o som: 100%');
});
