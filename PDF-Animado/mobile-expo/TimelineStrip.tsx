import React,{useRef,useState} from 'react';
import {View,Text,PanResponder,StyleSheet,type GestureResponderEvent,type PanResponderGestureState} from 'react-native';
import {timelineRows} from './approvedEditorModel';import type {Timeline} from './timelineModel';import {palette} from './ApprovedGlass';
import {alvoDoToque,type Alvo} from './timelineArrasto';

type Props={timeline:Timeline;time:number;selected:string;onSelect:(id:string)=>void;onSeek:(time:number)=>void;
 /** Arrastar ◆ muda o tempo do quadro-chave; arrastar a barra move a camada; arrastar a ponta da barra muda início/fim. */
 onMoveKey?:(id:string,from:number,to:number)=>void;onMoveLayer?:(id:string,delta:number)=>void;onEdge?:(id:string,edge:'inicio'|'fim',time:number)=>void};

/** Uma faixa: toque = selecionar e levar o cursor; arrastar no vazio = correr o cursor; arrastar ◆/barra/ponta = editar. */
function Faixa({row,timeline,time,selected,locked,p}:{row:ReturnType<typeof timelineRows>[number];timeline:Timeline;time:number;selected:boolean;locked:boolean;p:Props}){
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
  onPanResponderTerminationRequest:()=>!alvo.current||alvo.current.tipo==='cursor',
  onPanResponderGrant:(_e:GestureResponderEvent,g)=>{const x=g.x0-box.current.x;alvo.current=alvoDoToque(cur.current.row,x,box.current.w,cur.current.timeline.duration,cur.current.row.kind==='media');ref.current?.measureInWindow((wx:number,_y:number,w:number)=>{if(w>0)box.current={x:wx,w}})},
  onPanResponderMove:(_e,g)=>{const a=alvo.current;if(!a)return;if(a.tipo==='cursor'){if(Math.abs(g.dx)>=5)cur.current.p.onSeek(tempoEm(g.moveX))}else if(!cur.current.locked)setFantasma({alvo:a,dx:g.dx})},
  onPanResponderRelease:(_e,g)=>fim(g),onPanResponderTerminate:()=>{alvo.current=null;setFantasma(null)},
 })).current;
 const pct=(v:number)=>(100*v)+'%',dxF=fantasma?fantasma.dx/Math.max(1,box.current.w):0;
 let ini=row.start,fimR=row.end;if(fantasma?.alvo.tipo==='barra'){ini+=dxF;fimR+=dxF}else if(fantasma?.alvo.tipo==='inicio')ini=Math.min(fimR-.001,ini+dxF);else if(fantasma?.alvo.tipo==='fim')fimR=Math.max(ini+.001,fimR+dxF);
 return <View ref={ref} collapsable={false} style={s.track} onLayout={()=>ref.current?.measureInWindow((wx:number,_y:number,w:number)=>{box.current={x:wx,w}})} {...pan.panHandlers}
  accessible accessibilityRole="adjustable" accessibilityLabel={'Posição temporal '+row.name} accessibilityActions={[{name:'increment'},{name:'decrement'},{name:'activate'}]}
  onAccessibilityAction={e=>{if(e.nativeEvent.actionName==='activate'){p.onSelect(row.id);return}p.onSeek(Math.max(0,Math.min(timeline.duration,time+(e.nativeEvent.actionName==='increment'?100:-100))))}}>
  <View pointerEvents="none" style={[s.bar,{left:pct(ini),width:pct(Math.max(.002,fimR-ini)),backgroundColor:row.kind==='media'?(selected?'#2f8a83':'#66aaa4'):selected?'#008d9f':'#6fadd1'},locked&&{opacity:.55}]}/>
  {selected&&row.kind==='layer'&&!locked&&<><View pointerEvents="none" style={[s.ponta,{left:pct(ini)}]}/><View pointerEvents="none" style={[s.ponta,{left:pct(fimR),marginLeft:-6}]}/></>}
  <View pointerEvents="none" style={[s.cursor,{left:pct(Math.max(0,Math.min(1,time/timeline.duration)))}]}/>
  {row.keys.slice(0,200).map(k=>{const move=fantasma?.alvo.tipo==='chave'&&fantasma.alvo.tempo===k?dxF:fantasma?.alvo.tipo==='barra'?dxF:0;return <View key={k} pointerEvents="none" style={[s.key,{left:pct(Math.max(0,Math.min(1,k/timeline.duration+move)))}]}><Text style={s.diamond}>◆</Text></View>})}
 </View>;
}

export default function TimelineStrip(p:Props){const {timeline,time,selected}=p;const rows=timelineRows(timeline);
 return <View style={s.root}><View style={s.axis}><Text style={s.label}>0 s</Text><Text style={s.label}>{timeline.duration/2000} s</Text><Text style={s.label}>{timeline.duration/1000} s</Text></View>
  {rows.map(row=>{const locked=row.kind==='layer'&&!!timeline.layers.find(l=>l.id===row.id)?.locked;return <View key={row.kind+row.id} style={s.row}><Text numberOfLines={2} onPress={()=>{p.onSelect(row.id);p.onSeek(Math.round(row.start*timeline.duration))}} accessibilityRole="button" style={[s.label,s.name]}>{locked?'🔒 ':''}{row.name}</Text>
   <Faixa row={row} timeline={timeline} time={time} selected={row.id===selected} locked={locked} p={p}/></View>})}
  {rows.length===0&&<Text style={s.label}>Adicione camadas ou mídia para iniciar a linha do tempo.</Text>}
  {rows.length>0&&<Text style={s.dica}>Toque para levar o cursor. Arraste ◆ para mudar o tempo da chave, a barra para mover a camada e as pontas da barra selecionada para mudar início e fim.</Text>}
 </View>}
const s=StyleSheet.create({root:{gap:5},axis:{flexDirection:'row',justifyContent:'space-between',marginLeft:90},label:{fontSize:12,color:palette.ink},dica:{fontSize:12,color:palette.ink,opacity:.75},row:{flexDirection:'row',alignItems:'center',gap:5},name:{width:85,padding:4},track:{flex:1,height:32,backgroundColor:'#d5e7ed',borderRadius:8,overflow:'hidden'},bar:{position:'absolute',top:4,bottom:4,borderRadius:7},ponta:{position:'absolute',top:2,bottom:2,width:6,borderRadius:3,backgroundColor:'#00525a'},cursor:{position:'absolute',width:2,top:0,bottom:0,backgroundColor:'#006a72'},key:{position:'absolute',top:4,width:24,height:24,marginLeft:-12,alignItems:'center',justifyContent:'center'},diamond:{fontSize:15,color:'#fff',textShadowColor:'#15434c',textShadowRadius:2,textShadowOffset:{width:0,height:1}}});
