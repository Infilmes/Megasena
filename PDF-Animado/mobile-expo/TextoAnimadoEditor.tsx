// Ferramenta "Texto Animado" do Criar meu PDF Animado: escreve uma frase, escolhe como ela entra
// (efeito), quando entra e quanto demora, o lugar, o tamanho e a cor. A prévia toca por cima da página real.
// O resultado vai no PDF exportado (pageTextAnimations) e o leitor toca ao abrir a página.
import React,{useEffect,useMemo,useState} from 'react';
import {Modal,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,StyleSheet,useWindowDimensions} from 'react-native';
import * as Crypto from 'expo-crypto';
import {PdfPage,usePdfDocument} from 'react-native-pdf-jsi';
import {localPDFPath} from './nativeReaderIdentity';
import TextoAnimadoSobre from './TextoAnimadoSobre';
import {coresTexto,efeitosTexto,gravarTextoAnimado,novoTextoAnimado,posicoesTexto,removerTextoAnimado,rotuloEfeitoTexto,rotuloPosicaoTexto,rotuloTamanhoTexto,tamanhosTexto,textosDaPagina,LIMITES,type TextoAnimado} from './textoAnimado';
const ink='#0b2233',teal='#0f9ea6';
const nomeCor:Record<string,string>={'#ffffff':'Branco','#0b2233':'Azul-escuro','#0f9ea6':'Turquesa','#f2c14e':'Amarelo','#d93a3a':'Vermelho'};
export default function TextoAnimadoEditor({visible,uri,page,count,itens,onChange,onClose}:{visible:boolean;uri:string;page:number;count:number;itens:TextoAnimado[];onChange:(next:TextoAnimado[])=>void;onClose:()=>void}){
 const {width}=useWindowDimensions(),source=useMemo(()=>({filePath:localPDFPath(uri)}),[uri]),{document}=usePdfDocument(source);
 const [rascunho,setRascunho]=useState<TextoAnimado|null>(null),[visita,setVisita]=useState(0),[aviso,setAviso]=useState('');
 const daPagina=textosDaPagina(itens,count,page);
 useEffect(()=>{if(visible){setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setAviso('')}},[visible,page]);
 if(!rascunho)return null;
 const editando=itens.some(x=>x.id===rascunho.id);
 const mudar=(p:Partial<TextoAnimado>)=>{setRascunho(r=>r?{...r,...p}:r);setVisita(v=>v+1)};
 // Prévia: os textos já gravados desta página + o que está sendo escrito (se tiver texto).
 const previa=[...daPagina.filter(x=>x.id!==rascunho.id),...(rascunho.text.trim()?[{...rascunho,text:rascunho.text.trim()}]:[])];
 function salvar(){try{const next=gravarTextoAnimado(itens,count,rascunho!);onChange(next);setAviso(editando?'Texto animado alterado na página '+(page+1)+'.':'Texto animado colocado na página '+(page+1)+'. Ele entra no PDF exportado.');setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}catch(e){setAviso(e instanceof Error?e.message:String(e))}}
 const larg=Math.min(width-40,420),alt=larg*1.42;
 const chip=(rotulo:string,on:boolean,fn:()=>void,label=rotulo)=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:on}} onPress={fn} style={[s.chip,on&&s.chipOn]}><Text style={[s.chipTexto,on&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 const passo=(rotulo:string,valor:number,campo:'delayMs'|'durationMs',min:number,max:number)=><View style={s.linha}><Text style={[s.texto,{flex:1}]}>{rotulo}: <Text style={{fontWeight:'800'}}>{(valor/1000).toFixed(1)} s</Text></Text>
  <Pressable accessibilityRole="button" accessibilityLabel={rotulo+': menos'} disabled={valor<=min} onPress={()=>mudar({[campo]:Math.max(min,valor-100)})} style={[s.mm,valor<=min&&{opacity:.4}]}><Text style={s.mmTexto}>−</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={rotulo+': mais'} disabled={valor>=max} onPress={()=>mudar({[campo]:Math.min(max,valor+100)})} style={[s.mm,valor>=max&&{opacity:.4}]}><Text style={s.mmTexto}>+</Text></Pressable></View>;
 return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.corpo} keyboardShouldPersistTaps="handled">
  <View style={s.linha}><Pressable testID="texto-animado-fechar" accessibilityRole="button" accessibilityLabel="Fechar texto animado" onPress={onClose} style={s.voltar}><Text style={s.voltarTexto}>‹</Text></Pressable><Text accessibilityRole="header" style={s.titulo}>Texto Animado · página {page+1}</Text></View>
  <Text style={s.texto}>Escreva a frase que vai entrar por cima da página. Ela fica no PDF exportado e toca no leitor quando a página abre.</Text>
  <View style={[s.previa,{width:larg,height:alt}]}>{document&&<PdfPage document={document} page={page} style={{width:larg,height:alt}}/>}<TextoAnimadoSobre itens={previa} visita={'editor:'+visita}/></View>
  <Pressable testID="texto-animado-ver" accessibilityRole="button" accessibilityLabel="Ver texto animado" onPress={()=>setVisita(v=>v+1)} style={s.secundario}><Text style={s.secTexto}>▶ Ver texto animado</Text></Pressable>
  <TextInput testID="texto-animado-campo" accessibilityLabel="Texto que vai entrar animado" placeholder="Ex.: Capítulo 1 — O começo" value={rascunho.text} onChangeText={t=>mudar({text:t})} maxLength={LIMITES.texto} multiline style={s.campo}/>
  <Text style={s.sub}>Como entra</Text><View style={s.chips}>{efeitosTexto.map(e=>chip(rotuloEfeitoTexto[e],rascunho.effect===e,()=>mudar({effect:e}),'Entrada '+rotuloEfeitoTexto[e]))}</View>
  {passo('Começa depois de',rascunho.delayMs,'delayMs',0,LIMITES.atrasoMax)}
  {passo('Duração da entrada',rascunho.durationMs,'durationMs',LIMITES.duracaoMin,LIMITES.duracaoMax)}
  <Text style={s.sub}>Onde fica</Text><View style={s.chips}>{posicoesTexto.map(p=>chip(rotuloPosicaoTexto[p],rascunho.position===p,()=>mudar({position:p}),'Posição '+rotuloPosicaoTexto[p]))}</View>
  <Text style={s.sub}>Tamanho</Text><View style={s.chips}>{tamanhosTexto.map(t=>chip(rotuloTamanhoTexto[t],rascunho.size===t,()=>mudar({size:t}),'Tamanho '+rotuloTamanhoTexto[t]))}</View>
  <Text style={s.sub}>Cor</Text><View style={s.chips}>{coresTexto.map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={'Cor '+nomeCor[c]} accessibilityState={{selected:rascunho.color===c}} onPress={()=>mudar({color:c})} style={[s.cor,{backgroundColor:c},rascunho.color===c&&s.corOn]}/>)}</View>
  <Pressable testID="texto-animado-salvar" accessibilityRole="button" accessibilityLabel={editando?'Salvar alteração do texto animado':'Colocar texto animado na página'} disabled={!rascunho.text.trim()} onPress={salvar} style={[s.principal,!rascunho.text.trim()&&{opacity:.45}]}><Text style={s.principalTexto}>{editando?'Salvar alteração':'Colocar na página '+(page+1)}</Text></Pressable>
  {editando&&<Pressable accessibilityRole="button" accessibilityLabel="Cancelar edição do texto animado" onPress={()=>{setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}} style={s.secundario}><Text style={s.secTexto}>Cancelar edição</Text></Pressable>}
  {!!aviso&&<Text accessibilityLiveRegion="polite" style={s.aviso}>{aviso}</Text>}
  <Text style={s.sub}>Textos desta página ({daPagina.length})</Text>
  {daPagina.length===0&&<Text style={s.texto}>Nenhum texto animado nesta página ainda.</Text>}
  {daPagina.map(x=><View key={x.id} style={s.item}><Text style={[s.texto,{fontWeight:'700'}]}>{x.text}</Text><Text style={s.texto}>{rotuloEfeitoTexto[x.effect]} · começa em {(x.delayMs/1000).toFixed(1)} s · dura {(x.durationMs/1000).toFixed(1)} s · {rotuloPosicaoTexto[x.position].toLowerCase()}</Text>
   <View style={s.linha}><Pressable accessibilityRole="button" accessibilityLabel={'Editar texto animado: '+x.text} onPress={()=>{setRascunho(x);setVisita(v=>v+1)}} style={s.secundario}><Text style={s.secTexto}>Editar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={'Remover texto animado: '+x.text} onPress={()=>{onChange(removerTextoAnimado(itens,x.id));if(rascunho.id===x.id)setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}} style={s.secundario}><Text style={s.secTexto}>Remover</Text></Pressable></View></View>)}
  <Pressable accessibilityRole="button" accessibilityLabel="Concluir texto animado" onPress={onClose} style={s.principal}><Text style={s.principalTexto}>Concluir</Text></Pressable>
 </ScrollView></SafeAreaView></Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#ffffff'},corpo:{padding:18,gap:12,alignItems:'stretch'},linha:{flexDirection:'row',alignItems:'center',gap:10},
 voltar:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#eef7fa'},voltarTexto:{fontSize:28,color:ink,marginTop:-3},
 titulo:{flex:1,fontSize:22,fontWeight:'800',color:ink},texto:{fontSize:15,color:'#1d3445',lineHeight:21},sub:{fontSize:17,fontWeight:'800',color:ink,marginTop:4},
 previa:{alignSelf:'center',backgroundColor:'#0b2233',borderRadius:16,overflow:'hidden'},
 campo:{borderWidth:1.5,borderColor:'#cfe3ea',borderRadius:14,padding:12,fontSize:17,color:ink,minHeight:56,backgroundColor:'#fbfeff'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},chip:{paddingVertical:10,paddingHorizontal:14,borderRadius:18,backgroundColor:'#eaf5f8',borderWidth:1,borderColor:'#d4e9ef'},chipOn:{backgroundColor:teal,borderColor:teal},chipTexto:{fontSize:15,color:ink,fontWeight:'600'},
 mm:{width:44,height:40,borderRadius:12,backgroundColor:'#eaf5f8',alignItems:'center',justifyContent:'center'},mmTexto:{fontSize:22,color:ink,fontWeight:'700'},
 cor:{width:40,height:40,borderRadius:20,borderWidth:2,borderColor:'#cfe3ea'},corOn:{borderColor:teal,borderWidth:4},
 principal:{backgroundColor:teal,borderRadius:22,paddingVertical:14,alignItems:'center',shadowColor:'#00c2c8',shadowOpacity:.4,shadowRadius:8,elevation:4},principalTexto:{color:'#fff',fontSize:17,fontWeight:'800'},
 secundario:{alignSelf:'flex-start',backgroundColor:'#eaf5f8',borderRadius:16,paddingVertical:10,paddingHorizontal:16},secTexto:{fontSize:15,color:ink,fontWeight:'700'},
 aviso:{fontSize:15,color:'#0b6b70',fontWeight:'600'},item:{gap:6,padding:12,borderRadius:16,backgroundColor:'#f3fafc',borderWidth:1,borderColor:'#e0eff4'}});
