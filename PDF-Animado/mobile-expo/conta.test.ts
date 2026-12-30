import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {acessoCriador, configLoja, idsDosProdutos, periodoDoProduto, reais, resumirCompra, sessaoDaApple, textoAcesso, validarCache, validarConfig, validarSessao, nomeParaMostrar, type ConfigLoja} from './contaPlanos.ts';
import {legalData} from './creatorLegalData.ts';
import {gruposDeLicencas, resumoLicencas, textoDaLicenca, type ListaLicencas} from './licencas.ts';

const DIA = 86_400_000, agora = Date.parse('2026-12-16T12:00:00Z');
const ativa: ConfigLoja = {...configLoja, ativa: true};

test('produtos configuráveis batem com os preços aprovados e a loja começa desativada', () => {
  assert.equal(configLoja.ativa, false);
  assert.equal(configLoja.planos.mensal.precoReferenciaCentavos, legalData.plan.monthlyCents);
  assert.equal(configLoja.planos.anual.precoReferenciaCentavos, legalData.plan.annualCents);
  assert.equal(reais(7990), 'R$ 79,90');
  assert.deepEqual(idsDosProdutos(configLoja, 'ios'), ['com.aistudio.pdfanimado.criador.mensal', 'com.aistudio.pdfanimado.criador.anual']);
  assert.deepEqual(idsDosProdutos(configLoja, 'android'), ['criador_mensal', 'criador_anual']);
  assert.equal(periodoDoProduto(configLoja, 'criador_anual'), 'anual');
  assert.equal(periodoDoProduto(configLoja, 'outro'), null);
  assert.throws(() => validarConfig({...configLoja, planos: {...configLoja.planos, mensal: {ios: 'a b', android: 'x', precoReferenciaCentavos: 1}}}), /mensal/);
});

test('sem conta Apple paga (loja desativada) o app libera a criação sem compra', () => {
  const a = acessoCriador(configLoja, null, agora);
  assert.deepEqual(a, {criador: true, motivo: 'loja-desativada'});
  assert.match(textoAcesso(a), /liberados/);
});

test('loja ativa: assinatura confirmada, vencida, pendente e uso sem internet', () => {
  const mensal = resumirCompra({productId: 'com.aistudio.pdfanimado.criador.mensal', purchaseState: 'purchased', transactionDate: agora - 5 * DIA, expirationDateIOS: agora + 20 * DIA});
  assert.deepEqual(acessoCriador(ativa, null, agora), {criador: false, motivo: 'sem-assinatura'});
  assert.deepEqual(acessoCriador(ativa, {compras: [mensal], verificadoEm: agora - 1000}, agora), {criador: true, motivo: 'assinatura-ativa', periodo: 'mensal', expiraEm: agora + 20 * DIA});
  // Sem internet há 3 dias: vale a última confirmação por 7 dias.
  assert.deepEqual(acessoCriador(ativa, {compras: [mensal], verificadoEm: agora - 3 * DIA}, agora), {criador: true, motivo: 'sem-internet', periodo: 'mensal', ate: agora + 4 * DIA});
  assert.deepEqual(acessoCriador(ativa, {compras: [mensal], verificadoEm: agora - 8 * DIA}, agora), {criador: false, motivo: 'verificacao-vencida'});
  const vencida = {...mensal, expiraEm: agora - 1};
  assert.deepEqual(acessoCriador(ativa, {compras: [vencida], verificadoEm: agora}, agora), {criador: false, motivo: 'sem-assinatura'});
  const pendente = resumirCompra({productId: 'criador_anual', purchaseState: 'pending', transactionDate: agora});
  assert.deepEqual(acessoCriador(ativa, {compras: [pendente], verificadoEm: agora}, agora), {criador: false, motivo: 'pagamento-pendente'});
  // Android não informa validade: compra "purchased" devolvida pela loja vale enquanto a loja a listar.
  const android = resumirCompra({productId: 'criador_anual', purchaseState: 'purchased', transactionDate: agora});
  assert.equal(android.expiraEm, null);
  assert.equal(acessoCriador(ativa, {compras: [vencida, android], verificadoEm: agora}, agora).criador, true);
  // Produto de outro app não libera.
  assert.equal(acessoCriador(ativa, {compras: [{...android, productId: 'outro'}], verificadoEm: agora}, agora).criador, false);
  assert.equal(validarCache({compras: [mensal], verificadoEm: agora})?.compras.length, 1);
  assert.equal(validarCache({compras: [{productId: 1}], verificadoEm: agora}), null);
  assert.equal(resumirCompra({productId: 'x', purchaseState: 'estranho', transactionDate: NaN}).estado, 'unknown');
});

