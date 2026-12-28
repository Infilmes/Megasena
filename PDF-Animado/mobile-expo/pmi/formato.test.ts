import test from 'node:test';import assert from 'node:assert/strict';import {formatoDe,medidasDe,fileiras} from './formato.ts';
test('faixas aprovadas: celular 320-599, tablet 600-1099, computador 1100+',()=>{for(const w of [320,360,390,430,599])assert.equal(formatoDe(w),'celular');for(const w of [600,768,820,1024,1099])assert.equal(formatoDe(w),'tablet');for(const w of [1100,1280,1440,1920,2560,3840])assert.equal(formatoDe(w),'desktop')});
test('escala tem limites: nada fica minúsculo nem gigante',()=>{for(let w=300;w<=5200;w+=20){const k=medidasDe(w).k;assert.ok(k>=.84&&k<=1.7)}});
test('fileiras preserva ordem e todos os itens',()=>{assert.deepEqual(fileiras([1,2,3,4,5],2),[[1,2],[3,4],[5]]);assert.deepEqual(fileiras([],3),[])});
