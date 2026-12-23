// "Criar meu Telão 3D": a pessoa descreve QUALQUER coisa em português e o app monta a cena 3D a olho nu.
// Testa a leitura da descrição (sem catálogo), a edição da lista, o recorte do fundo com profundidade,
// a cena criada (validação), a cena 3D com three de verdade (sem GPU): fios que escorrem e passam da
// moldura, objetos que voam para fora da tela, mesmo tempo = mesmo quadro.
import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
import {interpretar,editarElemento,novoElemento,nomeParaMotor,movimentoDaPalavra,MOVIMENTOS} from './telaoInterpretar.ts';
import {recortarObjeto,montarAtlas,otsu} from './telaoRecorte.ts';
import {montarCenaCriada,validarCenaCriada,ajustarCena,sementeDe,type CenaCriada} from './telaoCriado.ts';
import {criarTelaoCriado} from './telaoCriadoCena.ts';
import {naTela,type Three} from './telaoCena.ts';
import type {Imagem} from './profundidadeImagem.ts';
const T=THREE as unknown as Three;
const resumo=(d:string)=>interpretar(d).elementos.map(e=>[e.nome,e.movimento,e.quantidade,e.forma,!!e.ancora]);

test('descrição da proprietária: prato (base), macarrão em fios que sai do prato e escorre, almôndegas voando',()=>{
 const c=interpretar('um prato de macarrão com o macarrão escorrendo saindo da tela e almôndegas voando');
 assert.deepEqual(c.elementos.map(e=>[e.nome,e.movimento,e.forma]),[['prato de macarrão','parado','modelo'],['macarrão','escorrer','fio'],['almôndegas','voar','modelo']]);
 assert.equal(c.elementos[1].ancora,c.elementos[0].id,'o macarrão sai do prato');
 assert.ok(c.elementos[2].quantidade>1,'almôndegas no plural viram várias');
 assert.ok(c.saiDaTela);
 assert.match(c.elementos[2].pedido,/meatball.*plain light gray/i,'pedido em inglês para o Ilustrar, fundo liso');
});

test('qualquer coisa vira elemento (sem catálogo): casa, carro, aeronave, alface, poste, almôndega, e palavras inventadas',()=>{
 assert.deepEqual(resumo('um carro vermelho saindo da tela'),[['carro vermelho','aproximar',1,'modelo',false]]);
 assert.deepEqual(resumo('uma aeronave girando'),[['aeronave','girar',1,'modelo',false]]);
 assert.deepEqual(resumo('alface caindo, um poste parado e cobras escorrendo').map(x=>x.slice(0,2)),[['alface','cair'],['poste','parado'],['cobras','escorrer']]);
 assert.deepEqual(resumo('uma casa com balões voando').map(x=>x.slice(0,3)),[['casa','parado',1],['balões','voar',8]]);
 assert.deepEqual(resumo('três aviões girando e uma chuva de confetes').map(x=>x.slice(0,3)),[['aviões','girar',3],['confetes','chover',16]]);
 assert.deepEqual(resumo('um bolo de chocolate explodindo').map(x=>x.slice(0,2)),[['bolo de chocolate','explodir']]);
 // palavra que nenhum dicionário conhece continua valendo (vai em português para o motor de imagens)
 const x=interpretar('um zabumbofone azul pulando');assert.equal(x.elementos[0].nome,'zabumbofone azul');assert.equal(x.elementos[0].movimento,'pular');assert.match(x.elementos[0].pedido,/zabumbofone azul/);
 assert.equal(nomeParaMotor('moedas de ouro').texto,'gold coin');assert.equal(nomeParaMotor('poste').texto,'street lamp post');
 // palavras parecidas com movimento não confundem: caixa não é cair, girafa não é girar
 assert.equal(movimentoDaPalavra('caixa'),null);assert.equal(movimentoDaPalavra('girafa'),null);assert.equal(movimentoDaPalavra('planeta'),null);
 assert.deepEqual(resumo('uma girafa e uma caixa voando').map(x=>x.slice(0,2)),[['girafa','parado'],['caixa','voar']]);
 assert.throws(()=>interpretar('   '),/Escreva ou dite/);
});

