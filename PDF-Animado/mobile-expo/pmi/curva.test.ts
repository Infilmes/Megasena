import test from 'node:test';import assert from 'node:assert/strict';
import {controles,moverPonto,mudarNumero,pontoPerto,EQUIVALENTE} from './curva.ts';import {curve,ease,type Easing} from '../timelineModel.ts';
test('pontos de controle desenham a mesma curva das quatro opções com nome',()=>{for(const e of ['linear','in','out'] as Easing[])for(let x=0;x<=1;x+=.05)assert.ok(Math.abs(curve(x,EQUIVALENTE[e])-ease(x,e))<.002,e+' '+x);for(let x=0;x<=1;x+=.05)assert.ok(Math.abs(curve(x,EQUIVALENTE.inout)-ease(x,'inout'))<.05)});
test('arrastar muda só o ponto pego e respeita 0 a 1',()=>{const c=controles('linear');assert.equal(pontoPerto(c,.3,.3,.1,.1),0);assert.equal(pontoPerto(c,.7,.7,.1,.1),1);assert.equal(pontoPerto(c,.05,.95,.1,.1),null);
 assert.deepEqual(moverPonto([.1,.2,.3,.4],0,-3,2),[0,1,.3,.4]);assert.deepEqual(moverPonto([.1,.2,.3,.4],1,.555,.5),[.1,.2,.56,.5]);assert.deepEqual(mudarNumero([.1,.2,.3,.4],2,NaN),[.1,.2,0,.4])});
