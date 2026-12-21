import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {readingIdentity} from './readingNotes';
import {loadCheckpoint,saveCheckpoint,type ReadingCheckpoint,type CheckpointStore} from './readingCheckpoint';
const digest=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
function store(id:string):CheckpointStore{const dir=new Directory(Paths.document,'pdfanimado-reading-checkpoint-v1');dir.create({idempotent:true,intermediates:true});const file=(slot:0|1)=>new File(dir,id+'-'+slot+'.json');return {read:slot=>{const f=file(slot);return f.exists?f.textSync():null},write:(slot,text)=>{const f=file(slot);if(!f.exists)f.create();f.writeSync(text)}}}
export default function ReaderCheckpoint({path,count,page,onGo}:{path:string;count:number;page:number;onGo:(page:number)=>void}){
 const [record,setRecord]=useState<ReadingCheckpoint|null>(null),[ready,setReady]=useState(false),[message,setMessage]=useState('');
 const generation=useRef(0),idRef=useRef<string|null>(null),recordRef=useRef<ReadingCheckpoint|null>(null),observed=useRef(page),pending=useRef<number|null>(null);
 function persist(nextPage:number){const id=idRef.current;if(!id){pending.current=nextPage;return}try{const next=saveCheckpoint(store(id),recordRef.current,id,count,nextPage);recordRef.current=next;setRecord(next);setMessage('')}catch(e){setMessage(String(e))}}
 useEffect(()=>{const token=++generation.current;idRef.current=null;recordRef.current=null;pending.current=null;observed.current=page;setRecord(null);setReady(false);setMessage('');void(async()=>{try{const f=new File('file://'+path.split('/').map(encodeURIComponent).join('/')),size=f.size;const id=await readingIdentity(size,async(start,n)=>{if(token!==generation.current||f.size!==size)throw Error('Arquivo alterado.');const h=f.open();try{h.offset=start;return await h.readBytes(n)}finally{await h.close()}},digest);if(token!==generation.current)return;const loaded=loadCheckpoint(store(id),id,count);idRef.current=id;recordRef.current=loaded;setRecord(loaded);setReady(true);const next=pending.current;pending.current=null;if(next!==null)persist(next)}catch(e){if(token===generation.current)setMessage(String(e))}})();return()=>{++generation.current;idRef.current=null}},[path,count]);
 useEffect(()=>{if(observed.current===page)return;observed.current=page;persist(page)},[page]);
 return <View style={s.row}>{record&&record.pageIndex!==page?<Pressable accessibilityRole="button" accessibilityLabel={'Continuar leitura na página '+(record.pageIndex+1)} style={s.button} onPress={()=>onGo(record.pageIndex)}><Text style={s.text}>Continuar na página {record.pageIndex+1}</Text></Pressable>:ready&&<Pressable accessibilityRole="button" style={s.button} onPress={()=>persist(page)}><Text style={s.text}>{record?'Posição local salva':'Salvar posição de leitura'}</Text></Pressable>}{message!==''&&<Text accessibilityLiveRegion="polite" style={s.text}>{message}</Text>}</View>
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},button:{backgroundColor:'#16645e',padding:8,borderRadius:12},text:{color:'#fff',fontSize:14}});