test('a pessoa edita a lista: nome, movimento, quantidade, forma; acrescenta elemento à mão',()=>{
 const [p,m]=interpretar('um prato de macarrão com o macarrão escorrendo').elementos;
 const m2=editarElemento(m,{movimento:'voar',quantidade:5});assert.equal(m2.movimento,'voar');assert.equal(m2.quantidade,5);assert.equal(m2.ancora,p.id);
 const p2=editarElemento(p,{nome:'tigela'});assert.match(p2.pedido,/bowl/);
 assert.throws(()=>editarElemento(m,{quantidade:99}),/Quantidade/);assert.throws(()=>editarElemento(m,{nome:' '}),/nome/);
 assert.throws(()=>editarElemento(m,{movimento:'dançar' as never}),/Movimento/);
 const n=novoElemento('cordas','escorrer');assert.equal(n.forma,'fio');
 for(const mv of MOVIMENTOS)assert.equal(editarElemento(p,{movimento:mv}).movimento,mv);
});

// imagem de teste: objeto colorido em fundo cinza liso (como o Ilustrar desenha) e profundidade do objeto mais perto
function imagemTeste(cor:[number,number,number],fundo:[number,number,number]=[205,205,208]):Imagem{const w=160,px=new Uint8Array(w*w*4);for(let y=0;y<w;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,d=Math.hypot(x-80,(y-86)*1.2)<48;px.set(d?[cor[0]*(1-x/400),cor[1],cor[2],255]:[fundo[0],fundo[1],fundo[2],255],i)}return {width:w,height:w,data:px}}
const profTeste=()=>{const n=new Uint8Array(40*40);for(let y=0;y<40;y++)for(let x=0;x<40;x++)n[y*40+x]=Math.hypot(x-20,(y-21.5)*1.2)<12?Math.round(255-Math.hypot(x-20,y-21)*4):25;return {width:40,height:40,normal:n}};

