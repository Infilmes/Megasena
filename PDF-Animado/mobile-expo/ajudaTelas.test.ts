import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {AJUDA_ILUSTRAR,textoAjuda} from './ajudaTelas.ts';
test('ajuda do Ilustrar cobre cada controle da tela',()=>{
 const t=textoAjuda(AJUDA_ILUSTRAR).toLowerCase();
 const tipo=/export type Acao=([^;]+);/.exec(readFileSync(join(import.meta.dirname,'IlustrarLimpo.tsx'),'utf8'))![1];
 const acoes=[...tipo.matchAll(/'([a-zA-Z]+)'/g)].map(m=>m[1]).filter(a=>a!=='ajuda');
 const palavra:Record<string,string>={voltar:'voltar',microfone:'microfone',referencia:'referência',removerReferencia:'tira a referência',enviar:'enviar',gerar:'gerar',verMais:'ver mais',variar:'variar',editar:'editar',aprimorar:'aprimorar',salvar:'salvar',exportar:'exportar'};
 for(const a of acoes){assert.ok(palavra[a],'ação nova sem ajuda: '+a);assert.ok(t.includes(palavra[a]),a)}
 assert.ok(t.split('\n').every(l=>l.length<260),'linhas curtas');
});
