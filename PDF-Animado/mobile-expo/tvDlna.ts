// Enviar para a TV no Android sem serviço do Google: DLNA/UPnP (AVTransport), protocolo aberto
// que as Smart TVs Samsung, LG, Sony, Philips, TCL/Roku e várias Android TV entendem.
// Só usa a rede Wi-Fi da casa (não precisa de internet, conta nem pagamento).
// 1) Procura TVs: SSDP M-SEARCH (UDP 239.255.255.250:1900). 2) Lê a descrição XML de cada uma.
// 3) O app serve o arquivo por HTTP na rede local (módulo nativo, com Range).
// 4) Manda SetAVTransportURI + Play por SOAP; a TV baixa e toca. Pausar, continuar, ir para e parar também.
// Esta parte é só lógica: a rede de verdade vem das "primitivas" (Kotlin no Android, Node no teste).

export type RespostaHttp={status:number;corpo:string};
export type PrimitivasRede={
 /** Envia o M-SEARCH e devolve as respostas recebidas no tempo dado (texto de cada pacote). */
 buscar(mensagem:string,tempoMs:number):Promise<string[]>;
 http(metodo:'GET'|'POST',url:string,cabecalhos:Record<string,string>,corpo:string):Promise<RespostaHttp>;
 /** Serve um arquivo local na rede e devolve o endereço http://IP:porta/... que a TV vai abrir. */
 servir(arquivo:string,mime:string):Promise<string>;
 pararServir():Promise<void>;
};
export type TV={nome:string;fabricante:string;modelo:string;controle:string;volume?:string;id:string};

export const SERVICO_AVT='urn:schemas-upnp-org:service:AVTransport:1';
const SERVICO_RC='urn:schemas-upnp-org:service:RenderingControl:1';