test('recorte do fundo: separa o objeto pela cor da borda e pela profundidade; grade só do objeto; folha única',()=>{
 const r=recortarObjeto(imagemTeste([200,60,40]),profTeste());
 assert.ok(r.cobertura>.15&&r.cobertura<.45,'cobertura '+r.cobertura);
 assert.ok(r.imagem.width<110&&r.imagem.width>85,'recortado na caixa do objeto: '+r.imagem.width);
 const a=r.imagem.data;assert.equal(a[3],0,'canto transparente');const c=((r.imagem.height>>1)*r.imagem.width+(r.imagem.width>>1))*4;assert.equal(a[c+3],255,'centro opaco');
 assert.match(r.cor,/^#[0-9a-f]{6}$/);assert.ok(parseInt(r.cor.slice(1,3),16)>140,'cor média do objeto (vermelho)');
 assert.equal(otsu([10,10,10,200,200,200]),10);
 // foto da galeria com fundo variado: a profundidade decide
 const g=imagemTeste([90,140,200]);for(let i=0;i<g.width*g.height;i++)if(g.data[i*4+3]&&((i%g.width)+(i/g.width|0))%7<3)g.data.set([40,120,40],i*4);
 assert.ok(recortarObjeto(g,profTeste()).cobertura<.6);
 // fundo e objeto iguais: avisa
 const liso:Imagem={width:64,height:64,data:new Uint8Array(64*64*4).fill(200)};assert.throws(()=>recortarObjeto(liso,{width:4,height:4,normal:new Uint8Array(16).fill(100)}),/objeto/);
 const {atlas,posicoes}=montarAtlas([r.imagem,r.imagem,r.imagem]);assert.equal(atlas.width,768);assert.equal(atlas.height,256);assert.equal(posicoes[2].x,514);
});

/** Caminho "Foto da IA" (Ilustrar + profundidade + recorte): os elementos sólidos são trocados para relevo. */
async function cenaTeste(desc='um prato de macarrão com o macarrão escorrendo saindo da tela e almôndegas voando'){
 const cores:[number,number,number][]=[[230,230,232],[240,200,90],[150,60,40],[200,30,30]];let k=0,chamadas:string[]=[];
 const d=interpretar(desc);d.elementos=d.elementos.map(e=>e.forma==='modelo'?editarElemento(e,{forma:'relevo'}):e);
 const r=await montarCenaCriada(d,{},{ilustrar:async(p,s)=>{chamadas.push(p+'#'+s);return imagemTeste(cores[k++%4],[198,198,200])},profundidade:async()=>profTeste()});
 return {...r,chamadas};
}

test('cena criada: cada elemento ilustrado (fundo neutro), recortado e com profundidade; validação de tudo que vem de fora',async()=>{
 const {cena,atlas,chamadas}=await cenaTeste();
 assert.equal(chamadas.length,2,'prato e almôndegas pelo Ilustrar; os fios do macarrão são montados no aparelho (cor pelo nome)');assert.equal(cena.elementos[1].origem,'procedural');assert.equal(cena.elementos[1].atlas,undefined);assert.ok(chamadas.every(c=>/gray seamless background/.test(c)));
 assert.equal(atlas.width,cena.atlas.largura);assert.equal(cena.elementos[1].forma,'fio');assert.equal(cena.elementos[1].ancora,cena.elementos[0].id);
 assert.equal(sementeDe({nome:'macarrão'}),sementeDe({nome:'macarrão'}));assert.notEqual(sementeDe({nome:'macarrão'}),sementeDe({nome:'macarrão'},1));
 const ruim=(f:(c:CenaCriada)=>void)=>{const c=structuredClone(cena);f(c);assert.throws(()=>validarCenaCriada(c))};
 ruim(c=>{c.versao=2 as 1});ruim(c=>{c.elementos[0].atlas!.x=5000});ruim(c=>{c.elementos[1].ancora='nada'});ruim(c=>{c.elementos[0].movimento='x' as never});ruim(c=>{c.elementos[0].profundidade!.samples='AAAA'});ruim(c=>{c.elementos=[]});ruim(c=>{c.elementos[0].cor='red'});
 assert.equal(ajustarCena(cena,cena.elementos[2].id,{movimento:'chover'}).elementos[2].movimento,'chover');
 // foto da galeria no lugar do Ilustrar
 const d=interpretar('um carro saindo da tela');d.elementos=[editarElemento(d.elementos[0],{forma:'relevo'})];let usou=0;
 const r=await montarCenaCriada(d,{[d.elementos[0].id]:imagemTeste([20,20,200])},{ilustrar:async()=>{usou++;return imagemTeste([0,0,0])},profundidade:async()=>profTeste()});
 assert.equal(usou,0);assert.equal(r.cena.elementos[0].origem,'galeria');
});

test('cena 3D criada (three de verdade): macarrão passa da borda de baixo para fora da tela, almôndegas voam para perto, prato atrás da tela',async()=>{
 const {cena,atlas}=await cenaTeste();
 const t=criarTelaoCriado(T,cena,atlas,9/16,{sombras:false});
 const [prato,macarrao,almondegas]=cena.elementos.map(e=>e.id);
 let foraPorBaixo=false,maisPerto=-9,passouMoldura=false;
 for(let ms=0;ms<10000;ms+=250){t.atualizar(ms);const s=t.sondas();
  assert.equal(s[prato].length,1);assert.ok(s[prato][0].z<0,'prato fica atrás da tela (o macarrão cruza a moldura)');
  for(const p of s[macarrao]){if(p.z>0&&naTela(p,9/16).y<-1)foraPorBaixo=true}
  for(const p of s[almondegas]){maisPerto=Math.max(maisPerto,p.z);const q=naTela(p,9/16);if(p.z>0&&(Math.abs(q.x)>.86||q.y>.56))passouMoldura=true}}
 assert.ok(foraPorBaixo,'fios do macarrão passam da borda de baixo da tela, na frente dela');
 assert.ok(maisPerto>.4,'almôndegas chegam perto de quem olha: z máx '+maisPerto.toFixed(2));
 assert.ok(passouMoldura,'alguma almôndega passa por cima da moldura');
 // mesmo tempo = mesmo quadro (inclusive voltando no tempo: os fios são simulados de novo do zero)
 t.atualizar(6400);const a=JSON.stringify(t.sondas());t.atualizar(9000);t.atualizar(6400);assert.equal(JSON.stringify(t.sondas()),a);
 const t2=criarTelaoCriado(T,cena,atlas,9/16,{sombras:false});t2.atualizar(6400);assert.equal(JSON.stringify(t2.sondas()),a);
 assert.throws(()=>t.atualizar(NaN));assert.throws(()=>criarTelaoCriado(T,cena,{...atlas,width:atlas.width-1}));
 t.liberar();t2.liberar();
});

test('todos os movimentos rodam o laço inteiro sem erro e ficam dentro de limites visíveis',async()=>{
 const {cena,atlas}=await cenaTeste('um carro saindo da tela');
 for(const mv of MOVIMENTOS){const c=ajustarCena(cena,cena.elementos[0].id,{movimento:mv,quantidade:mv==='chover'?12:mv==='voar'?3:1});
  const t=criarTelaoCriado(T,c,atlas,9/16,{sombras:false});
  for(let ms=0;ms<10000;ms+=500){t.atualizar(ms);for(const p of Object.values(t.sondas()).flat())assert.ok([p.x,p.y,p.z].every(Number.isFinite)&&p.z<2.2&&p.z>-3,mv+' fora dos limites em '+ms+': '+p.toArray())}
  t.liberar()}
});

// ---------- camada do Animar, som e ida e volta dentro do PDF Animado ----------
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';import {strToU8,strFromU8,unzlibSync} from 'fflate';
import {linhaDoTempoCriado,acrescentarCriado,camadaTelaoCriado} from './telaoCamada.ts';
import {entregarTelao,retirarTelao} from './telaoEntrega.ts';
import {somDaCenaCriada,amostrasDaCenaCriada} from './telaoCriadoSom.ts';
import {wavDuration} from './timedAudio.ts';
import {validate,blank,type Timeline} from './timelineModel.ts';
import {encodePNG} from './cenaPng.ts';
import {decodificarImagem} from './profundidadeImagem.ts';
import {appendPortablePdf} from './nativePortableWriter.ts';
import {buildTimelineAttachment,restoreTimeline,verifyTimelineAttachment,timelineResourceExtension} from './nativeTimeline.ts';
import {openPortablePublicationSource} from '../extensions/pdf-animado-webext/portablePublication.mjs';
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');

test('som da cena criada: WAV de um laço, determinístico, com estouro no instante da explosão',async()=>{
 const {cena}=await cenaTeste();const w=somDaCenaCriada(cena);assert.equal(wavDuration(w),cena.duracaoMs);assert.deepEqual(somDaCenaCriada(cena),w);
 const ex=ajustarCena(cena,cena.elementos[2].id,{movimento:'explodir'}),a=amostrasDaCenaCriada(ex),rms=(ms:number)=>{const i=Math.round(ms*44.1),n=4410;let s=0;for(let k=i;k<i+n;k++)s+=a[k]*a[k];return Math.sqrt(s/n)};
 assert.ok(rms(2520)>3*rms(1500),'estouro aos 2,5 s');let m=0;for(const v of a)m=Math.max(m,Math.abs(v));assert.ok(m<=.86);
});

test('camada do Animar com a cena criada: valida, exige a folha, acrescenta no cursor, entrega ao Animar',async()=>{
 const {cena}=await cenaTeste();
 const t=linhaDoTempoCriado(cena,'file:///doc/folha.png','file:///doc/som.wav','c');assert.equal(t.layers[0].kind,'telao3d');assert.equal(t.layers[0].image,'file:///doc/folha.png');assert.equal(t.duration,cena.duracaoMs);
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],image:undefined}]}),/folha/);
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],telao3d:{criado:{...cena,versao:9}} as never}]}),/Cena criada/);
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],telao3d:{criado:cena,personagem:'gato'} as never}]}),/Telão 3D/);
 const a=acrescentarCriado({...blank(),duration:15000},'k',cena,'file:///f.png',8000,null);assert.equal(a.layers[0].start,8000);assert.equal(a.layers[0].end,15000);
 entregarTelao(t,1000);assert.deepEqual(retirarTelao(2000),{criado:cena,folha:'file:///doc/folha.png',som:'file:///doc/som.wav'});assert.equal(retirarTelao(2000),null);
});

