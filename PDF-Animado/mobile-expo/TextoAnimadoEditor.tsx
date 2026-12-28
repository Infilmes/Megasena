// Ferramenta "Texto Animado" do Criar meu PDF Animado: escreve uma frase, escolhe como ela entra
// (efeito), quando entra e quanto demora, o lugar, o tamanho e a cor. A prévia toca por cima da página real.
// O resultado vai no PDF exportado (pageTextAnimations) e o leitor toca ao abrir a página.
import React,{useEffect,useMemo,useState} from 'react';
import {Modal,Pressable,View,useWindowDimensions,type ViewStyle} from 'react-native';
import * as Crypto from 'expo-crypto';
import {PdfPage,usePdfDocument} from 'react-native-pdf-jsi';
import {localPDFPath} from './nativeReaderIdentity';
import TextoAnimadoSobre from './TextoAnimadoSobre';
import {coresTexto,efeitosTexto,gravarTextoAnimado,novoTextoAnimado,posicoesTexto,removerTextoAnimado,rotuloEfeitoTexto,rotuloPosicaoTexto,rotuloTamanhoTexto,tamanhosTexto,textosDaPagina,LIMITES,type TextoAnimado} from './textoAnimado';
import {Botao,Grade,Redondo,Secao,T,Tela,cor,por,usePmi} from './pmi/kit';
import {Campo,Fila,Opcao,Texto} from './pmi/telaPdf3d';
const nomeCor:Record<string,string>={'#ffffff':'Branco','#0b2233':'Azul-escuro','#0f9ea6':'Turquesa','#f2c14e':'Amarelo','#d93a3a':'Vermelho'};
export default function TextoAnimadoEditor({visible,uri,page,count,itens,onChange,onClose}:{visible:boolean;uri:string;page:number;count:number;itens:TextoAnimado[];onChange:(next:TextoAnimado[])=>void;onClose:()=>void}){
 const m=usePmi(),{width,height}=useWindowDimensions(),source=useMemo(()=>({filePath:localPDFPath(uri)}),[uri]),{document}=usePdfDocument(source);
 const [rascunho,setRascunho]=useState<TextoAnimado|null>(null),[visita,setVisita]=useState(0),[aviso,setAviso]=useState('');
 const daPagina=textosDaPagina(itens,count,page);
 useEffect(()=>{if(visible){setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setAviso('')}},[visible,page]);
 if(!rascunho)return null;
 const editando=itens.some(x=>x.id===rascunho.id);
 const mudar=(p:Partial<TextoAnimado>)=>{setRascunho(r=>r?{...r,...p}:r);setVisita(v=>v+1)};
 // Prévia: os textos já gravados desta página + o que está sendo escrito (se tiver texto).
 const previa=[...daPagina.filter(x=>x.id!==rascunho.id),...(rascunho.text.trim()?[{...rascunho,text:rascunho.text.trim()}]:[])];
 function salvar(){try{const next=gravarTextoAnimado(itens,count,rascunho!);onChange(next);setAviso(editando?'Texto animado alterado na página '+(page+1)+'.':'Texto animado colocado na página '+(page+1)+'. Ele entra no PDF exportado.');setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}catch(e){setAviso(e instanceof Error?e.message:String(e))}}
 const cel=m.formato==='celular',larg=Math.min(cel?width-m.margem*2-m.d(30):width*.4,m.d(por(m,330,420,560)),height*.7/1.42),alt=larg*1.42;
 const passo=(rotulo:string,valor:number,campo:'delayMs'|'durationMs',min:number,max:number)=><View style={{flexDirection:'row',alignItems:'center',gap:m.d(8)}}><T tam={por(m,14,13.5,16)} style={{flex:1}}>{rotulo}: {(valor/1000).toFixed(1).replace('.',',')} s</T>
  <Redondo t={40} icone="menos" rotulo={rotulo+': menos'} desligado={valor<=min} onPress={()=>mudar({[campo]:Math.max(min,valor-100)})}/><Redondo t={40} icone="mais" rotulo={rotulo+': mais'} desligado={valor>=max} onPress={()=>mudar({[campo]:Math.min(max,valor+100)})}/></View>;
 const ver=<Secao icone="olho" titulo="Prévia na página"><View style={{alignSelf:'center',width:larg,height:alt,borderRadius:m.d(12),overflow:'hidden',backgroundColor:cor.escuro}}>{document&&<PdfPage document={document} page={page} style={{width:larg,height:alt}}/>}<TextoAnimadoSobre itens={previa} visita={'editor:'+visita}/></View><Botao testID="texto-animado-ver" rotulo="Ver texto animado" icone="tocar" onPress={()=>setVisita(v=>v+1)}/></Secao>;
 const frase=<Secao icone="texto" titulo="Frase">
  <Campo testID="texto-animado-campo" accessibilityLabel="Texto que vai entrar animado" placeholder="Ex.: Capítulo 1, O começo" value={rascunho.text} onChangeText={t=>mudar({text:t})} maxLength={LIMITES.texto} multiline style={{minHeight:m.d(58)}}/>
  <Texto forte>Como entra</Texto><Fila>{efeitosTexto.map(e=><Opcao key={e} rotulo={rotuloEfeitoTexto[e]} nome={'Entrada '+rotuloEfeitoTexto[e]} ligado={rascunho.effect===e} onPress={()=>mudar({effect:e})}/>)}</Fila>
  {passo('Começa depois de',rascunho.delayMs,'delayMs',0,LIMITES.atrasoMax)}
  {passo('Duração da entrada',rascunho.durationMs,'durationMs',LIMITES.duracaoMin,LIMITES.duracaoMax)}
  <Texto forte>Onde fica</Texto><Fila>{posicoesTexto.map(p=><Opcao key={p} rotulo={rotuloPosicaoTexto[p]} nome={'Posição '+rotuloPosicaoTexto[p]} ligado={rascunho.position===p} onPress={()=>mudar({position:p})}/>)}</Fila>
  <Texto forte>Tamanho</Texto><Fila>{tamanhosTexto.map(t=><Opcao key={t} rotulo={rotuloTamanhoTexto[t]} nome={'Tamanho '+rotuloTamanhoTexto[t]} ligado={rascunho.size===t} onPress={()=>mudar({size:t})}/>)}</Fila>
  <Texto forte>Cor</Texto><Fila>{coresTexto.map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={'Cor '+nomeCor[c]} accessibilityState={{selected:rascunho.color===c}} onPress={()=>mudar({color:c})} style={{width:42,height:42,borderRadius:21,backgroundColor:c,borderWidth:rascunho.color===c?4:2,borderColor:rascunho.color===c?'#12c3c8':'#cfe3ea'} as ViewStyle}/>)}</Fila>
  <Botao testID="texto-animado-salvar" grande teal icone="certo" rotulo={editando?'Salvar alteração':'Colocar na página '+(page+1)} nome={editando?'Salvar alteração do texto animado':'Colocar texto animado na página'} desligado={!rascunho.text.trim()} onPress={salvar}/>
  {editando&&<Botao rotulo="Cancelar edição" nome="Cancelar edição do texto animado" icone="fechar" onPress={()=>{setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}}/>}
  {!!aviso&&<Texto aoVivo>{aviso}</Texto>}</Secao>;
 const lista=<Secao icone="documento" titulo={'Textos desta página ('+daPagina.length+')'}>{daPagina.length===0&&<Texto>Nenhum texto animado nesta página ainda.</Texto>}
  {daPagina.map(x=><View key={x.id} style={{gap:m.d(6)}}><Texto forte>{x.text}</Texto><Texto>{rotuloEfeitoTexto[x.effect]} · começa em {(x.delayMs/1000).toFixed(1).replace('.',',')} s · dura {(x.durationMs/1000).toFixed(1).replace('.',',')} s · {rotuloPosicaoTexto[x.position].toLowerCase()}</Texto><Grade cols={2}><Botao rotulo="Editar" nome={'Editar texto animado: '+x.text} icone="lapis" onPress={()=>{setRascunho(x);setVisita(v=>v+1)}}/><Botao rotulo="Remover" nome={'Remover texto animado: '+x.text} icone="lixeira" onPress={()=>{onChange(removerTextoAnimado(itens,x.id));if(rascunho.id===x.id)setRascunho(novoTextoAnimado(Crypto.randomUUID(),page,''));setVisita(v=>v+1)}}/></Grade></View>)}
  <Botao rotulo="Concluir" nome="Concluir texto animado" grande onPress={onClose}/></Secao>;
 return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><Tela>
  <View style={{flexDirection:'row',alignItems:'center',gap:m.d(12)}}><Redondo testID="texto-animado-fechar" icone="voltar" rotulo="Fechar texto animado" onPress={onClose}/><View style={{flex:1}}><T accessibilityRole="header" tam={por(m,21,24,32)} peso="800">Texto Animado · página {page+1}</T><Texto>A frase entra por cima da página, fica no PDF exportado e toca no leitor.</Texto></View></View>
  {cel?<>{ver}{frase}{lista}</>:<View style={{flexDirection:'row',gap:m.vao,alignItems:'flex-start'}}><View style={{flex:46}}>{ver}</View><View style={{flex:54,gap:m.vao}}>{frase}{lista}</View></View>}
 </Tela></Modal>;
}
