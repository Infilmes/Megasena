// Prova em Node do Enviar para a TV (DLNA): uma "TV" de mentira com o mesmo protocolo das Smart TVs
// (SSDP + descrição XML + SOAP AVTransport) roda no computador; o TransmissorTV do app a encontra,
// manda o arquivo e a TV de mentira baixa o vídeo pela URL servida (com Range), como uma TV real faz.
import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import http from 'node:http';
import {readFileSync,writeFileSync,mkdtempSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TransmissorTV,lerDescricao,lerRespostaBusca,faixaPedida,mensagemBusca,didl,tempoUpnp,lerTempoUpnp,type PrimitivasRede} from './tvDlna.ts';

const DESCRICAO=(porta:number)=>`<?xml version="1.0"?><root xmlns="urn:schemas-upnp-org:device-1-0"><specVersion><major>1</major><minor>0</minor></specVersion><device><deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType><friendlyName>[TV] Sala &amp; Cozinha</friendlyName><manufacturer>Samsung Electronics</manufacturer><modelName>UE50</modelName><UDN>uuid:tv-sala</UDN><serviceList><service><serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType><serviceId>urn:upnp-org:serviceId:RenderingControl</serviceId><controlURL>/upnp/control/RenderingControl1</controlURL></service><service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><serviceId>urn:upnp-org:serviceId:AVTransport</serviceId><controlURL>/upnp/control/AVTransport1</controlURL><eventSubURL>/e</eventSubURL><SCPDURL>/s.xml</SCPDURL></service></serviceList></device></root>`;

test('mensagens e leitura do protocolo',()=>{
 assert.match(mensagemBusca(),/^M-SEARCH \* HTTP\/1\.1\r\n[\s\S]*ST: urn:schemas-upnp-org:service:AVTransport:1\r\n[\s\S]*\r\n\r\n$/);
 assert.deepEqual(lerRespostaBusca('HTTP/1.1 200 OK\r\nCache-Control: max-age=1800\r\nlocation: http://192.168.0.20:9197/dmr\r\nST: x\r\nUSN: y\r\n\r\n'),{local:'http://192.168.0.20:9197/dmr',st:'x',usn:'y'});
 assert.equal(lerRespostaBusca('NOTIFY * HTTP/1.1\r\n\r\n'),null);
 const tv=lerDescricao(DESCRICAO(1),'http://192.168.0.20:9197/dmr')!;
 assert.equal(tv.nome,'[TV] Sala & Cozinha');assert.equal(tv.controle,'http://192.168.0.20:9197/upnp/control/AVTransport1');assert.equal(tv.volume,'http://192.168.0.20:9197/upnp/control/RenderingControl1');
 assert.equal(lerDescricao('<root><device><friendlyName>Caixa</friendlyName></device></root>','http://x/'),null);
 assert.match(didl('A & B','http://1/v.mp4','video/mp4',61000),/<dc:title>A &amp; B<\/dc:title>.*object\.item\.videoItem.*http-get:\*:video\/mp4:.*duration="00:01:01\.000"/);
 assert.equal(tempoUpnp(3723000),'01:02:03');assert.equal(lerTempoUpnp('01:02:03.500'),3723500);
 assert.deepEqual(faixaPedida('bytes=0-99',1000),{inicio:0,fim:99});assert.deepEqual(faixaPedida('bytes=900-',1000),{inicio:900,fim:999});assert.deepEqual(faixaPedida('bytes=-100',1000),{inicio:900,fim:999});assert.equal(faixaPedida('bytes=2000-',1000),'invalida');assert.equal(faixaPedida(undefined,10),null);
});