test('ida e volta: a cena criada (cena + folha de imagens + som) vai dentro do PDF Animado e volta igual',async()=>{
 const {cena,atlas}=await cenaTeste();const png=encodePNG(atlas.width,atlas.height,atlas.data,{opaque:false}),som=somDaCenaCriada(cena);
 const files:Record<string,Uint8Array>={'file:///doc/folha.png':png,'file:///doc/som.wav':som};
 const t=validate({...linhaDoTempoCriado(cena,'file:///doc/folha.png','file:///doc/som.wav','tc'),layers:[{...camadaTelaoCriado('tc',cena,'file:///doc/folha.png'),tracks:{opacity:[{time:0,value:0,ease:'linear'},{time:500,value:1,ease:'out'}]}}]} as Timeline);
 const pack=await buildTimelineAttachment(t,0,1,async u=>files[u],digest);
 const w=pack.timeline.layers[0] as any;assert.equal(w.kind,'TELAO3D');assert.deepEqual(w.telao3d,{created:cena});assert.match(w.imagePath,/^pdfanimado-resource:/);assert.equal(pack.assets.length,2,'folha e som');
 const doc=await PDFDocument.create();doc.addPage();const original=await doc.save({useObjectStreams:false});
 const bytes=await appendPortablePdf(original,{pageCount:1,timeline:pack.timeline as any},pack.assets,digest);
 const pub=(await openPortablePublicationSource({size:bytes.length,read:async(a:number,b:number)=>bytes.slice(a,b)},{sha256:digest,inflate:(b:Uint8Array)=>unzlibSync(b),encodeUTF8:strToU8,decodeUTF8:strFromU8}))!;
 await verifyTimelineAttachment(pub.manifest.timeline,1,pack,ref=>pub.readResource(ref),digest);
 const local=new Map<string,Uint8Array>();
 const r=await restoreTimeline(pub.manifest.timeline,0,1,ref=>pub.readResource(ref),async(ref,res)=>{const u='file:///cache/'+ref.slice(-64)+'.'+timelineResourceExtension(res.mime);local.set(u,res.bytes);return u},digest);
 assert.deepEqual(r.layers[0].telao3d,{criado:cena});assert.deepEqual(r.layers[0].tracks,t.layers[0].tracks);
 const folha=decodificarImagem(local.get(r.layers[0].image!)!);assert.deepEqual([folha.width,folha.height],[atlas.width,atlas.height]);assert.deepEqual(folha.data,atlas.data,'folha igual pixel a pixel (com transparência)');
 assert.deepEqual(local.get(r.media![0].localPath),som);
 // a cena volta desenhável
 const tt=criarTelaoCriado(T,r.layers[0].telao3d!.criado!,folha,9/16,{sombras:false});tt.atualizar(5000);tt.liberar();
 const mexer=(f:(x:any)=>void)=>{const x=JSON.parse(JSON.stringify(pub.manifest.timeline));f(x);return restoreTimeline(x,0,1,ref=>pub.readResource(ref),async()=>'file:///x',digest)};
 await assert.rejects(mexer(x=>{x.layers[0].telao3d.created.elementos[0].movimento='dançar'}),/Telão 3D/);
 await assert.rejects(mexer(x=>{delete x.layers[0].imagePath}),/Telão 3D/);
 await assert.rejects(mexer(x=>{x.layers[0].telao3d={created:x.layers[0].telao3d.created,character:'gato'}}),/Telão 3D/);
});

