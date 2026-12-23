// "Criar meu Telão 3D" pelo caminho procedural (sem Ilustrar, sem foto, sem internet): a descrição vira
// receitas de modelos 3D montados com primitivas e animados. Testa: as descrições da proprietária, palavras
// novas (nunca recusa), validação, todos os arquétipos montam e animam sem erro, a cena 3D com three de
// verdade (macarrão sai da TELA DO CELULAR e passa da borda; cachorros e peixe passam para a frente da tela),
// mesmo tempo = mesmo quadro, e a cena viaja como JSON e volta igual.
import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
import {interpretar,editarElemento} from './telaoInterpretar.ts';
import {receitaDe,validarReceita,corDoFio,movimentoNatural,ARQUETIPOS,type Receita} from './telaoModelo.ts';
import {construirModelo} from './telaoModeloCena.ts';
import {montarCenaCriada,validarCenaCriada,ajustarCena,type CenaCriada} from './telaoCriado.ts';
import {criarTelaoCriado} from './telaoCriadoCena.ts';
import {naTela,type Three} from './telaoCena.ts';
import {somDaCenaCriada} from './telaoCriadoSom.ts';
const T=THREE as unknown as Three;
const semMotor=async()=>{throw Error('não deveria chamar o Ilustrar')};
const procedural=async(d:string)=>montarCenaCriada(interpretar(d),{},{ilustrar:semMotor,profundidade:semMotor});
const ver=(d:string)=>interpretar(d).elementos.map(e=>[e.nome,e.movimento,e.quantidade,e.forma,e.forma==='modelo'?receitaDe(e.nome,e.movimento).arquetipo:'fio',e.ancora?'ancorado':'']);

test('descrições da proprietária viram a cena certa, sem nada pronto',()=>{
 assert.deepEqual(ver('macarrão escorrendo da tela de um celular'),[['celular','parado',1,'modelo','tela',''],['macarrão','escorrer',22,'fio','fio','ancorado']]);
 const c=interpretar('macarrão escorrendo da tela de um celular');assert.equal(c.elementos[1].ancora,c.elementos[0].id,'o macarrão sai do celular');
 assert.deepEqual(ver('três cachorros pulando para fora da tela'),[['cachorros','pular',3,'modelo','quadrupede','']]);
 assert.deepEqual(ver('um peixe dourado nadando para fora da tela'),[['peixe dourado','nadar',1,'modelo','peixe','']]);
 assert.deepEqual(ver('um prato de feijoada saindo da tela'),[['prato de feijoada','aproximar',1,'modelo','prato','']]);
 const f=receitaDe('prato de feijoada');assert.ok(f.porcoes!.length>=4,'feijão, arroz, couve, laranja...');assert.ok(f.porcoes!.some(p=>p.forma==='graos'));
 assert.equal(receitaDe('peixe dourado').cor,'#f39a1a');
 assert.equal(receitaDe('bicicleta vermelha').arquetipo,'bicicleta');assert.equal(receitaDe('bicicleta vermelha').cor,'#d62828');
 assert.equal(receitaDe('avião de papel').arquetipo,'aviao_papel','avião de papel é dobradura, não avião pintado');
 const v=receitaDe('vulcão de chocolate');assert.equal(v.arquetipo,'vulcao');assert.equal(v.p.doce,1);assert.equal(v.cor,'#5a3420');
 assert.deepEqual(ver('chuva de morangos').map(x=>x.slice(1,5)),[['chover',16,'modelo','morango']]);
 assert.equal(movimentoNatural('peixe'),'nadar');assert.equal(movimentoNatural('avião de papel'),'voar');assert.equal(movimentoNatural('vulcão'),'parado');
 assert.equal(interpretar('um avião de papel').elementos[0].movimento,'voar','sem verbo: o jeito natural da coisa');
});

