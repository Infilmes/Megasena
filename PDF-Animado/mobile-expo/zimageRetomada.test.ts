import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {PEDACO, proximoPedaco, respostaDoPedaco, retomarDe} from './zimageModelo.ts';

test('pedaços cobrem o arquivo inteiro, sem buraco nem sobra', () => {
  for (const total of [1, 5, PEDACO - 1, PEDACO, PEDACO + 1, 458077648]) {
    let feito = 0, n = 0;
    for (let p = proximoPedaco(feito, total); p; p = proximoPedaco(feito, total)) {
      assert.equal(p.inicio, feito); assert.ok(p.bytes > 0 && p.bytes <= PEDACO);
      assert.equal(p.cabecalho, 'bytes=' + p.inicio + '-' + p.fim);
      feito += p.bytes; n++;
    }
    assert.equal(feito, total); assert.equal(n, Math.ceil(total / PEDACO));
  }
  assert.throws(() => proximoPedaco(-1, 10));
});

test('resposta do servidor: 206 soma, 200 inteiro troca, resto é erro', () => {
  const p = proximoPedaco(100, 1000, 300)!;
  assert.equal(respostaDoPedaco(206, 300, p, 1000), 'somar');
  assert.equal(respostaDoPedaco(200, 1000, p, 1000), 'inteiro');
  assert.throws(() => respostaDoPedaco(206, 299, p, 1000), /inesperada/);
  assert.throws(() => respostaDoPedaco(200, 300, p, 1000), /inesperada/);
  assert.throws(() => respostaDoPedaco(416, 0, p, 1000), /416/);
  assert.throws(() => respostaDoPedaco(404, 300, p, 1000));
});

test('retomada: continua do tamanho do .parte; parte estranha recomeça', () => {
  assert.equal(retomarDe(0, 100), 0);
  assert.equal(retomarDe(64, 100), 64);
  assert.equal(retomarDe(100, 100), 0);
  assert.equal(retomarDe(150, 100), 0);
});

test('baixa interrompida duas vezes e continuada chega ao mesmo SHA-256', () => {
  const original = randomBytes(1000), tam = 128;
  let parte = Buffer.alloc(0);
  // simula servidor com Range; a "internet cai" depois de 2 e de 5 pedaços
  for (const quedaApos of [2, 3, Infinity]) {
    let feito = retomarDe(parte.length, original.length), k = 0;
    for (let p = proximoPedaco(feito, original.length, tam); p && k < quedaApos; p = proximoPedaco(feito, original.length, tam), k++) {
      const corpo = original.subarray(p.inicio, p.fim + 1);
      assert.equal(respostaDoPedaco(206, corpo.length, p, original.length), 'somar');
      parte = Buffer.concat([parte, corpo]); feito += p.bytes;
    }
  }
  assert.equal(createHash('sha256').update(parte).digest('hex'), createHash('sha256').update(original).digest('hex'));
});

test('react-native-fast-tflite lê o .tflite local por mmap (iOS e Android), correção idempotente', {skip: !existsSync('node_modules/react-native-fast-tflite')}, () => {
  execFileSync(process.execPath, ['scripts/patch-fast-tflite-mmap.mjs']);
  const ios = readFileSync('node_modules/react-native-fast-tflite/ios/HybridAssetLoader.swift', 'utf8');
  const and = readFileSync('node_modules/react-native-fast-tflite/android/src/main/java/com/margelo/nitro/tflite/HybridAssetLoader.kt', 'utf8');
  assert.match(ios, /mmap\(nil, size, PROT_READ, MAP_PRIVATE, fd, 0\)/);
  assert.match(ios, /ArrayBuffer\.wrap\(dataWithoutCopy: pointer/);
  assert.match(and, /FileChannel\.MapMode\.READ_ONLY/);
  assert.equal(ios.split('PDF Animado: mmap').length, 2);
  assert.match(readFileSync('scripts/correcoes-nativas.mjs', 'utf8'), /patch-fast-tflite-mmap\.mjs/);
});