test('recorte com as imagens reais do Ilustrar (run 50646684660): prato branco fica, sombra no fundo sai, caixa justa',async()=>{
 const {readFileSync}=await import('node:fs');const d='../artifacts/telao-criar-amostras/actions-run-50646684660/';
 const rec=(c:string,e:string)=>{const j=JSON.parse(readFileSync(d+c+'/profundidade-'+e+'.json','utf8'));return recortarObjeto(decodificarImagem(readFileSync(d+c+'/ilustrar-'+e+'.png')),{width:j.width,height:j.height,normal:new Uint8Array(Buffer.from(j.normal,'base64'))})};
 const prato=rec('macarrao','el128ks'),bola=rec('macarrao','el328ks'),moeda=rec('carro','el589xy'),carro=rec('carro','el489xx');
 assert.ok(prato.imagem.width>240,'o prato branco inteiro (borda incluída) fica: '+prato.imagem.width);
 assert.ok(bola.imagem.height<190&&bola.imagem.width<200,'a sombra da almôndega no fundo sai: '+bola.imagem.width+'x'+bola.imagem.height);
 assert.ok(moeda.imagem.width<160&&moeda.imagem.height<160,'só a moeda, sem manchas do fundo');
 assert.ok(carro.cor.startsWith('#a')||carro.cor.startsWith('#b'),'carro vermelho: '+carro.cor);
});