test('encontra a TV na rede, manda o vídeo, a TV baixa por HTTP com Range e obedece pausar/ir para/parar',async()=>{
 const pasta=mkdtempSync(join(tmpdir(),'tv-')),video=join(pasta,'filme.mp4');writeFileSync(video,Buffer.from(Array.from({length:5000},(_,i)=>i%251)));
 const acoes:string[]=[];let baixado:Buffer|null=null,parcial:Buffer|null=null,uriTv='';
 // --- TV de mentira: HTTP (descrição + SOAP) e SSDP (UDP) ---
 const tvHttp=http.createServer((req,res)=>{let b='';req.on('data',c=>b+=c);req.on('end',async()=>{
  if(req.url==='/dmr'){res.end(DESCRICAO(0));return}
  if(req.url==='/upnp/control/AVTransport1'){const acao=/#(\w+)"/.exec(String(req.headers.soapaction))![1];acoes.push(acao);
   if(acao==='SetAVTransportURI'){uriTv=/<CurrentURI>([^<]*)<\/CurrentURI>/.exec(b)![1].replace(/&amp;/g,'&');assert.match(b,/CurrentURIMetaData>&lt;DIDL-Lite/)}
   if(acao==='Play'&&uriTv){// a TV abre o endereço servido pelo app: primeiro um pedaço (Range), depois tudo
    parcial=await baixar(uriTv,'bytes=0-99');baixado=await baixar(uriTv)}
   if(acao==='Seek'&&!/<Target>00:00:30<\/Target>/.test(b)){res.statusCode=500;res.end('<s:Envelope><s:Body><s:Fault><detail><UPnPError><errorCode>711</errorCode><errorDescription>Illegal seek target</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>');return}
   res.end('<s:Envelope><s:Body><u:'+acao+'Response/></s:Body></s:Envelope>');return}
  res.statusCode=404;res.end()})});
 await new Promise<void>(r=>tvHttp.listen(0,'127.0.0.1',()=>r()));const portaTv=(tvHttp.address() as {port:number}).port;
 const ssdp=dgram.createSocket('udp4');ssdp.on('message',(m,de)=>{if(/^M-SEARCH/.test(m.toString())&&/AVTransport/.test(m.toString()))for(let i=0;i<2;i++)ssdp.send('HTTP/1.1 200 OK\r\nLOCATION: http://127.0.0.1:'+portaTv+'/dmr\r\nST: urn:schemas-upnp-org:service:AVTransport:1\r\nUSN: uuid:tv-sala::x\r\n\r\n',de.port,de.address)});
 await new Promise<void>(r=>ssdp.bind(0,'127.0.0.1',()=>r()));const portaSsdp=ssdp.address().port;
 // --- primitivas em Node (no Android: módulo Kotlin pdfanimado-tv) ---
 let servidor:http.Server|null=null;
 const rede:PrimitivasRede={
  buscar:(msg,ms)=>new Promise(r=>{const s=dgram.createSocket('udp4'),out:string[]=[];s.on('message',m=>out.push(m.toString()));s.bind(0,'127.0.0.1',()=>{s.send(msg,portaSsdp,'127.0.0.1');setTimeout(()=>{s.close();r(out)},Math.min(ms,300))})}),
  http:(metodo,url,cab,corpo)=>new Promise((r,f)=>{const q=http.request(url,{method:metodo,headers:cab},res=>{let b='';res.on('data',c=>b+=c);res.on('end',()=>r({status:res.statusCode??0,corpo:b}))});q.on('error',f);q.end(corpo)}),
  servir:(arquivo,mime)=>new Promise(r=>{const tam=statSync(arquivo).size,dados=readFileSync(arquivo);servidor=http.createServer((req,res)=>{if(req.url!=='/midia/abc.mp4'){res.statusCode=404;res.end();return}const f=faixaPedida(req.headers.range,tam);if(f==='invalida'){res.writeHead(416,{'Content-Range':'bytes */'+tam});res.end();return}
   const [a,b]=f?[f.inicio,f.fim]:[0,tam-1];res.writeHead(f?206:200,{'Content-Type':mime,'Accept-Ranges':'bytes','Content-Length':b-a+1,...(f?{'Content-Range':'bytes '+a+'-'+b+'/'+tam}:{})});res.end(dados.subarray(a,b+1))});servidor.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+(servidor!.address() as {port:number}).port+'/midia/abc.mp4'))}),
  pararServir:async()=>{await new Promise<void>(r=>servidor?servidor.close(()=>r()):r());servidor=null},
 };
 const baixar=(url:string,range?:string)=>new Promise<Buffer>((r,f)=>http.get(url,{headers:range?{Range:range}:{}},res=>{const p:Buffer[]=[];res.on('data',c=>p.push(c));res.on('end',()=>r(Buffer.concat(p)))}).on('error',f));
 try{
  const t=new TransmissorTV(rede),tvs=await t.procurar(1000);
  assert.equal(tvs.length,1,'a TV responde duas vezes e aparece uma só');assert.equal(tvs[0].nome,'[TV] Sala & Cozinha');
  const url=await t.transmitir(tvs[0],video,'video/mp4','Filme da família',5000);
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/midia\/abc\.mp4$/);
  assert.deepEqual(acoes,['Stop','SetAVTransportURI','Play']);
  assert.deepEqual(parcial,readFileSync(video).subarray(0,100),'Range da TV');assert.deepEqual(baixado,readFileSync(video),'arquivo inteiro igual');
  await t.pausar();await t.irPara(30000);await t.continuar();
  await assert.rejects(t.irPara(999000),/erro 711: Illegal seek target/);
  await t.parar();assert.deepEqual(acoes.slice(3),['Pause','Seek','Play','Seek','Stop']);
  assert.equal(servidor,null,'parou de servir o arquivo');assert.equal(t.tv,null);
 }finally{ssdp.close();tvHttp.close();await rede.pararServir();rmSync(pasta,{recursive:true,force:true})}
});
