import test from 'node:test';import assert from 'node:assert/strict';
import {lerBiblioteca,gravarBiblioteca,registrarLivro,atualizarPagina,removerLivro,tituloDoArquivo,descricaoLivro,LIMITE_BIBLIOTECA,type LivroBiblioteca} from './readerLibrary.ts';
import {PADRAO_LEITOR,lerPreferencias,passo,podeMudar,normalizarPreferencias,coresDoTema} from './readerPrefs.ts';
import {sentidoFolhear,usarFolhear,quadroFolhear,duracaoFolhear} from './pageFlip.ts';
const id=(n:number)=>n.toString(16).padStart(64,'0');
const livro=(n:number,extra:Partial<LivroBiblioteca>={}):Omit<LivroBiblioteca,'ultimaPagina'|'abertoEm'>=>({id:id(n),titulo:'Livro '+n,arquivo:'file:///docs/'+n+'.pdf',capa:null,paginas:10,...extra});

test('biblioteca: novo livro vai ao topo, reabrir mantém a última página e não duplica',()=>{
 let l=registrarLivro([],livro(1),new Date('2026-12-15T10:00:00Z'));
 l=registrarLivro(l,livro(2),new Date('2026-12-15T10:01:00Z'));
 l=atualizarPagina(l,id(1),7);
 l=registrarLivro(l,livro(1,{capa:'file:///docs/capa1.jpg'}),new Date('2026-12-15T10:02:00Z'));
 assert.deepEqual(l.map(x=>x.id),[id(1),id(2)]);
 assert.equal(l[0].ultimaPagina,7);assert.equal(l[0].capa,'file:///docs/capa1.jpg');assert.equal(descricaoLivro(l[0]),'Página 8 de 10');
});
test('biblioteca: capa antiga é preservada se a nova falhar; mudança de páginas reinicia a posição',()=>{
 let l=registrarLivro([],livro(1,{capa:'file:///c.jpg'}),new Date());l=atualizarPagina(l,id(1),5);
 l=registrarLivro(l,livro(1,{capa:null,paginas:3}),new Date());
 assert.equal(l[0].capa,'file:///c.jpg');assert.equal(l[0].ultimaPagina,0);
});
test('biblioteca: gravação ida e volta, itens estragados ignorados, limite respeitado',()=>{
 let l:LivroBiblioteca[]=[];for(let i=1;i<=LIMITE_BIBLIOTECA+5;i++)l=registrarLivro(l,livro(i),new Date(Date.UTC(2026,11,1,0,i)));
 assert.equal(l.length,LIMITE_BIBLIOTECA);assert.equal(l[0].id,id(LIMITE_BIBLIOTECA+5));
 const json=gravarBiblioteca(l);assert.deepEqual(lerBiblioteca(json),l);
 const sujo=JSON.stringify({livros:[l[0],{id:'x'},{...l[1],arquivo:'http://fora/a.pdf'},{...l[2],ultimaPagina:99},l[0]]});
 assert.deepEqual(lerBiblioteca(sujo).map(x=>x.id),[l[0].id]);
 assert.deepEqual(lerBiblioteca('{quebrado'),[]);assert.deepEqual(lerBiblioteca(null),[]);
 assert.equal(removerLivro(l,l[0].id).length,LIMITE_BIBLIOTECA-1);
 assert.deepEqual(atualizarPagina(l,l[0].id,999),l);
});
test('biblioteca: título legível a partir do arquivo',()=>{
 assert.equal(tituloDoArquivo('file:///cache/As%20Armas_Ocultas.PDF'),'As Armas Ocultas');
 assert.equal(tituloDoArquivo('file:///cache/.pdf'),'PDF sem nome');
 assert.equal(tituloDoArquivo('file:///x/%E0%A4%A.pdf'),'%E0%A4%A');
});
test('preferências: padrão igual ao Leitor antigo, limites e leitura tolerante',()=>{
 assert.deepEqual(lerPreferencias(null),PADRAO_LEITOR);assert.deepEqual(lerPreferencias('lixo'),PADRAO_LEITOR);
 assert.equal(PADRAO_LEITOR.tema,'claro');assert.equal(coresDoTema('claro').titulo,'#007c83');assert.equal(coresDoTema('escuro').fundo,'#07192c');assert.equal(coresDoTema('escuro').titulo,'#33d6ba');
 let p=PADRAO_LEITOR;for(let i=0;i<20;i++)p=passo(p,'zoom',1);assert.equal(p.zoom,3);assert.equal(podeMudar(p,'zoom',1),false);
 p=passo(p,'velocidade',-1);p=passo(p,'velocidade',-1);assert.equal(p.velocidade,0.75);assert.equal(podeMudar(p,'velocidade',-1),false);
 p=passo(PADRAO_LEITOR,'letra',1);assert.equal(p.letra,1.15);
 assert.deepEqual(normalizarPreferencias({letra:99,zoom:-1,tema:'roxo',velocidade:'rápido',folhear:false}),{versao:1,letra:1.6,zoom:1,tema:'claro',velocidade:1,folhear:false});
 assert.equal(lerPreferencias(JSON.stringify({...PADRAO_LEITOR,tema:'escuro'})).tema,'escuro');
});
test('folhear: sentido, respeito ao efeito próprio do livro e ao movimento reduzido',()=>{
 assert.equal(sentidoFolhear(null,3),0);assert.equal(sentidoFolhear(2,3),1);assert.equal(sentidoFolhear(3,2),-1);assert.equal(sentidoFolhear(2,2),0);
 assert.equal(usarFolhear(true,1,false),true);assert.equal(usarFolhear(true,1,true),false);assert.equal(usarFolhear(false,1,false),false);assert.equal(usarFolhear(true,0,false),false);
 const ini=quadroFolhear(1,0,false),fim=quadroFolhear(1,1,false);
 assert.ok(ini.giroY<0&&ini.deslocX>0&&ini.opacidade<1);assert.deepEqual(fim,{giroY:-0,deslocX:0,opacidade:1,sombra:0});
 assert.ok(quadroFolhear(-1,0,false).giroY>0);
 for(const t of [0,0.5,1]){const r=quadroFolhear(1,t,true);assert.equal(r.giroY,0);assert.equal(r.deslocX,0)}
 assert.ok(duracaoFolhear(true)<duracaoFolhear(false));
 assert.equal(quadroFolhear(1,Number.NaN,false).opacidade,1);
});
