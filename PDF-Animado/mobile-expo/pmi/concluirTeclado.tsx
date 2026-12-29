// iPhone e iPad não têm tecla para fechar o teclado em texto de várias linhas: botão "Concluir" logo acima dele.
import React,{useEffect,useState} from 'react';
import {Keyboard,Platform,Pressable,Text} from 'react-native';
import {cor,estiloVidro} from './kit';
export default function ConcluirTeclado(){const [altura,setAltura]=useState(0);
 useEffect(()=>{if(Platform.OS!=='ios')return;const a=Keyboard.addListener('keyboardDidShow',e=>setAltura(e.endCoordinates.height)),b=Keyboard.addListener('keyboardWillHide',()=>setAltura(0));return()=>{a.remove();b.remove()}},[]);
 // Teclado físico: a barra que sobra é baixa e não cobre a tela.
 if(altura<120)return null;
 return <Pressable testID="teclado-concluir" accessibilityRole="button" accessibilityLabel="Concluir digitação" onPress={()=>Keyboard.dismiss()} style={[estiloVidro,{position:'absolute',right:10,bottom:altura+8,minHeight:44,paddingHorizontal:18,borderRadius:22,justifyContent:'center'}]}><Text style={{fontSize:15,fontWeight:'700',color:cor.teal}}>Concluir</Text></Pressable>}
