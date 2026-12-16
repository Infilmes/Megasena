import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {TokenizadorQwen, dividir} from './zimageTokenizer.ts';
const pasta = process.env.ZIMAGE_PASTA!;
test('tokenizador TypeScript igual ao tokenizers do run.py', () => {
  const tok = new TokenizadorQwen(readFileSync(join(pasta, 'vocab.json'), 'utf8'), readFileSync(join(pasta, 'merges.txt'), 'utf8'));
  const ref = JSON.parse(readFileSync(join(pasta, 'tokens-referencia.json'), 'utf8')) as {texto: string; ids: number[]}[];
  for (const r of ref) assert.deepEqual(tok.codificar(r.texto), r.ids, r.texto);
  assert.equal(dividir('Olá,  mundo!\n\nÉ 2026.').join(''), 'Olá,  mundo!\n\nÉ 2026.');
});