export function mensagemBusca(segundos=2){return 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: '+segundos+'\r\nST: '+SERVICO_AVT+'\r\nUSER-AGENT: PDFAnimado/1.0 UPnP/1.1\r\n\r\n'}

/** Lê LOCATION/ST/USN de uma resposta SSDP (cabeçalhos sem diferenciar maiúsculas). */
export function lerRespostaBusca(texto:string):{local:string;st:string;usn:string}|null{
 const linhas=texto.split(/\r?\n/);if(!/^HTTP\/1\.[01] 200/i.test(linhas[0]??''))return null;const h:Record<string,string>={};
 for(const l of linhas.slice(1)){const i=l.indexOf(':');if(i>0)h[l.slice(0,i).trim().toLowerCase()]=l.slice(i+1).trim()}
 if(!h.location||!/^http:\/\//i.test(h.location))return null;return {local:h.location,st:h.st??'',usn:h.usn??h.location};
}

const desescapar=(s:string)=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export const escapar=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function tag(xml:string,nome:string){const m=new RegExp('<(?:[\\w-]+:)?'+nome+'(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?'+nome+'>','i').exec(xml);return m?desescapar(m[1].trim()):''}

/** Descrição do aparelho (device description) → TV com o endereço de controle do AVTransport. */
export function lerDescricao(xml:string,local:string):TV|null{
 const base=tag(xml,'URLBase')||local,servicos=xml.match(/<(?:[\w-]+:)?service>[\s\S]*?<\/(?:[\w-]+:)?service>/gi)??[];
 const url=(rel:string)=>new URL(rel,base).href;let controle='',volume:string|undefined;
 for(const s of servicos){const t=tag(s,'serviceType'),c=tag(s,'controlURL');if(!c)continue;if(t.startsWith('urn:schemas-upnp-org:service:AVTransport:'))controle=url(c);else if(t.startsWith('urn:schemas-upnp-org:service:RenderingControl:'))volume=url(c)}
 if(!controle)return null;
 return {nome:tag(xml,'friendlyName')||'TV',fabricante:tag(xml,'manufacturer'),modelo:tag(xml,'modelName'),controle,...(volume?{volume}:{}),id:tag(xml,'UDN')||controle};
}

export function envelope(servico:string,acao:string,args:Record<string,string|number>){
 const corpo=Object.entries(args).map(([k,v])=>'<'+k+'>'+escapar(String(v))+'</'+k+'>').join('');
 return {cabecalhos:{'Content-Type':'text/xml; charset="utf-8"','SOAPACTION':'"'+servico+'#'+acao+'"'},
  corpo:'<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:'+acao+' xmlns:u="'+servico+'">'+corpo+'</u:'+acao+'></s:Body></s:Envelope>'};
}

/** Metadados DIDL-Lite: várias TVs (Samsung, LG) recusam a mídia sem o protocolInfo. */
export function didl(titulo:string,url:string,mime:string,duracaoMs?:number){
 const classe=mime.startsWith('video/')?'object.item.videoItem':mime.startsWith('audio/')?'object.item.audioItem.musicTrack':'object.item';
 return '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>'+escapar(titulo)+'</dc:title><upnp:class>'+classe+'</upnp:class><res protocolInfo="http-get:*:'+mime+':DLNA.ORG_OP=01;DLNA.ORG_FLAGS=01700000000000000000000000000000"'+(duracaoMs?' duration="'+tempoUpnp(duracaoMs)+'.000"':'')+'>'+escapar(url)+'</res></item></DIDL-Lite>';
}
export function tempoUpnp(ms:number){const s=Math.max(0,Math.floor(ms/1000)),p=(n:number)=>String(n).padStart(2,'0');return p(Math.floor(s/3600))+':'+p(Math.floor(s/60)%60)+':'+p(s%60)}
export function lerTempoUpnp(t:string){const m=/^(\d+):(\d{2}):(\d{2})(?:\.(\d+))?/.exec(t.trim());return m?((+m[1]*3600+ +m[2]*60+ +m[3])*1000+(m[4]?Math.round(Number('0.'+m[4])*1000):0)):0}

/** Erro SOAP (UPnPError) em português simples. */
function erroSoap(r:RespostaHttp,acao:string){const cod=tag(r.corpo,'errorCode'),desc=tag(r.corpo,'errorDescription');return Error('A TV recusou "'+acao+'"'+(cod?' (erro '+cod+(desc?': '+desc:'')+')':' (HTTP '+r.status+')')+'.')}

export class TransmissorTV{
 private ativa:TV|null=null;private rede:PrimitivasRede;
 constructor(rede:PrimitivasRede){this.rede=rede}
 get tv(){return this.ativa}
 /** Procura TVs na rede local. Aparelhos repetidos ou sem AVTransport ficam de fora. */
 async procurar(tempoMs=3000):Promise<TV[]>{
  const vistos=new Map<string,TV>(),locais=new Set<string>();
  for(const txt of await this.rede.buscar(mensagemBusca(Math.max(1,Math.min(5,Math.round(tempoMs/1000)))),tempoMs)){const r=lerRespostaBusca(txt);if(r)locais.add(r.local)}
  for(const local of locais){try{const d=await this.rede.http('GET',local,{},'');if(d.status!==200)continue;const tv=lerDescricao(d.corpo,local);if(tv&&!vistos.has(tv.id))vistos.set(tv.id,tv)}catch{/* aparelho que não respondeu: ignora */}}
  return [...vistos.values()].sort((a,b)=>a.nome.localeCompare(b.nome));
 }
 private async acao(acao:string,args:Record<string,string|number>,tv=this.ativa){if(!tv)throw Error('Escolha uma TV primeiro.');const e=envelope(SERVICO_AVT,acao,{InstanceID:0,...args});const r=await this.rede.http('POST',tv.controle,e.cabecalhos,e.corpo);if(r.status!==200)throw erroSoap(r,acao);return r.corpo}
 /** Serve o arquivo e manda a TV tocar. */
 async transmitir(tv:TV,arquivo:string,mime:string,titulo:string,duracaoMs?:number){
  if(!/^(video|audio)\//.test(mime))throw Error('Só vídeo ou áudio vão para a TV.');
  const url=await this.rede.servir(arquivo,mime);
  try{try{await this.acao('Stop',{},tv)}catch{/* TV parada já */}
   await this.acao('SetAVTransportURI',{CurrentURI:url,CurrentURIMetaData:didl(titulo,url,mime,duracaoMs)},tv);
   await this.acao('Play',{Speed:1},tv);this.ativa=tv;return url}
  catch(e){await this.rede.pararServir();throw e}
 }
 pausar(){return this.acao('Pause',{})}
 continuar(){return this.acao('Play',{Speed:1})}
 irPara(ms:number){return this.acao('Seek',{Unit:'REL_TIME',Target:tempoUpnp(ms)})}
 async posicao(){const c=await this.acao('GetPositionInfo',{});return {tempoMs:lerTempoUpnp(tag(c,'RelTime')),duracaoMs:lerTempoUpnp(tag(c,'TrackDuration'))}}
 async volume(v:number){const tv=this.ativa;if(!tv?.volume)throw Error('Esta TV não aceita volume pela rede.');const e=envelope(SERVICO_RC,'SetVolume',{InstanceID:0,Channel:'Master',DesiredVolume:Math.round(Math.max(0,Math.min(100,v)))});const r=await this.rede.http('POST',tv.volume,e.cabecalhos,e.corpo);if(r.status!==200)throw erroSoap(r,'SetVolume')}
 async parar(){try{if(this.ativa)await this.acao('Stop',{})}finally{this.ativa=null;await this.rede.pararServir()}}
}

/** Faixa pedida no cabeçalho Range (bytes=a-b, a-, -n) para um arquivo de `tamanho` bytes. Mesmo cálculo do servidor nativo. */
export function faixaPedida(range:string|undefined,tamanho:number):{inicio:number;fim:number}|'invalida'|null{
 if(!range)return null;const m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());if(!m||(!m[1]&&!m[2]))return 'invalida';
 let inicio:number,fim:number;if(!m[1]){const n=+m[2];if(!n)return 'invalida';inicio=Math.max(0,tamanho-n);fim=tamanho-1}else{inicio=+m[1];fim=m[2]?Math.min(+m[2],tamanho-1):tamanho-1}
 return inicio>fim||inicio>=tamanho?'invalida':{inicio,fim};
}

const MIMES:Record<string,string>={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',mkv:'video/x-matroska',webm:'video/webm','3gp':'video/3gpp',avi:'video/x-msvideo',ts:'video/mp2t',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',opus:'audio/ogg'};
/** Tipo que a TV recebe, pela extensão do arquivo (vídeo/áudio do Reprodutor). */
export function mimeDoArquivo(nome:string,tipo:'audio'|'video'){const e=/\.([a-z0-9]{1,5})$/i.exec(nome)?.[1]?.toLowerCase()??'';return MIMES[e]??(tipo==='video'?'video/mp4':'audio/mpeg')}
