import test from 'node:test';import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {pdfDeImagens,assinarPdf,caminhoSuave,assinaturaValida,limitarLugar,ASSINATURA_EXEMPLO,limparTraco} from './documentoPdf.ts';
// JPEG 1x1 mínimo válido
const JPEG=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=','base64'));
test('escanear: uma página por foto',async()=>{
 const b=await pdfDeImagens([JPEG,JPEG],'Receita');const d=await PDFDocument.load(b);
 assert.equal(d.getPageCount(),2);assert.equal(d.getTitle(),'Receita');
 await assert.rejects(pdfDeImagens([]),/Nenhuma/);
 await assert.rejects(pdfDeImagens([new Uint8Array([1,2,3,4])]),/JPEG nem PNG/);
});
test('traço suave: curvas, não retas',()=>{
 const t=[{x:0,y:0},{x:5,y:3},{x:10,y:0},{x:15,y:3},{x:20,y:0}];
 const d=caminhoSuave([t]);assert.match(d,/^M0 0Q/);assert.equal((d.match(/Q/g)||[]).length,3);
 assert.equal(limparTraco([{x:0,y:0},{x:0.1,y:0.1},{x:3,y:3}]).length,2);
});
test('toque solto não é assinatura; exemplo é',()=>{
 assert.equal(assinaturaValida([[{x:1,y:1}]]),false);assert.equal(assinaturaValida(ASSINATURA_EXEMPLO),true);
});
test('lugar fica dentro da página',()=>{
 const l=limitarLugar({pagina:0,x:0.95,y:-1,largura:2},0.2);assert.equal(l.largura,0.9);assert.ok(Math.abs(l.x-0.1)<1e-9);assert.equal(l.y,0);
});
test('assinar: PDF novo, mesma quantidade de páginas, curva vetorial gravada',async()=>{
 const orig=await pdfDeImagens([JPEG,JPEG]);
 const out=await assinarPdf(orig,ASSINATURA_EXEMPLO,{pagina:1,x:0.5,y:0.7,largura:0.35},'23/12/2026');
 const d=await PDFDocument.load(out);assert.equal(d.getPageCount(),2);assert.ok(out.length>orig.length);
 await assert.rejects(assinarPdf(orig,[[{x:0,y:0}]],{pagina:0,x:0,y:0,largura:0.3}),/Desenhe/);
 await assert.rejects(assinarPdf(orig,ASSINATURA_EXEMPLO,{pagina:5,x:0,y:0,largura:0.3}),/não existe/);
});
