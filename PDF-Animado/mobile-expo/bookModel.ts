import {validateCover,type CoverDesign} from './bookCover.ts';
import {validateBookImage,type BookImage} from './bookImage.ts';
import {validarTrechos,type Trecho} from './ebookTrechos.ts';
export type Style={bold:boolean;italic:boolean;underline:boolean;strike:boolean;font:'Serif'|'Sans'|'Mono';size:number;color:string;align:'left'|'center'|'right'|'justify';list:'none'|'bullet'|'number'};
export type Paragraph={text:string;style:Style;link?:string;image?:BookImage;spans?:Trecho[]};
export type Chapter={title:string;paragraphs:Paragraph[]};
export type Draft={version:1;title:string;author:string;subtitle:string;back:string;cover?:CoverDesign;margin:number;line:number;gap:number;chapters:Chapter[]};
export const defaultStyle:Style={bold:false,italic:false,underline:false,strike:false,font:'Serif',size:16,color:'#222222',align:'left',list:'none'};
export const paragraph=():Paragraph=>({text:'',style:{...defaultStyle}});
export const chapter=(n=1):Chapter=>({title:'Capítulo '+n,paragraphs:[paragraph()]});
export const emptyBook=():Draft=>({version:1,title:'',author:'',subtitle:'',back:'',margin:48,line:1.25,gap:8,chapters:[chapter()]});
// Explicit web addresses only. Exporting a PDF never opens or fetches the URL.
export function normalizeBookLink(input:string){
 if(typeof input!=='string')throw Error('Link inválido.');
 const link=input.trim();
 if(link.length>2048||/[^\x21-\x7e]|\\|%(?![a-fA-F0-9]{2})/.test(link))throw Error('Use um endereço HTTP ou HTTPS válido, sem espaços.');
 const parts=/^https?:\/\/([A-Za-z0-9.-]+)(?::([0-9]{1,5}))?(?:[/?#][^\s]*)?$/i.exec(link);
 if(!parts||parts[1].length>253||parts[1].split('.').some(label=>!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))||(parts[2]!==undefined&&(Number(parts[2])<1||Number(parts[2])>65535)))throw Error('Use um endereço HTTP ou HTTPS válido, sem credenciais.');
 return link;
}
export function validateBook(d:Draft){
 const require=(v:unknown)=>{if(!v)throw Error('Projeto de e-book inválido')};
 require(d.version===1&&[d.title,d.author,d.subtitle,d.back].every(x=>typeof x==='string'&&x.length<=20000));
 if(d.cover!==undefined)validateCover(d.cover);
 require(Number.isFinite(d.margin)&&d.margin>=24&&d.margin<=96&&Number.isFinite(d.line)&&d.line>=1&&d.line<=2&&Number.isFinite(d.gap)&&d.gap>=0&&d.gap<=40);
 require(Array.isArray(d.chapters)&&d.chapters.length>0&&d.chapters.length<=1000);
 let n=0,total=0;for(const c of d.chapters){require(typeof c.title==='string'&&c.title.length<=500&&Array.isArray(c.paragraphs)&&c.paragraphs.length>0);for(const p of c.paragraphs){n++;require(typeof p.text==='string'&&p.text.length<=200000);total+=p.text.length;if(p.link!==undefined)normalizeBookLink(p.link);if(p.image!==undefined)validateBookImage(p.image);if(p.spans!==undefined)validarTrechos(p.spans,p.text.length);const s=p.style;require(s&&['bold','italic','underline','strike'].every(k=>typeof s[k as keyof Style]==='boolean')&&['Serif','Sans','Mono'].includes(s.font)&&['left','center','right','justify'].includes(s.align)&&['none','bullet','number'].includes(s.list)&&Number.isFinite(s.size)&&s.size>=8&&s.size<=48&&/^#[a-fA-F0-9]{6}$/.test(s.color))}}
 require(n<=10000&&total<=2000000);return d;
}
export function move<T>(a:T[],i:number,delta:number){if(i<0||i>=a.length)throw Error('Seleção inválida');const out=[...a],to=Math.min(a.length-1,Math.max(0,i+delta));out.splice(to,0,out.splice(i,1)[0]);return out}
export function textFor(p:Paragraph,i:number){return (p.style.list==='bullet'?'• ':p.style.list==='number'?(i+1)+'. ':'')+p.text}
