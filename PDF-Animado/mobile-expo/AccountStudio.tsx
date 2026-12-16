import React,{useState} from 'react';
import {SafeAreaView,ScrollView,View,Text,Pressable,StyleSheet,Linking,Platform} from 'react-native';
import {File,Paths} from 'expo-file-system';
import {legalData} from './creatorLegalData';
import {acceptCreatorTerms,validConsent} from './creatorLegal';
import {openSubscriptionManagement,subscriptionManagementURL} from './storeManagement';
const consentFile=()=>new File(Paths.document,'pdfanimado-legal-consent.json');
export function currentCreatorConsent(){try{const f=consentFile();return f.exists&&validConsent(JSON.parse(f.textSync()))}catch{return false}}
export default function AccountStudio({onBack,onAccepted}:{onBack:()=>void;onAccepted:()=>void}){
 const [accepted,setAccepted]=useState(currentCreatorConsent),[checked,setChecked]=useState(false),[selected,setSelected]=useState<string|null>(null),[message,setMessage]=useState('');
 const doc=legalData.docs.find(d=>d.id===selected);
 const money=(c:number)=>'R$ '+(c/100).toFixed(2).replace('.',',');
 function save(){try{const value=acceptCreatorTerms(checked);const f=consentFile();if(!f.exists)f.create();f.writeSync(JSON.stringify(value));if(!currentCreatorConsent())throw Error('Aceite não confirmado no aparelho.');setAccepted(true);onAccepted()}catch(e){setMessage(e instanceof Error?e.message:String(e))}}
 async function manageSubscription() {
  try { await openSubscriptionManagement(Platform.OS, url => Linking.openURL(url)); }
  catch { setMessage('Não foi possível abrir a gestão de assinaturas da loja.'); }
 }
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} style={[s.button,disabled&&{opacity:.4}]} onPress={fn}><Text style={s.white}>{label}</Text></Pressable>;
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body}>
 {button(doc?'Voltar aos documentos':'Voltar',()=>doc?setSelected(null):onBack())}
 {doc?<><Text style={s.title}>{doc.title}</Text><Text selectable style={s.white}>{doc.body}</Text></>:<>
 <Text style={s.title}>Conta</Text><View style={s.panel}><Text style={s.title}>Plano Criador</Text><Text style={s.white}>{money(legalData.plan.monthlyCents)}/mês ou {money(legalData.plan.annualCents)}/ano</Text><Text style={s.white}>Leitor gratuito. Sem anúncios. Contratação exclusivamente pelas lojas oficiais.</Text><Text style={s.muted}>Valores de referência aprovados. Esta versão de integração ainda não consulta compras reais; o aceite não ativa uma assinatura.</Text></View>
 {subscriptionManagementURL(Platform.OS)&&button('Gerenciar assinatura na loja',()=>void manageSubscription())}
 <Text style={s.title}>Documentos jurídicos integrais</Text><Text style={s.muted}>Versão {legalData.version}</Text>
 {legalData.docs.map(d=><Pressable key={d.id} accessibilityRole="button" onPress={()=>setSelected(d.id)} style={s.button}><Text style={s.white}>{d.title}</Text><Text style={s.muted}>{d.summary}</Text></Pressable>)}
 {accepted?<Text style={s.white}>Aceite local da versão vigente registrado.</Text>:<><Pressable accessibilityRole="checkbox" accessibilityState={{checked}} onPress={()=>setChecked(v=>!v)} style={s.panel}><Text style={s.white}>{checked?'☑':'☐'} {legalData.consent}</Text></Pressable>{button('Concordar e continuar',save,!checked)}</>}
 <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text></>}
 </ScrollView></SafeAreaView>
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#07192c'},body:{padding:20,gap:12},title:{fontSize:24,color:'#33d6ba',fontWeight:'700'},white:{color:'#fff',fontSize:16,lineHeight:24},muted:{color:'#c0cddd',fontSize:14},button:{backgroundColor:'#16645e',padding:14,borderRadius:16},panel:{backgroundColor:'#102b40',padding:16,borderRadius:18,gap:8}});
