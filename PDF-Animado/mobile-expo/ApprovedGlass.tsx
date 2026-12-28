// Marca e barra inferior da PMI para as telas com raiz própria (Leitor, Vozes, Conta e folhas).
import React from 'react';
import {View} from 'react-native';
import type {StudioRoute} from './studioNavigation';
import {Medir,Marca,BarraInferior,usePmi,type Destino} from './pmi/kit';
export const palette={background:'#dceef5',ink:'#082438',teal:'#007c83',active:'#006a72',panel:'#edf8fc',edge:'#ffffff'};
export function Brand({escuro=false}:{compact?:boolean;escuro?:boolean}){return <View style={[{alignItems:'center'},escuro&&{alignSelf:'center',backgroundColor:'#eef9fd',borderRadius:18,paddingHorizontal:14,paddingVertical:8}]}><Medir><Marca/></Medir></View>}
function Barra({active,onNavigate}:{active:StudioRoute;onNavigate:(route:StudioRoute)=>void}){const m=usePmi();return <View style={{paddingHorizontal:m.margem,paddingBottom:m.d(8),paddingTop:m.d(4)}}><BarraInferior ativa={(['reader','studio','voices','account'] as string[]).includes(active)?active as Destino:null} onIr={onNavigate}/></View>}
export function BottomNavigation(p:{active:StudioRoute;onNavigate:(route:StudioRoute)=>void}){return <Medir><Barra {...p}/></Medir>}
