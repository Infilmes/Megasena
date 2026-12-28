// Ícones vetoriais da PMI (traço, 24x24), nítidos em qualquer densidade de tela.
import React from 'react';
import Svg,{Path,Circle,Rect} from 'react-native-svg';
const P={
 menu:['M4 7h16M4 12h16M4 17h16'],voltar:['M15 5l-7 7 7 7'],avancar:['M9 5l7 7-7 7'],sino:['M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17C3.500 16 6 15 6 9z','M10 20.500h4'],
 brilho:['M12 2.500c1.200 5.500 4 8.300 9.500 9.500-5.500 1.200-8.300 4-9.500 9.500-1.200-5.500-4-8.300-9.500-9.500 5.500-1.200 8.300-4 9.500-9.500z'],
 microfone:['M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z','M5.500 11a6.500 6.500 0 0 0 13 0','M12 17.500V21M8.500 21h7'],
 tocar:['M7 4l13 8-13 8z'],pausar:['M8 5v14M16 5v14'],parar:['M6 6h12v12H6z'],
 livro:['M12 6c-2-1.700-5-2-9-2v14c4 0 7 .3 9 2 2-1.700 5-2 9-2V4c-4 0-7 .3-9 2z','M12 6v14'],
 camadas:['M12 3l9 4.700-9 4.700-9-4.700z','M3 12l9 4.700L21 12','M3 16.300L12 21l9-4.700'],
 onda:['M4 10v4M8 7v10M12 3v18M16 7v10M20 10v4'],video:['M3 6.500A1.500 1.500 0 0 1 4.500 5h10A1.500 1.500 0 0 1 16 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-10A1.500 1.500 0 0 1 3 17.500z','M16 10l5-3.500v11L16 14z'],
 escanear:['M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5','M7 12h10'],cantos:['M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'],
 lapis:['M4 20l1-5L16.500 3.500l4 4L9 19z','M14 6l4 4'],documento:['M6 2.500h8l5 5v14H6z','M14 2.500v5h5','M9 12.500h7M9 16.500h7'],pasta:['M3 6h6l2 2.500h10V19H3z'],
 imagem:['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z','M3.500 18l5.500-6 4 4 2.500-2.500 5 4.500'],
 cubo:['M12 2.500l8.500 4.700v9.600L12 21.500l-8.500-4.700V7.200z','M3.500 7.200L12 12l8.500-4.800M12 12v9.500'],
 texto:['M4 7V4h16v3','M12 4v16M9 20h6'],mais:['M12 4v16M4 12h16'],certo:['M4.500 12.500l5 5L19.500 7'],fechar:['M6 6l12 12M18 6L6 18'],
 lixeira:['M4 6.500h16M9 6.500V3.500h6v3M6.500 6.500l1 14h9l1-14','M10 10.500v6.500M14 10.500v6.500'],
 desfazer:['M9 5L4 10l5 5','M4 10h10a5.500 5.500 0 0 1 0 11h-3'],girar:['M20 12a8 8 0 1 1-2.500-5.800','M20 3v5h-5'],
 salvar:['M4 4h13l3 3v13H4z','M8 4v5h8V4M7.500 20v-6.500h9V20'],compartilhar:['M12 15V3M7.500 7L12 2.800 16.500 7','M5 12v8.500h14V12'],
 ajustes:['M4 6.500h16M4 12h16M4 17.500h16'],nota:['M9 18V5l11-2v13'],relogio:['M12 7v5.500l3.500 2'],elo:['M10 15l-1.500 1.500a4 4 0 0 1-5.600-5.600L6 7.800a4 4 0 0 1 5.600 0','M14 9l1.500-1.500a4 4 0 0 1 5.600 5.600L18 16.200a4 4 0 0 1-5.600 0'],
 som:['M4 9.500h3.500L12 5.500v13l-4.500-4H4z','M15.500 9a4.500 4.500 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11'],mudo:['M4 9.500h3.500L12 5.500v13l-4.500-4H4z','M16 9.500l5 5M21 9.500l-5 5'],
 transmitir:['M4 8V4.500h17V20h-6','M4 12a8 8 0 0 1 8 8M4 16a4 4 0 0 1 4 4'],tesoura:['M8.200 8.200L20 20M8.200 15.800L20 4'],copiar:['M8 8h12v12H8z','M16 8V4H4v12h4'],
 mover:['M12 2.500v19M2.500 12h19M9 5.500l3-3 3 3M9 18.500l3 3 3-3M5.500 9l-3 3 3 3M18.500 9l3 3-3 3'],varinha:['M3.500 17.500L16 5l3.500 3.500L7 21z','M13 8l3.500 3.500M5 3v5M2.500 5.500h5M20 13v3M18.500 14.500h3'],
 sol:['M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'],camera:['M4 7h4l1.500-3h5L16 7h4v13H4z'],olho:['M2 12c2.500-4.500 6-7 10-7s7.500 2.500 10 7c-2.500 4.500-6 7-10 7S4.500 16.500 2 12z'],
 pessoa:['M5 21v-3a7 7 0 0 1 14 0v3z'],acessivel:['M3 8.8l9 2.200 9-2.200M12 11v4.500M12 15.500l-4.500 6M12 15.500l4.500 6'],seta:['M6 9l6 6 6-6'],subir:['M6 15l6-6 6 6'],ajuda:['M9 9.200a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400','M12 17.300v.2'],
 menos:['M4 12h16'],pontos:[],mao:['M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 11V4.500a1.500 1.500 0 0 1 3 0V11M13 11V5.500a1.500 1.500 0 0 1 3 0V12M16 12V8.500a1.500 1.500 0 0 1 3 0V15a6.500 6.500 0 0 1-12 3.500L3.800 13.800a1.500 1.500 0 0 1 2.400-1.700L7 13'],orbita:['M12 4.500c4.700 0 8.500 3.400 8.500 7.500s-3.800 7.500-8.500 7.500S3.500 16.100 3.500 12','M3.500 12c0-2.200 3.800-4 8.500-4s8.500 1.800 8.500 4-3.800 4-8.500 4','M1.500 14.500l2-2.700 2.700 2'],
} as const;
export type NomeIcone=keyof typeof P;
const C:Partial<Record<NomeIcone,[number,number,number,boolean?][]>>={tesoura:[[6,6,2.8],[6,18,2.8]],nota:[[6.2,18,2.8],[17.200,16,2.8]],relogio:[[12,12,9]],ajuda:[[12,12,9.300]],sol:[[12,12,4]],camera:[[12,13.500,3.8]],olho:[[12,12,3]],pessoa:[[12,7,4]],acessivel:[[12,4.300,2.300]],imagem:[[8.500,8.500,1.800]],pontos:[[5,12,1.500,true],[12,12,1.500,true],[19,12,1.500,true]],ajustes:[[15.500,6.500,2,true],[9,12,2,true],[15,17.500,2,true]]};
export function Icone({nome,cor='#071a30',t=22,traco=1.7}:{nome:NomeIcone;cor?:string;t?:number;traco?:number}){
 return <Svg width={t} height={t} viewBox="0 0 24 24" fill="none">{P[nome].map((d,i)=><Path key={i} d={d} stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" fill="none"/>)}{C[nome]?.map(([x,y,r,cheio],i)=><Circle key={'c'+i} cx={x} cy={y} r={r} stroke={cor} strokeWidth={traco} fill={cheio?cor:'none'}/>)}</Svg>}
/** Selo em relevo com ícone branco (ferramentas sem arte própria e título das telas). */
export function Selo({nome,t}:{nome:NomeIcone;t:number}){
 return <Svg width={t} height={t} viewBox="0 0 24 24" fill="none"><Rect width={24} height={24} fill="none"/>{P[nome].map((d,i)=><Path key={i} d={d} stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/>)}{C[nome]?.map(([x,y,r],i)=><Circle key={'c'+i} cx={x} cy={y} r={r} stroke="#fff" strokeWidth={1.8}/>)}</Svg>}
