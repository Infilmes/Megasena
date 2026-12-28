import React,{useRef,useState} from 'react';
import {View,Text,Image,PanResponder,StyleSheet,type GestureResponderEvent,type PanResponderGestureState} from 'react-native';
import {timelineRows} from './approvedEditorModel';import {layerKind,type Timeline} from './timelineModel';import {palette} from './ApprovedGlass';
import {alvoDoToque,type Alvo} from './timelineArrasto';

type Props={timeline:Timeline;time:number;selected:string;onSelect:(id:string)=>void;onSeek:(time:number)=>void;
 /** Arrastar ◆ muda o tempo do quadro-chave; arrastar a barra move a camada; arrastar a ponta da barra muda início/fim. */
 onMoveKey?:(id:string,from:number,to:number)=>void;onMoveLayer?:(id:string,delta:number)=>void;onEdge?:(id:string,edge:'inicio'|'fim',time:number)=>void;
 /** Tamanho relativo (1 = celular); a tela do Animar passa a escala da arte aprovada. */
 escala?:number};

/** Uma faixa: toque = selecionar e levar o cursor; arrastar no vazio = correr o cursor; arrastar ◆/barra/ponta = editar. */
function Faixa({row,timeline,time,selected,locked,p,cor,alto}:{row:ReturnType<typeof timelineRows>[number];timeline:Timeline;time:number;selected:boolean;locked:boolean;p:Props;cor:string;alto:number}){
 const cur=useRef({row,timeline,locked,p});cur.current={row,timeline,locked,p};
 const ref=useRef<React.ComponentRef<typeof View>>(null),box=useRef({x:0,w:0}),alvo=useRef<Alvo|null>(null),[fantasma,setFantasma]=useState<{alvo:Alvo;dx:number}|null>(null);
 const ms=(dx:number)=>box.current.w>0?Math.round(dx/box.current.w*cur.current.timeline.duration):0;
 const tempoEm=(pageX:number)=>Math.round(Math.max(0,Math.min(1,(pageX-box.current.x)/Math.max(1,box.current.w)))*cur.current.timeline.duration);
 const fim=(g:PanResponderGestureState)=>{const {row,timeline,locked,p}=cur.current;const a=alvo.current;alvo.current=null;setFantasma(null);if(!a)return;
  if(Math.abs(g.dx)<5){p.onSelect(row.id);p.onSeek(a.tipo==='chave'?a.tempo:tempoEm(g.x0));return}
  if(a.tipo==='cursor')return;if(locked){p.onSelect(row.id);return}const d=ms(g.dx);
  if(a.tipo==='chave')p.onMoveKey?.(row.id,a.tempo,Math.max(0,Math.min(timeline.duration,a.tempo+d)));
  else if(a.tipo==='barra')p.onMoveLayer?.(row.id,d);
  else p.onEdge?.(row.id,a.tipo==='inicio'?'inicio':'fim',Math.max(0,Math.min(timeline.duration,a.tempo+d)))};
 const pan=useRef(PanResponder.create({
  onStartShouldSetPanResponder:()=>true,
  // Não bloqueia o ScrollView nativo: no Android ele assume o gesto vertical (rolar a tela) e o arrasto horizontal fica aqui.
  onShouldBlockNativeResponder:()=>false,
  // Gesto mais vertical que horizontal é rolagem da tela: entrega para a página (run 52304268386: com o dedo sobre a
  // faixa, a tela do Animar não rolava e Pré-visualizar ficava inalcançável).
  onPanResponderTerminationRequest:(_e,g)=>!alvo.current||alvo.current.tipo==='cursor'||Math.abs(g.dy)>Math.abs(g.dx),
  onPanResponderGrant:(_e:GestureResponderEvent,g)=>{const x=g.x0-box.current.x;alvo.current=alvoDoToque(cur.current.row,x,box.current.w,cur.current.timeline.duration,cur.current.row.kind==='media');ref.current?.measureInWindow((wx:number,_y:number,w:number)=>{if(w>0)box.current={x:wx,w}})},
  onPanResponderMove:(_e,g)=>{const a=alvo.current;if(!a)return;if(a.tipo==='cursor'){if(Math.abs(g.dx)>=5)cur.current.p.onSeek(tempoEm(g.moveX))}else if(!cur.current.locked)setFantasma({alvo:a,dx:g.dx})},
  onPanResponderRelease:(_e,g)=>fim(g),onPanResponderTerminate:()=>{alvo.current=null;setFantasma(null)},
 })).current;
 const pct=(v:number)=>(100*v)+'%',dxF=fantasma?fantasma.dx/Math.max(1,box.current.w):0;
 let ini=row.start,fimR=row.end;if(fantasma?.alvo.tipo==='barra'){ini+=dxF;fimR+=dxF}else if(fantasma?.alvo.tipo==='inicio')ini=Math.min(fimR-.001,ini+dxF);else if(fantasma?.alvo.tipo==='fim')fimR=Math.max(ini+.001,fimR+dxF);
 return <View ref={ref} collapsable={false} style={[s.track,{height:alto,borderRadius:alto*.3}]} onLayout={()=>ref.current?.measureInWindow((wx:number,_y:number,w:number)=>{box.current={x:wx,w}})} {...pan.panHandlers}
  accessible accessibilityRole="adjustable" accessibilityLabel={'Posição temporal '+row.name} accessibilityActions={[{name:'increment'},{name:'decrement'},{name:'activate'}]}
  onAccessibilityAction={e=>{if(e.nativeEvent.actionName==='activate'){p.onSelect(row.id);return}p.onSeek(Math.max(0,Math.min(timeline.duration,time+(e.nativeEvent.actionName==='increment'?100:-100))))}}>
  <View pointerEvents="none" style={[s.bar,{left:pct(ini),width:pct(Math.max(.002,fimR-ini)),backgroundColor:cor,borderRadius:alto*.3},selected&&s.barSel,locked&&{opacity:.55}]}/>
  {selected&&row.kind==='layer'&&!locked&&<><View pointerEvents="none" style={[s.ponta,{left:pct(ini)}]}/><View pointerEvents="none" style={[s.ponta,{left:pct(fimR),marginLeft:-6}]}/></>}
  {row.keys.slice(0,200).map(k=>{const move=fantasma?.alvo.tipo==='chave'&&fantasma.alvo.tempo===k?dxF:fantasma?.alvo.tipo==='barra'?dxF:0;const d=Math.max(9,alto*.36);return <View key={k} pointerEvents="none" style={[s.key,{left:pct(Math.max(0,Math.min(1,k/timeline.duration+move))),width:alto,height:alto,marginLeft:-alto/2}]}><View style={[s.diamond,{width:d,height:d}]}/></View>})}
 </View>;
}