test('Entrar com Apple: nome e e-mail só vêm no primeiro acesso e ficam guardados', () => {
  const primeira = sessaoDaApple({user: '001.abc', email: 'a@privaterelay.appleid.com', fullName: {givenName: 'Maria', familyName: 'Silva'}}, null, new Date(agora));
  assert.deepEqual(primeira, {provedor: 'apple', id: '001.abc', nome: 'Maria Silva', email: 'a@privaterelay.appleid.com', entrouEm: '2026-12-16T12:00:00.000Z'});
  const segunda = sessaoDaApple({user: '001.abc', email: null, fullName: null}, primeira, new Date(agora + DIA));
  assert.equal(segunda.nome, 'Maria Silva'); assert.equal(segunda.email, 'a@privaterelay.appleid.com');
  const outra = sessaoDaApple({user: '002.xyz'}, primeira);
  assert.equal(outra.nome, ''); assert.equal(nomeParaMostrar(outra), 'Conta Apple');
  assert.throws(() => sessaoDaApple({user: ''}, null), /Apple/);
  assert.deepEqual(validarSessao(JSON.parse(JSON.stringify(primeira))), primeira);
  assert.equal(validarSessao({provedor: 'google', id: 'x'}), null);
});

test('licenças de terceiros geradas do package.json/node_modules com NOTICE do Rápido, Poppins OFL e modelos de IA', () => {
  const l = JSON.parse(readFileSync(import.meta.dirname + '/licencasTerceiros.json', 'utf8')) as ListaLicencas;
  const deps = Object.keys(JSON.parse(readFileSync(import.meta.dirname + '/package.json', 'utf8')).dependencies);
  for (const d of deps) assert.ok(l.pacotes.some(p => p.nome === d), 'falta ' + d);
  assert.ok(l.pacotes.length > 100);
  const grupos = gruposDeLicencas(l);
  assert.deepEqual(grupos.map(g => g.titulo), ['Modelos de IA', 'Motores', 'Fontes', 'Bibliotecas de código aberto']);
  const rapido = l.outros.find(o => o.nome.startsWith('Rápido TTS'))!;
  assert.match(textoDaLicenca(l, rapido), /Apache License[\s\S]*Version 2\.0/);
  assert.match(textoDaLicenca(l, rapido), /42 vozes/);
  const poppins = l.outros.find(o => o.nome.startsWith('Poppins'))!;
  assert.match(textoDaLicenca(l, poppins), /SIL OPEN FONT LICENSE/i);
  assert.ok(l.outros.some(o => /Depth Anything/.test(o.nome)));
  const three = l.pacotes.find(p => p.nome === 'three')!;
  assert.match(textoDaLicenca(l, three), /three\.js authors/i);
  assert.deepEqual(gruposDeLicencas(l, 'poppins').map(g => g.itens.length), [1]);
  assert.equal(gruposDeLicencas(l, 'rapido')[0].itens.length, 1);
  assert.equal(gruposDeLicencas(l, 'voxcpm')[0].itens.length, 1);
  assert.equal(resumoLicencas(l)[0].licenca, 'MIT');
  // Todo item tem texto ou declara a licença.
  for (const p of [...l.outros, ...l.pacotes]) assert.ok(p.licenca && (p.texto === null || l.textos[p.texto]));
});
