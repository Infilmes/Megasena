import assert from 'node:assert/strict';import test from 'node:test';
import {placeApproved} from './approvedCanvas.ts';
const D={width:941,height:1672};
const V=[{source:1,width:1035,height:2300,offsetX:47,offsetY:314},{source:2,width:2943,height:1839,offsetX:1001,offsetY:84}];
const safe={top:24,bottom:24,left:0,right:0};
test('celular comprido escolhe a versão alta e o layout fica inteiro na área livre',()=>{
 const p=placeApproved(V,D,{width:412,height:915},safe);assert.equal(p.variant.source,1);
 const x0=p.left+p.variant.offsetX*p.scale,y0=p.top+p.variant.offsetY*p.scale;
 assert.ok(x0>=-0.01&&y0>=24-0.01&&x0+D.width*p.scale<=412.01&&y0+D.height*p.scale<=915-24+0.01);
 assert.ok(p.left<=0.01&&p.top<=0.01);
});
test('tablet deitado escolhe a versão larga e cobre a tela',()=>{
 const p=placeApproved(V,D,{width:1280,height:800},safe);assert.equal(p.variant.source,2);
 assert.ok(p.variant.width*p.scale>=1279&&p.left<=0.01);
});
