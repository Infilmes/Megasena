// Confere um MP4 lendo as caixas (ISO BMFF): faixas, codecs, duração, tamanho e número de quadros.
// Usado no aparelho logo depois de exportar (lê o arquivo de volta) e no teste com FFmpeg.
export type FaixaMP4={tipo:'video'|'audio'|'outro';codec:string;duracaoMs:number;amostras:number;largura?:number;altura?:number;canais?:number;taxa?:number};
export type ConferenciaMP4={duracaoMs:number;faixas:FaixaMP4[];video?:FaixaMP4;audio?:FaixaMP4};

export function conferirMP4(bytes:Uint8Array):ConferenciaMP4{
 if(!(bytes instanceof Uint8Array)||bytes.length<32)throw Error('Arquivo MP4 vazio ou curto demais.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let orcamento=200000;
 type Caixa={tipo:string;ini:number;fim:number};
 const tipo=(at:number)=>String.fromCharCode(bytes[at],bytes[at+1],bytes[at+2],bytes[at+3]);
 function caixas(ini:number,fim:number):Caixa[]{const r:Caixa[]=[];for(let at=ini;at<fim;){if(--orcamento<0||fim-at<8)throw Error('Caixa MP4 inválida.');let n=v.getUint32(at),h=8;if(n===1){const g=v.getBigUint64(at+8);if(g>BigInt(fim-at))throw Error('Caixa MP4 truncada.');n=Number(g);h=16}else if(n===0)n=fim-at;if(n<h||n>fim-at)throw Error('Caixa MP4 truncada.');r.push({tipo:tipo(at+4),ini:at+h,fim:at+n});at+=n}return r}
 const uma=(l:Caixa[],t:string)=>{const a=l.filter(c=>c.tipo===t);if(a.length!==1)throw Error('MP4 sem a caixa '+t+'.');return a[0]};
 const topo=caixas(0,bytes.length);uma(topo,'ftyp');if(!topo.some(c=>c.tipo==='mdat'&&c.fim>c.ini))throw Error('MP4 sem dados de mídia.');
 const moov=uma(topo,'moov'),filhos=caixas(moov.ini,moov.fim),mvhd=uma(filhos,'mvhd');
 const tempo=(c:Caixa)=>{const ver=bytes[c.ini];if(ver===1)return {escala:v.getUint32(c.ini+20),dur:Number(v.getBigUint64(c.ini+24))};return {escala:v.getUint32(c.ini+12),dur:v.getUint32(c.ini+16)}};
 const mt=tempo(mvhd);if(!(mt.escala>0))throw Error('Escala de tempo inválida.');
 const faixas:FaixaMP4[]=[];
 for(const trak of filhos.filter(c=>c.tipo==='trak')){const mdia=uma(caixas(trak.ini,trak.fim),'mdia'),m=caixas(mdia.ini,mdia.fim),hd=uma(m,'hdlr'),mdhd=uma(m,'mdhd'),h=tipo(hd.ini+8);
  const stbl=uma(caixas(uma(m,'minf').ini,uma(m,'minf').fim),'stbl'),st=caixas(stbl.ini,stbl.fim),stsd=uma(st,'stsd'),stsz=uma(st,'stsz');
  const entrada=stsd.ini+8,codec=tipo(entrada+4),tm=tempo(mdhd);
  const f:FaixaMP4={tipo:h==='vide'?'video':h==='soun'?'audio':'outro',codec,duracaoMs:tm.escala>0?Math.round(tm.dur*1000/tm.escala):0,amostras:v.getUint32(stsz.ini+8)};
  if(f.tipo==='video'){f.largura=v.getUint16(entrada+8+24);f.altura=v.getUint16(entrada+8+26)}
  if(f.tipo==='audio'){f.canais=v.getUint16(entrada+8+16);f.taxa=v.getUint32(entrada+8+24)>>>16}
  faixas.push(f)}
 const video=faixas.find(f=>f.tipo==='video'),audio=faixas.find(f=>f.tipo==='audio');
 return {duracaoMs:Math.round(mt.dur*1000/mt.escala),faixas,...(video?{video}:{}),...(audio?{audio}:{})};
}

/** Exige H.264 com o tamanho e a duração pedidos e, se houver som na linha do tempo, AAC. Devolve o texto mostrado ao usuário. */
export function exigirVideo(c:ConferenciaMP4,o:{largura:number;altura:number;duracaoMs:number;fps:number;comAudio:boolean}):string{
 const vi=c.video;if(!vi)throw Error('O MP4 ficou sem imagem.');
 if(vi.codec!=='avc1'&&vi.codec!=='avc3')throw Error('O MP4 não está em H.264 ('+vi.codec+').');
 if(vi.largura!==o.largura||vi.altura!==o.altura)throw Error('Tamanho do vídeo diferente do pedido ('+vi.largura+'×'+vi.altura+').');
 const quadros=Math.ceil(o.duracaoMs*o.fps/1000),tol=Math.max(2,Math.round(o.fps/10));
 if(Math.abs(vi.amostras-quadros)>tol)throw Error('O MP4 tem '+vi.amostras+' quadros; eram '+quadros+'.');
 if(Math.abs(c.duracaoMs-o.duracaoMs)>Math.max(150,2000/o.fps))throw Error('Duração do MP4 ('+c.duracaoMs+' ms) diferente da animação ('+o.duracaoMs+' ms).');
 if(o.comAudio&&(!c.audio||c.audio.codec!=='mp4a'))throw Error('O MP4 ficou sem o som da linha do tempo.');
 return 'Conferido: H.264 '+vi.largura+'×'+vi.altura+', '+vi.amostras+' quadros, '+(c.duracaoMs/1000).toFixed(1).replace('.',',')+' s'+(c.audio?', som AAC':', sem som');
}