const CORES=['#3d8fe6','#9b7cf2','#2fc7b6','#f0a33c','#e0688a'],COR_MIDIA='#5aa9a3';
const ICONE={livro:require('./assets/approved/animar-pecas/faixa-livro.png'),texto:require('./assets/approved/animar-pecas/faixa-texto.png'),efeito:require('./assets/approved/animar-pecas/faixa-efeitos.png'),imagem:require('./assets/approved/animar-pecas/imagem-ic.png'),trilha:require('./assets/approved/animar-pecas/trilha.png')};
/** Passo da régua: o menor de 1/2/5/10/… segundos que deixa até 6 rótulos. */
export function passoDaRegua(ms:number){const s=ms/1000;for(const p of [.5,1,2,5,10,15,30,60,120,300,600])if(s/p<=6)return p;return Math.ceil(s/6)}
export default function TimelineStrip(p:Props){const {timeline,time,selected}=p;const rows=timelineRows(timeline);const e=p.escala??1;
 const rotulo=Math.round(88*Math.max(1,e)),alto=Math.round(30*Math.max(1,e)),fs=Math.max(12,Math.round(13*e)),dur=timeline.duration,passo=passoDaRegua(dur),marcas:number[]=[];for(let x=0;x<=dur/1000+1e-6;x+=passo/2)marcas.push(Math.round(x*1000));
 const icone=(row:typeof rows[number])=>{if(row.kind==='media')return ICONE.trilha;const l=timeline.layers.find(x=>x.id===row.id);const k=l?layerKind(l):'text';return k==='book3d'?ICONE.livro:k==='effect'||k==='telao3d'?ICONE.efeito:k==='text'?ICONE.texto:ICONE.imagem};
 return <View style={s.root}>
  <View style={[s.regua,{marginLeft:rotulo+6,height:fs+14}]} pointerEvents="none">{marcas.map((m,i)=>{const maior=i%2===0;return <View key={m} style={[s.marca,{left:(100*m/dur)+'%'}]}>{maior&&<Text style={[s.label,{fontSize:fs-1,marginLeft:m/dur>.92?-(fs*2.4):-2}]}>{Number((m/1000).toFixed(1))}s</Text>}<View style={{width:1.5,height:maior?7:4,backgroundColor:'#4a6070',marginTop:maior?0:fs+2}}/></View>})}</View>
  {rows.length>0&&<View style={{gap:6}}>{rows.map((row,i)=>{const locked=row.kind==='layer'&&!!timeline.layers.find(l=>l.id===row.id)?.locked;const cor=row.kind==='media'?COR_MIDIA:CORES[i%CORES.length];return <View key={row.kind+row.id} style={s.row}><View style={[s.nome,{width:rotulo,height:alto},row.id===selected&&s.nomeSel]}><Image source={icone(row)} resizeMode="contain" style={{width:fs+6,height:fs+6}}/><Text numberOfLines={1} onPress={()=>{p.onSelect(row.id);p.onSeek(Math.round(row.start*timeline.duration))}} accessibilityRole="button" style={[s.label,{fontSize:fs,flex:1,fontWeight:'600'}]}>{locked?'🔒 ':''}{row.name}</Text></View>
   <Faixa row={row} timeline={timeline} time={time} selected={row.id===selected} locked={locked} p={p} cor={cor} alto={alto}/></View>})}
  <View pointerEvents="none" style={[s.cabecote,{left:rotulo+6,top:-11}]}><View style={[s.agulha,{left:(100*Math.max(0,Math.min(1,time/dur)))+'%'}]}><View style={s.triangulo}/><View style={s.haste}/></View></View></View>}
  {rows.length===0&&<Text style={[s.label,{fontSize:fs}]}>Adicione camadas ou mídia para iniciar a linha do tempo.</Text>}
  {rows.length>0&&<Text style={[s.dica,{fontSize:Math.max(11,fs-2)}]}>Toque para levar o cursor. Arraste ◆ para mudar o tempo da chave, a barra para mover a camada e as pontas da barra selecionada para mudar início e fim.</Text>}
 </View>}