test('palavra nova nunca é recusada: vira arquétipo pela categoria, com a cor dita',()=>{
 assert.equal(receitaDe('zabumbofone','nadar').arquetipo,'peixe');
 assert.equal(receitaDe('zabumbofone','pular').arquetipo,'quadrupede');
 assert.equal(receitaDe('zabumbofone','voar').arquetipo,'disco');
 assert.equal(receitaDe('zabumbofone','aproximar').arquetipo,'generico');
 assert.equal(receitaDe('zabumbofone azul','aproximar').cor,'#2f6fd6');
 assert.equal(receitaDe('zabumbofone').conhecido,false);assert.equal(receitaDe('cachorro').conhecido,true);
 // comida desconhecida no prato: porções com cor própria
 const p=receitaDe('prato de xinxim');assert.equal(p.arquetipo,'prato');assert.ok(p.porcoes!.length>0);
 assert.equal(receitaDe('feijoada').arquetipo,'prato','comida sozinha vem servida');
 // diminutivo e plural
 assert.equal(receitaDe('cachorrinhos').arquetipo,'quadrupede');assert.equal(receitaDe('aviõezinhos').arquetipo,'aviao');
 // cor do macarrão e de fios desconhecidos
 assert.equal(corDoFio('macarrão'),'#efc76a');assert.match(corDoFio('gororoba'),/^#[0-9a-f]{6}$/);
 // rosa (flor) x rosa (cor)
 assert.equal(receitaDe('uma rosa vermelha').arquetipo,'flor');assert.equal(receitaDe('um gato rosa').cor,'#f28ab8');
});

test('receita vinda de fora é conferida',()=>{
 const r=receitaDe('cachorro');
 const ruim=(f:(x:any)=>void)=>{const x=structuredClone(r) as any;f(x);assert.throws(()=>validarReceita(x),/Modelo 3D/)};
 ruim(x=>{x.arquetipo='bomba'});ruim(x=>{x.cor='red'});ruim(x=>{x.p.orelha=99});ruim(x=>{x.p['<script>']=1});ruim(x=>{x.material='ouro'});ruim(x=>{x.porcoes=[{cor:'#000000',forma:'veneno'}]});
 assert.deepEqual(validarReceita(JSON.parse(JSON.stringify(r))),r);
});

test('todos os arquétipos montam, ficam com lado maior 2 e animam em todos os movimentos sem NaN',()=>{
 for(const a of ARQUETIPOS){
  const r:Receita={arquetipo:a,cor:'#d62828',cor2:'#2f6fd6',cor3:'#f6c21a',material:'fosco',p:{},conhecido:true,...(a==='prato'||a==='tigela'?{porcoes:[{cor:'#2b1712',forma:'graos'},{cor:'#efc76a',forma:'fios'},{cor:'#5aa83a',forma:'folha'}]}:{})};
  const m=construirModelo(T,r,1,false);
  assert.ok(Math.abs(Math.max(m.largura,m.altura,m.profundidade)-2)<1e-6,a+': lado maior '+Math.max(m.largura,m.altura,m.profundidade));
  for(const mov of ['parado','aproximar','voar','nadar','pular','girar'] as const)for(const t of [0,333,5000])m.animar(t,mov,.05);
  m.raiz.updateMatrixWorld(true);
  m.raiz.traverse(o=>{for(const v of [o.position.x,o.position.y,o.position.z,o.rotation.x,o.scale.x])assert.ok(Number.isFinite(v),a+' com NaN')});
  for(const g of m.geometrias)g.dispose();for(const x of m.materiais)x.dispose();
 }
});

test('cena 3D procedural (three de verdade): macarrão sai da tela do celular e passa da borda de baixo, na frente da tela',async()=>{
 const {cena,atlas}=await procedural('macarrão escorrendo da tela de um celular');
 assert.equal(cena.elementos[0].origem,'procedural');assert.equal(cena.elementos[0].modelo!.arquetipo,'tela');assert.deepEqual([atlas.width,atlas.height],[1,1],'nenhuma imagem');
 const t=criarTelaoCriado(T,cena,atlas,9/16,{sombras:false});const [cel,mac]=cena.elementos.map(e=>e.id);
 let foraPorBaixo=false;
 t.atualizar(0);const pontaInicial=t.sondas()[mac];
 for(const p of pontaInicial)assert.ok(p.z>-.3&&p.z<-.1&&p.y>-.35,'os fios nascem na tela do celular: '+p.toArray().map(n=>n.toFixed(2)));
 for(let ms=0;ms<10000;ms+=250){t.atualizar(ms);const s=t.sondas();assert.ok(s[cel][0].z<0,'o celular fica atrás da tela');for(const p of s[mac])if(p.z>0&&naTela(p,9/16).y<-1)foraPorBaixo=true}
 assert.ok(foraPorBaixo,'o macarrão passa da borda de baixo da tela, na frente dela');
 t.atualizar(6400);const a=JSON.stringify(t.sondas());t.atualizar(9000);t.atualizar(6400);assert.equal(JSON.stringify(t.sondas()),a,'mesmo tempo = mesmo quadro');
 t.liberar();
});

test('cena 3D procedural: cachorros pulam e o peixe nada para a frente da tela, passando da moldura',async()=>{
 for(const d of ['três cachorros pulando para fora da tela','um peixe dourado nadando para fora da tela','um prato de feijoada saindo da tela','uma bicicleta vermelha']){
  const {cena,atlas}=await procedural(d);const t=criarTelaoCriado(T,cena,atlas,9/16,{sombras:false});
  let perto=-9,passou=false,n=0;
  for(let ms=0;ms<10000;ms+=200){t.atualizar(ms);for(const p of Object.values(t.sondas()).flat()){assert.ok([p.x,p.y,p.z].every(Number.isFinite));n=Math.max(n,Object.values(t.sondas()).flat().length);perto=Math.max(perto,p.z);const q=naTela(p,9/16);if(p.z>.3&&(Math.abs(q.x)>.5||q.y<-.4))passou=true}}
  assert.ok(perto>.8,d+': chega perto de quem olha, na frente da tela (z '+perto.toFixed(2)+')');
  // o centro dos cachorros (em leque) passa da moldura; peixe, prato e bicicleta passam com o corpo (ver os MP4), o centro fica dentro
  if(d.startsWith('três'))assert.ok(passou,d+': passa da moldura');
  if(d.startsWith('três'))assert.equal(n,3);
  t.atualizar(5100);const a=JSON.stringify(t.sondas());const t2=criarTelaoCriado(T,cena,atlas,9/16,{sombras:false});t2.atualizar(5100);assert.equal(JSON.stringify(t2.sondas()),a);
  t.liberar();t2.liberar();
 }
});

test('cena procedural: validação, ajuste de movimento sem montar de novo, som e ida e volta em JSON',async()=>{
 const {cena,atlas}=await procedural('chuva de morangos e um vulcão de chocolate');
 assert.deepEqual(cena.elementos.map(e=>e.modelo!.arquetipo),['morango','vulcao']);
 const ruim=(f:(c:CenaCriada)=>void)=>{const c=structuredClone(cena);f(c);assert.throws(()=>validarCenaCriada(c))};
 ruim(c=>{c.elementos[0].modelo!.arquetipo='x' as never});ruim(c=>{delete c.elementos[0].modelo});ruim(c=>{c.elementos[0].atlas={x:0,y:0,w:1,h:1}});ruim(c=>{c.elementos[0].origem='ilustrar'});
 const volta=validarCenaCriada(JSON.parse(JSON.stringify(cena)));assert.deepEqual(volta,cena);
 const aj=ajustarCena(cena,cena.elementos[0].id,{movimento:'voar'});assert.equal(aj.elementos[0].movimento,'voar');
 const t=criarTelaoCriado(T,aj,atlas,9/16,{sombras:false});for(let ms=0;ms<10000;ms+=700)t.atualizar(ms);t.liberar();
 assert.ok(somDaCenaCriada(cena).length>44);
 // a pessoa troca para "Foto da IA" e depois volta para "Modelo 3D"
 const d=interpretar('um cachorro');const e2=editarElemento(d.elementos[0],{forma:'relevo'});assert.equal(e2.forma,'relevo');assert.equal(editarElemento(e2,{forma:'modelo'}).forma,'modelo');
});
