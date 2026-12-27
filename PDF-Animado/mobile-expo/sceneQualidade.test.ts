import test from 'node:test';
import assert from 'node:assert/strict';
import {perfilRender,qualidadeDa,comQualidade,ladoTextura,textoQualidade,QUALIDADES} from './sceneQualidade.ts';
import {blankScene,validateScene} from './sceneModel.ts';
import {redimensionarBicubico} from './profundidadeImagem.ts';

test('Baixa/Média/Alta mudam a imagem de verdade: resolução, antisserrilhado, texturas e anisotropia crescem',()=>{
 for(const render of ['fast','realistic'] as const){
  const [b,m,a]=(['baixa','media','alta'] as const).map(q=>perfilRender(q,render,3));
  assert.ok(b.pixelRatio<m.pixelRatio&&m.pixelRatio<a.pixelRatio,render+' resolução');
  assert.equal(b.msaa,0);assert.equal(m.msaa,4);assert.equal(a.msaa,4);
  assert.ok(b.texturaMax<m.texturaMax&&m.texturaMax<a.texturaMax);
  assert.ok(b.anisotropia<m.anisotropia&&m.anisotropia<a.anisotropia);
 }
 // densidade da tela limita a resolução (não desenha mais pixels do que a tela tem)
 assert.equal(perfilRender('alta','realistic',2).pixelRatio,2);assert.equal(perfilRender('media','fast',1).pixelRatio,1);
 // limite de anisotropia da GPU respeitado
 assert.equal(perfilRender('alta','fast',3,8).anisotropia,8);
});

test('Renderização Rápida/Realista continua: sombras e tons de cinema só na Realista, mapa de sombra pela qualidade; Alta+Realista = Realista de antes',()=>{
 for(const [,q] of QUALIDADES){assert.equal(perfilRender(q,'fast',3).sombra.ativa,false);assert.equal(perfilRender(q,'fast',3).tonsCinema,false);assert.equal(perfilRender(q,'realistic',3).sombra.ativa,true);assert.equal(perfilRender(q,'realistic',3).tonsCinema,true)}
 const s=(q:'baixa'|'media'|'alta')=>perfilRender(q,'realistic',3).sombra;
 assert.ok(s('baixa').mapa<s('media').mapa&&s('media').mapa<s('alta').mapa);
 const antes=perfilRender('alta','realistic',3);assert.deepEqual({r:antes.pixelRatio,msaa:antes.msaa,mapa:antes.sombra.mapa,raio:antes.sombra.raio},{r:3,msaa:4,mapa:2048,raio:6});
 assert.equal(perfilRender('alta','fast',3).pixelRatio,2); // Rápida de antes: até 2×
});

test('qualidade fica salva na cena, cenas antigas seguem a malha e o valor é validado',()=>{
 const c=blankScene();assert.equal(qualidadeDa(c),'alta');assert.equal(qualidadeDa({...c,detail:'fast'}),'baixa');
 const m=validateScene(comQualidade(c,'media'));assert.equal(m.quality,'media');assert.equal(m.detail,'detailed');
 const b=validateScene(comQualidade(c,'baixa'));assert.equal(b.detail,'fast');
 assert.deepEqual(JSON.parse(JSON.stringify(m)).quality,'media');
 assert.throws(()=>validateScene({...c,quality:'ultra' as never}),/Cena 3D inválida/);
 assert.match(textoQualidade('baixa','fast',3),/1,0×.*sem suavizar.*512 px/);
 assert.match(textoQualidade('alta','realistic',3),/3,0×.*bordas suavizadas.*4096 px.*sombra 2048/);
});

test('textura maior que o limite é reduzida mantendo a proporção (o mesmo bicúbico usado no aparelho)',()=>{
 assert.deepEqual(ladoTextura(4000,2000,1024),{largura:1024,altura:512,reduzida:true});
 assert.deepEqual(ladoTextura(800,600,1024),{largura:800,altura:600,reduzida:false});
 const w=64,h=32,data=new Uint8Array(w*h*4);for(let i=0;i<w*h;i++){data[i*4]=(i%w)*4;data[i*4+3]=255}
 const l=ladoTextura(w,h,16),r=redimensionarBicubico({width:w,height:h,data},l.largura,l.altura);
 assert.equal(r.width,16);assert.equal(r.height,8);assert.ok(r.data[0]<r.data[(15)*4],'gradiente preservado');
});
