// Tela "Telão 3D" (Criar em 3D): abre direto o "Criar meu Telão 3D". Não há bicho nem cena pronta:
// a pessoa descreve o que quiser (escrevendo ou ditando) e o app monta a cena 3D a olho nu saindo da tela.
// (Os exemplos fixos Gato/Dragão saíram da interface em 22/12/2026, por decisão da proprietária; camadas
// antigas que já tenham um deles continuam abrindo no Animar e no leitor — telaoCena.ts preservado.)
import React from 'react';
import type {Timeline} from './timelineModel';
import TelaoCriar from './TelaoCriar';

export default function TelaoStudio({onBack,onAnimar,onPDF,onIlustrar}:{onBack:()=>void;onAnimar?:(t:Timeline)=>void;onPDF?:(t:Timeline)=>void;onIlustrar?:()=>void}){
 return <TelaoCriar onBack={onBack} onAnimar={onAnimar} onPDF={onPDF} onIlustrar={onIlustrar}/>;
}
