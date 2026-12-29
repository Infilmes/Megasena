// Liga o idioma às telas: todo <Text>, rótulo de acessibilidade e texto de campo vazio passa por aqui ao ser desenhado.
import {Alert,Animated,Text} from 'react-native';
import {File,Paths} from 'expo-file-system';
import {criarTradutor,idiomaDoAparelho,lerEscolha,type Dicionario,type Idioma} from './idioma';
const arquivo=()=>new File(Paths.document,'pmi-idioma.json');
let atual:Idioma='pt',tradutor:((t:string)=>string)|null=null;const ouvintes=new Set<()=>void>();
const ligar=(i:Idioma)=>{atual=i;if(i==='en'&&!tradutor){const d=require('./idiomas/en.json') as Dicionario;tradutor=criarTradutor({...d,exatos:{...d.exatos,'Concluir digitação':'Done typing',IA:'AI','IA Motion':'AI Motion'},modelos:[...d.modelos,['quadro {0}','frame {0}']]})}};
export const idiomaAtual=()=>atual;
export const t=(texto:string)=>atual==='en'&&tradutor?tradutor(texto):texto;
export const localDaFala=()=>atual==='en'?'en-US':'pt-BR';
export function mudarIdioma(i:Idioma){ligar(i);try{const f=arquivo();if(f.exists)f.delete();f.create();f.writeSync(JSON.stringify({idioma:i}))}catch{/* vale só nesta abertura */}ouvintes.forEach(x=>x())}
export const ouvirIdioma=(f:()=>void)=>{ouvintes.add(f);return()=>{ouvintes.delete(f)}};
const simples=(x:unknown)=>typeof x==='string'||typeof x==='number';
function filhos(c:unknown):unknown{
 if(typeof c==='string')return t(c);if(!Array.isArray(c))return c;
 if(c.every(x=>simples(x)||x===null||x===undefined||typeof x==='boolean')&&c.some(x=>typeof x==='string'))return t(c.filter(simples).join(''));
 return c.map(x=>typeof x==='string'?t(x):x)}
const ROTULOS=['accessibilityLabel','accessibilityHint','placeholder'] as const;
function props(tipo:unknown,p:any){
 if(atual==='pt'||!p)return p;let n=p;
 for(const k of ROTULOS)if(typeof p[k]==='string'){const v=t(p[k]);if(v!==p[k])n={...n,[k]:v}}
 if((tipo===Text||tipo===Animated.Text)&&!p.original&&p.children!==undefined){const v=filhos(p.children);if(v!==p.children)n={...n,children:v}}
 return n}
let ligado=false;
export function ligarIdioma(){
 if(ligado)return;ligado=true;
 let e:Idioma|null=null;try{const f=arquivo();e=f.exists?lerEscolha(f.textSync()):null}catch{/* primeira abertura */}
 let local:string|undefined;try{local=Intl.DateTimeFormat().resolvedOptions().locale}catch{/* fica português */}
 ligar(e??idiomaDoAparelho(local));
 const R=require('react/jsx-runtime');for(const k of ['jsx','jsxs'] as const){const o=R[k];R[k]=(a:unknown,b:unknown,c:unknown)=>o(a,props(a,b),c)}
 const React=require('react'),ce=React.createElement;React.createElement=(a:unknown,b:unknown,...c:unknown[])=>ce(a,props(a,b),...(a===Text&&atual==='en'?c.map(x=>typeof x==='string'?t(x):x):c));
 const alerta=Alert.alert.bind(Alert);Alert.alert=(titulo,msg,botoes,op)=>alerta(titulo?t(titulo):titulo,msg?t(msg):msg,botoes?.map(b=>({...b,text:b.text?t(b.text):b.text})),op)}
ligarIdioma();
