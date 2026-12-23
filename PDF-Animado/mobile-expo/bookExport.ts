import {PDFDocument,StandardFonts,rgb,PDFHexString,type PDFFont} from 'pdf-lib';
import {readBookImage,bookImageSize} from './bookImage.ts';
import type {Digest} from './nativePortableWriter.ts';
import {coverMime,coverRect} from './bookCover.ts';
import {validateBook,textFor,normalizeBookLink,MIN_LETRA,corDoTitulo,letraDoTitulo,layoutDaPagina,type Draft,type Style,type Paragraph} from './bookModel.ts';
import {pedacos,quebrarLinhas} from './ebookTrechos.ts';
export async function exportBook(d:Draft,readCover?:(uri:string)=>Promise<Uint8Array>,digest?:Digest){
 validateBook(d);if(!d.title.trim()||!d.chapters.some(c=>c.paragraphs.some(p=>p.text.trim())))throw Error('Escreva título e conteúdo.');
 const pdf=await PDFDocument.create();pdf.setTitle(d.title);pdf.setAuthor(d.author);
 const fonts:Record<string,PDFFont>={};const fontNames={Serif:[StandardFonts.TimesRoman,StandardFonts.TimesRomanBold,StandardFonts.TimesRomanItalic,StandardFonts.TimesRomanBoldItalic],Sans:[StandardFonts.Helvetica,StandardFonts.HelveticaBold,StandardFonts.HelveticaOblique,StandardFonts.HelveticaBoldOblique],Mono:[StandardFonts.Courier,StandardFonts.CourierBold,StandardFonts.CourierOblique,StandardFonts.CourierBoldOblique]};
 for(const [family,variants] of Object.entries(fontNames))for(let i=0;i<4;i++)fonts[family+i]=await pdf.embedFont(variants[i]);
 // As letras padrão do PDF só têm o alfabeto latino (WinAnsi). Emoji ou símbolo fora dele faria a exportação inteira falhar;
 // cada caractere que a letra não tem vira '?', e o resto do livro sai normalmente.
 const conjuntos=new Map<PDFFont,Set<number>>();
 function limpo(text:string,font:PDFFont){let set=conjuntos.get(font);if(!set){set=new Set(font.getCharacterSet());conjuntos.set(font,set)}let out='';for(const ch of text){const cp=ch.codePointAt(0)!;out+=ch==='\n'||set.has(cp)?ch:cp===0xfe0f||cp===0x200d?'':/\s/.test(ch)?' ':'?'}return out}
 // Nada de letra pequena no livro: tamanho mínimo também para rascunhos antigos.
 const tam=(n:number)=>Math.max(MIN_LETRA,n);
 const W=420,H=747,M=d.margin,usable=W-2*M;let page=pdf.addPage([W,H]),y=H-M;
 function next(){page=pdf.addPage([W,H]);y=H-M}
 function lines(text:string,font:PDFFont,size:number){const out:string[]=[];for(const line of text.split('\n')){let current='';for(const word of line.split(/\s+/)){const candidate=current?current+' '+word:word;if(font.widthOfTextAtSize(candidate,size)<=usable){current=candidate;continue}if(current)out.push(current);current='';for(const char of word){if(current&&font.widthOfTextAtSize(current+char,size)>usable){out.push(current);current=''}current+=char}}out.push(current)}return out}
 function write(raw:string,s:Style,link?:string){const font=fonts[s.font+((s.bold?1:0)+(s.italic?2:0))],size=tam(s.size),text=limpo(raw,font),c=s.color.slice(1),color=rgb(parseInt(c.slice(0,2),16)/255,parseInt(c.slice(2,4),16)/255,parseInt(c.slice(4,6),16)/255);const all=lines(text,font,size);
  for(let i=0;i<all.length;i++){const line=all[i];if(y-size<M)next();const width=font.widthOfTextAtSize(line,size),x=s.align==='center'?(W-width)/2:s.align==='right'?W-M-width:M;const words=line.split(' ');if(s.align==='justify'&&i!==all.length-1&&words.length>1){const widths=words.map(w=>font.widthOfTextAtSize(w,size)),space=(usable-widths.reduce((a,b)=>a+b,0))/(words.length-1);let xx=M;for(let k=0;k<words.length;k++){page.drawText(words[k],{x:xx,y:y-size,font,size,color});xx+=widths[k]+space}}else page.drawText(line,{x,y:y-size,font,size,color});const lineWidth=s.align==='justify'&&i!==all.length-1&&words.length>1?usable:width;
   if(link&&line.trim()&&lineWidth>0){const uri=PDFHexString.of(Array.from(link,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(''));const annotation=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,y-size-2,x+lineWidth,y],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:uri}});page.node.addAnnot(pdf.context.register(annotation))}
   if(s.underline)page.drawLine({start:{x,y:y-size-2},end:{x:x+lineWidth,y:y-size-2},thickness:.7,color});if(s.strike)page.drawLine({start:{x,y:y-size*.65},end:{x:x+lineWidth,y:y-size*.65},thickness:.7,color});y-=size*d.line}
  y-=d.gap
 }
 function fontOf(s:Style){return fonts[s.font+((s.bold?1:0)+(s.italic?2:0))]}
 function colorOf(s:Style){const c=s.color.slice(1);return rgb(parseInt(c.slice(0,2),16)/255,parseInt(c.slice(2,4),16)/255,parseInt(c.slice(4,6),16)/255)}
 // Parágrafo com trechos formatados: cada pedaço usa sua fonte, cor, sublinhado e tachado.
 function writeRich(p:Paragraph,i:number,link?:string){const s=p.style,size=tam(s.size),full=textFor(p,i),prefix=full.slice(0,full.length-p.text.length);const space=fontOf(s).widthOfTextAtSize(' ',size);const all=quebrarLinhas(pedacos(p,prefix).map(x=>({...x,texto:limpo(x.texto,fontOf(x.estilo))})),usable,(t,st)=>fontOf(st).widthOfTextAtSize(t,size),s);
  for(const line of all){if(y-size<M)next();const justify=s.align==='justify'&&!line.ultima&&line.palavras.length>1;const gap=justify?(usable-line.palavras.reduce((a,w)=>a+w.largura,0))/(line.palavras.length-1):space;const x=justify||s.align==='left'?M:s.align==='center'?(W-line.largura)/2:W-M-line.largura;let xx=x;
   for(let k=0;k<line.palavras.length;k++){const w=line.palavras[k];for(const seg of w.segmentos){const color=colorOf(seg.estilo);page.drawText(seg.texto,{x:xx,y:y-size,font:fontOf(seg.estilo),size,color});const deco=k<line.palavras.length-1&&seg===w.segmentos[w.segmentos.length-1]?gap:0;if(seg.estilo.underline)page.drawLine({start:{x:xx,y:y-size-2},end:{x:xx+seg.largura+(line.palavras[k+1]?.segmentos[0].estilo.underline?deco:0),y:y-size-2},thickness:.7,color});if(seg.estilo.strike)page.drawLine({start:{x:xx,y:y-size*.65},end:{x:xx+seg.largura+(line.palavras[k+1]?.segmentos[0].estilo.strike?deco:0),y:y-size*.65},thickness:.7,color});xx+=seg.largura}if(k<line.palavras.length-1)xx+=gap}
   const lineWidth=justify?usable:line.largura;if(link&&line.palavras.length&&lineWidth>0){const uri=PDFHexString.of(Array.from(link,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(''));const annotation=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,y-size-2,x+lineWidth,y],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:uri}});page.node.addAnnot(pdf.context.register(annotation))}
   y-=size*d.line}
  y-=d.gap
 }
 const cover:Style={font:letraDoTitulo(d),size:30,bold:true,italic:false,underline:false,strike:false,align:'center',color:'#07192c',list:'none'},titulo:Style={...cover,color:corDoTitulo(d)};
 if(d.cover){if(!readCover)throw Error('Arquivo de capa local indisponível.');const bytes=await readCover(d.cover.uri),mime=coverMime(bytes);if(mime!==d.cover.mime)throw Error('Tipo de capa alterado.');const image=mime==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);if(image.width*image.height>24000000)throw Error('Imagem de capa excede 24 megapixels.');page.drawImage(image,coverRect(image.width,image.height,W,H,d.cover.fit));if(d.cover.showText){page.drawRectangle({x:0,y:H*.31,width:W,height:H*.4,color:rgb(1,1,1),opacity:.88});y=H*.68;write(d.title,titulo);write(d.subtitle,{...cover,size:16,bold:false});write(d.author,{...cover,size:18})}}
 else{y=H*.68;write(d.title,titulo);write(d.subtitle,{...cover,size:16,bold:false});write(d.author,{...cover,size:18})}
 const layout=layoutDaPagina(d),tituloCap:Style={...titulo,size:23,align:'left'};
 for(const [ci,c] of d.chapters.entries()){
  if(layout==='abertura'){next();y=H*.58;write(c.title,{...titulo,size:28,align:'center'});next()}
  else if(layout==='continuo'&&ci>0&&y-(23*d.line+tam(18)*d.line*2+40)>=M){y-=Math.max(d.gap,12);page.drawLine({start:{x:W/2-40,y},end:{x:W/2+40,y},thickness:.8,color:rgb(.6,.6,.6)});y-=24;write(c.title,tituloCap)}
  else{next();write(c.title,tituloCap)}
  for(const [i,p] of c.paragraphs.entries()){{const link=p.link===undefined?undefined:normalizeBookLink(p.link);if(p.spans?.length)writeRich(p,i,link);else write(textFor(p,i),p.style,link)}if(p.image){if(!readCover||!digest)throw Error('Imagem interna local indisponível.');const bytes=await readBookImage(p.image,readCover,digest),image=p.image.mime==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes),size=bookImageSize(image.width,image.height,usable,H-2*M-30,p.image.widthPercent);if(y-size.height<M)next();page.drawImage(image,{x:(W-size.width)/2,y:y-size.height,...size});y-=size.height+d.gap;if(p.image.caption.trim())write(p.image.caption,{...p.style,size:tam(p.style.size-2),align:'center',list:'none'})}}}
 if(d.back.trim()){next();write(d.back,{...cover,size:16,bold:false,align:'left'})}
 return pdf.save({useObjectStreams:false});
}
