import test from 'node:test';import assert from 'node:assert/strict';
import {rotearPrompt,MAX_PEDIDO} from './studioPromptRouter.ts';
import {explicitIllustrationPrompt} from './approvedStudioModel.ts';
import {entregarPedido,retirarPedido} from './studioHandoff.ts';
import {juntarDitado,mensagemDitado,opcoesDitado} from './dictation.ts';
import {lerAvisos,novoAviso,marcarTodosLidos,naoLidos,quando,avisar,avisosAtuais,lerTodos,limparAvisos,ligarGuarda,assinarAvisos,LIMITE_AVISOS} from './studioNotifications.ts';
const r=(s:string)=>{const x=rotearPrompt(s,explicitIllustrationPrompt);return x&&[x.destino,x.texto]};

test('Ilustrar continua exatamente como antes',()=>{
 assert.deepEqual(r('Ilustrar: um farol na tempestade'),['illustrate','um farol na tempestade']);
 assert.deepEqual(r('gerar imagem: gato'),['illustrate','gato']);
});
test('prefixos explícitos levam a cada tela',()=>{
 assert.deepEqual(r('Animar: a página 3 entrando devagar'),['animation','a página 3 entrando devagar']);
 assert.deepEqual(r('E-book: receitas da vovó'),['ebook','receitas da vovó']);
 assert.deepEqual(r('ebook: x'),['ebook','x']);
 assert.deepEqual(r('PDF Animado: meu livro'),['animatedPDF','meu livro']);
 assert.deepEqual(r('Criar meu PDF animado: meu livro'),['animatedPDF','meu livro']);
 assert.deepEqual(r('3D: uma cadeira'),['spatial','uma cadeira']);
 assert.deepEqual(r('Narrar: Era uma vez'),['voices','Era uma vez']);
 assert.deepEqual(r('NARRAÇÃO: Era uma vez'),['voices','Era uma vez']);
 assert.deepEqual(r('Reprodutor: trilha 2'),['media','trilha 2']);
 assert.deepEqual(r('Vídeo: abertura'),['media','abertura']);
});
test('intenção sem prefixo, sem confundir PDF animado com Animar',()=>{
 assert.deepEqual(r('Criar um PDF animado do meu livro')?.[0],'animatedPDF');
 assert.deepEqual(r('anime a capa girando')?.[0],'animation');
 assert.deepEqual(r('Faça uma animação do logo')?.[0],'animation');
 assert.deepEqual(r('quero um e-book de poesia')?.[0],'ebook');
 assert.deepEqual(r('um vaso em 3D')?.[0],'spatial');
 assert.deepEqual(r('Narre este capítulo')?.[0],'voices');
 assert.deepEqual(r('leia em voz alta: oi')?.[0],'voices');
 assert.deepEqual(r('Toque a música de fundo')?.[0],'media');
 assert.deepEqual(r('Desenhe um barco')?.[0],'illustrate');
 assert.deepEqual(r('Crie uma imagem de um barco')?.[0],'illustrate');
});
test('o que não é reconhecido não é inventado',()=>{
 assert.equal(r(''),null);assert.equal(r('   '),null);assert.equal(r('olá, tudo bem?'),null);
 assert.equal(r('Animar:   '),null);assert.equal(r('Nota: lembrar de algo'),null);
 assert.equal(r('animado com o projeto'),null);
 assert.equal(r('Animar: '+'x'.repeat(MAX_PEDIDO)),null);
});
test('pedido entregue à tela de destino uma vez só e com validade',()=>{
 entregarPedido('animation','girar',1000);assert.equal(retirarPedido('animation',2000),'girar');assert.equal(retirarPedido('animation',2000),null);
 entregarPedido('ebook','velho',0);assert.equal(retirarPedido('ebook',11*60*1000),null);
 entregarPedido('media','   ');assert.equal(retirarPedido('media'),null);
});
test('ditado: junta ao texto, mensagens em português e opções pt-BR',()=>{
 assert.equal(juntarDitado('','olá mundo'),'Olá mundo');assert.equal(juntarDitado('Ilustrar:','um barco'),'Ilustrar: um barco');
 assert.equal(juntarDitado('abc  ','  '),'abc  ');assert.equal(juntarDitado('a','b'.repeat(20),5),'a bbb');
 assert.match(mensagemDitado('not-allowed'),/permissão/);assert.match(mensagemDitado('qualquer'),/Tente de novo/);
 assert.deepEqual(opcoesDitado(true),{lang:'pt-BR',interimResults:true,continuous:false,requiresOnDeviceRecognition:true,addsPunctuation:true});
});
test('avisos: lista, não lidos, limite, leitura tolerante e central com gravação',()=>{
 const t=new Date('2026-12-15T12:00:00Z');let l=novoAviso([],{titulo:'Exportação concluída',texto:'livro.pdf',tipo:'sucesso'},t,'a');
 l=novoAviso(l,{titulo:'  '},t,'b');assert.equal(l.length,1);assert.equal(naoLidos(l),1);assert.equal(naoLidos(marcarTodosLidos(l)),0);
 for(let i=0;i<50;i++)l=novoAviso(l,{titulo:'x'+i},t,'i'+i);assert.equal(l.length,LIMITE_AVISOS);
 assert.deepEqual(lerAvisos(JSON.stringify({avisos:l})),l);assert.deepEqual(lerAvisos('{'),[]);assert.deepEqual(lerAvisos(JSON.stringify([{id:'z'}])),[]);
 assert.equal(quando('2026-12-15T11:59:30Z',t),'agora');assert.equal(quando('2026-12-15T11:30:00Z',t),'há 30 min');assert.equal(quando('2026-12-14T12:00:00Z',t),'ontem');
 let disco:string|null=JSON.stringify({avisos:[{id:'velho',titulo:'Antigo',texto:'',tipo:'info',em:t.toISOString(),lido:true}]});
 limparAvisos();ligarGuarda({ler:()=>disco,gravar:s=>{disco=s}});assert.equal(avisosAtuais().length,1);
 let visto=0;const sair=assinarAvisos(x=>{visto=x.length});
 avisar({titulo:'Exportação concluída',tipo:'sucesso'},t);assert.equal(visto,2);assert.equal(naoLidos(avisosAtuais()),1);
 lerTodos();assert.equal(naoLidos(lerAvisos(disco)),0);assert.equal(lerAvisos(disco)[0].titulo,'Exportação concluída');
 sair();ligarGuarda(null);limparAvisos();
});
