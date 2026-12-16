// Ferramenta de desenvolvimento (não entra no aplicativo): converte uma fonte TrueType
// de licença livre (SIL OFL 1.1) no formato "typeface" lido pelo FontLoader do Three.js.
// Uso: node cenaFonteGerar.ts /caminho/Poppins-Bold.ttf cenaFonte.ts
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

type Point={x:number;y:number;on:boolean};
type Glyph={contours:Point[][];advance:number;xMin:number;xMax:number};

export function parseTrueType(bytes:Uint8Array){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);const tables=new Map<string,number>();
 const count=v.getUint16(4);for(let i=0;i<count;i++){const at=12+i*16;tables.set(String.fromCharCode(...bytes.subarray(at,at+4)),v.getUint32(at+8))}
 const need=(t:string)=>{const o=tables.get(t);if(o===undefined)throw Error('Tabela ausente: '+t);return o};
 const head=need('head'),unitsPerEm=v.getUint16(head+18),longLoca=v.getInt16(head+50)===1;
 const bbox={xMin:v.getInt16(head+36),yMin:v.getInt16(head+38),xMax:v.getInt16(head+40),yMax:v.getInt16(head+42)};
 const numGlyphs=v.getUint16(need('maxp')+4),hhea=need('hhea'),ascender=v.getInt16(hhea+4),descender=v.getInt16(hhea+6),metrics=v.getUint16(hhea+34),hmtx=need('hmtx');
 const advance=(g:number)=>v.getUint16(hmtx+4*Math.min(g,metrics-1));
 const loca=need('loca'),glyf=need('glyf');const offset=(g:number)=>longLoca?v.getUint32(loca+4*g):v.getUint16(loca+2*g)*2;
 // cmap formato 4 (Unicode BMP)
 const cmap=need('cmap');let sub=-1;for(let i=0;i<v.getUint16(cmap+2);i++){const p=v.getUint16(cmap+4+i*8),e=v.getUint16(cmap+6+i*8),o=v.getUint32(cmap+8+i*8);if(v.getUint16(cmap+o)===4&&(p===3&&e===1||p===0)){sub=cmap+o;break}}
 if(sub<0)throw Error('cmap formato 4 ausente.');
 const segs=v.getUint16(sub+6)/2,ends=sub+14,starts=ends+segs*2+2,deltas=starts+segs*2,ranges=deltas+segs*2;
 function glyphIndex(code:number){for(let i=0;i<segs;i++){const end=v.getUint16(ends+i*2);if(code>end)continue;const start=v.getUint16(starts+i*2);if(code<start)return 0;const delta=v.getInt16(deltas+i*2),range=v.getUint16(ranges+i*2);if(!range)return (code+delta)&0xffff;const g=v.getUint16(ranges+i*2+range+(code-start)*2);return g?(g+delta)&0xffff:0}return 0}
 function outline(g:number,depth=0):Point[][]{if(depth>6||g>=numGlyphs)throw Error('Glifo inválido.');const start=offset(g),end=offset(g+1);if(end<=start)return [];const at=glyf+start,n=v.getInt16(at);
  if(n>=0){const endPts:number[]=[];for(let i=0;i<n;i++)endPts.push(v.getUint16(at+10+i*2));const total=n?endPts[n-1]+1:0;let p=at+10+n*2;p+=2+v.getUint16(p);const flags:number[]=[];while(flags.length<total){const f=bytes[p++];flags.push(f);if(f&8){let r=bytes[p++];while(r--)flags.push(f)}}
   const xs:number[]=[],ys:number[]=[];let x=0;for(const f of flags){if(f&2){const d=bytes[p++];x+=f&16?d:-d}else if(!(f&16)){x+=v.getInt16(p);p+=2}xs.push(x)}let y=0;for(const f of flags){if(f&4){const d=bytes[p++];y+=f&32?d:-d}else if(!(f&32)){y+=v.getInt16(p);p+=2}ys.push(y)}
   const contours:Point[][]=[];let first=0;for(const last of endPts){const c:Point[]=[];for(let i=first;i<=last;i++)c.push({x:xs[i],y:ys[i],on:!!(flags[i]&1)});contours.push(c);first=last+1}return contours}
  const result:Point[][]=[];let p=at+10,more=true;while(more){const f=v.getUint16(p),child=v.getUint16(p+2);p+=4;let dx=0,dy=0;if(f&1){dx=v.getInt16(p);dy=v.getInt16(p+2);p+=4}else{dx=v.getInt8(p);dy=v.getInt8(p+1);p+=2}if(!(f&2))throw Error('Composição por pontos não suportada.');
   let a=1,b=0,c=0,d=1;const f2=(q:number)=>v.getInt16(q)/16384;if(f&8){a=d=f2(p);p+=2}else if(f&0x40){a=f2(p);d=f2(p+2);p+=4}else if(f&0x80){a=f2(p);b=f2(p+2);c=f2(p+4);d=f2(p+6);p+=8}
   for(const contour of outline(child,depth+1))result.push(contour.map(q=>({x:a*q.x+c*q.y+dx,y:b*q.x+d*q.y+dy,on:q.on})));more=!!(f&0x20)}return result}
 function glyph(code:number):Glyph|null{const g=glyphIndex(code);if(!g)return null;const contours=outline(g);const all=contours.flat();return {contours,advance:advance(g),xMin:all.length?Math.min(...all.map(q=>q.x)):0,xMax:all.length?Math.max(...all.map(q=>q.x)):0}}
 return {unitsPerEm,bbox,ascender,descender,glyph};
}