const s=StyleSheet.create({root:{gap:6},regua:{position:'relative'},marca:{position:'absolute',top:0,alignItems:'flex-start'},label:{fontSize:12,color:palette.ink},dica:{fontSize:12,color:palette.ink,opacity:.7},row:{flexDirection:'row',alignItems:'center',gap:6},
 nome:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:7,borderRadius:9,backgroundColor:'rgba(255,255,255,0.75)',borderWidth:1,borderColor:'#ffffff'},nomeSel:{borderColor:'#19b3b0',backgroundColor:'#e3f7f6'},
 track:{flex:1,backgroundColor:'#e4edf2',overflow:'hidden'},bar:{position:'absolute',top:4,bottom:4},barSel:{borderWidth:2,borderColor:'#ffffff',shadowColor:'#0a5d66',shadowOpacity:.35,shadowRadius:4},
 ponta:{position:'absolute',top:2,bottom:2,width:6,borderRadius:3,backgroundColor:'#00525a'},key:{position:'absolute',top:0,alignItems:'center',justifyContent:'center'},
 diamond:{backgroundColor:'#ffffff',transform:[{rotate:'45deg'}],borderRadius:2,shadowColor:'#15434c',shadowOpacity:.45,shadowRadius:2,shadowOffset:{width:0,height:1},elevation:2},
 cabecote:{position:'absolute',right:0,bottom:0},agulha:{position:'absolute',top:0,bottom:0,width:16,marginLeft:-8,alignItems:'center'},triangulo:{width:0,height:0,borderLeftWidth:8,borderRightWidth:8,borderTopWidth:11,borderLeftColor:'transparent',borderRightColor:'transparent',borderTopColor:'#14a9a8'},haste:{flex:1,width:2,backgroundColor:'#14a9a8'}});
