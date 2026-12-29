// Escolha do idioma do app (Conta e menu). Os dois nomes aparecem sempre na própria língua.
import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {idiomaAtual,mudarIdioma} from '../idiomaTela';
import type {Idioma} from '../idioma';
import {cor,estiloVidro,fundos} from './kit';
const NOMES:readonly [Idioma,string][]=[['pt','Português (Brasil)'],['en','English']];
export default function EscolhaIdioma(){const atual=idiomaAtual();
 return <View accessibilityRole="radiogroup" style={{flexDirection:'row',gap:10}}>{NOMES.map(([id,nome])=>{const on=id===atual;return <Pressable key={id} testID={'idioma-'+id} accessibilityRole="radio" accessibilityState={{checked:on}} accessibilityLabel={nome} onPress={()=>{if(!on)mudarIdioma(id)}} style={[estiloVidro,{flex:1,minHeight:48,borderRadius:16,alignItems:'center',justifyContent:'center',paddingHorizontal:8},on&&{backgroundColor:cor.teal,backgroundImage:fundos.teal}]}><Text style={{fontSize:15,fontWeight:'700',textAlign:'center',color:on?'#fff':cor.tinta}}>{nome}</Text></Pressable>})}</View>}