/** Converte um contorno TrueType (pontos dentro/fora da curva) em comandos m/l/q do typeface. */
export function contourCommands(c:Point[]):string[]{
 if(c.length<2)return [];const n=c.length;let s=c.findIndex(q=>q.on);const out:string[]=[];const r=(x:number)=>String(Math.round(x));
 let startPoint:Point;if(s<0){startPoint={x:(c[n-1].x+c[0].x)/2,y:(c[n-1].y+c[0].y)/2,on:true};s=0}else{startPoint=c[s]}
 out.push('m',r(startPoint.x),r(startPoint.y));let control:Point|null=null;
 const ordered=c.slice(s).concat(c.slice(0,s));if(c[s]&&c[s].on)ordered.shift();ordered.push(startPoint);
 for(const q of ordered){if(q.on){if(control){out.push('q',r(q.x),r(q.y),r(control.x),r(control.y));control=null}else out.push('l',r(q.x),r(q.y))}else{if(control){const mid={x:(control.x+q.x)/2,y:(control.y+q.y)/2};out.push('q',r(mid.x),r(mid.y),r(control.x),r(control.y))}control=q}}
 return out;
}

export const cenaCaracteres=(()=>{let s='';for(let c=32;c<127;c++)s+=String.fromCharCode(c);return s+'ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûüºª°«»–—…“”‘’€'})();

export function buildTypeface(bytes:Uint8Array,family:string){
 const f=parseTrueType(bytes),glyphs:Record<string,{ha:number;x_min:number;x_max:number;o:string}>={};
 for(const ch of Array.from(cenaCaracteres)){const g=f.glyph(ch.codePointAt(0)!);if(!g)continue;glyphs[ch]={ha:g.advance,x_min:g.xMin,x_max:g.xMax,o:g.contours.flatMap(contourCommands).join(' ')}}
 return {glyphs,familyName:family,ascender:f.ascender,descender:f.descender,underlinePosition:-100,underlineThickness:50,boundingBox:{xMin:f.bbox.xMin,yMin:f.bbox.yMin,xMax:f.bbox.xMax,yMax:f.bbox.yMax},resolution:f.unitsPerEm,original_font_information:{format:0,copyright:'Copyright 2020 The Poppins Project Authors (https://github.com/itfoundry/Poppins)',license:'SIL Open Font License, Version 1.1 (cena-fonte-OFL.txt)'},cssFontWeight:'bold',cssFontStyle:'normal'};
}

if(process.argv[1]&&process.argv[1].endsWith('cenaFonteGerar.ts')){
 const [src,dest]=process.argv.slice(2);if(!src||!dest)throw Error('Uso: node cenaFonteGerar.ts fonte.ttf cenaFonte.ts');
 const bytes=new Uint8Array(readFileSync(src)),sha=createHash('sha256').update(bytes).digest('hex');
 const face=buildTypeface(bytes,'Poppins Bold');
 writeFileSync(dest,'// Gerado por cenaFonteGerar.ts a partir de Poppins-Bold.ttf (SHA-256 '+sha+').\n// Fonte sob SIL Open Font License 1.1: ver assets/cena-fonte-OFL.txt.\nexport const cenaFonte='+JSON.stringify(face)+';\n');
 console.log('glifos',Object.keys(face.glyphs).length,'sha256',sha);
}
