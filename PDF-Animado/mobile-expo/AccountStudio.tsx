import React,{useEffect,useMemo,useState} from 'react';
import {SafeAreaView,ScrollView,View,Text,TextInput,Pressable,StyleSheet,FlatList,Platform} from 'react-native';
import EscolhaIdioma from './pmi/idiomaEscolha';
import {BottomNavigation} from './ApprovedGlass';
import {estiloFundo,estiloVidro,TopoPMI} from './pmi/kit';
import type {StudioRoute} from './studioNavigation';
import * as AppleAuthentication from 'expo-apple-authentication';
import {File,Paths} from 'expo-file-system';
import {legalData} from './creatorLegalData';
import {acceptCreatorTerms,validConsent} from './creatorLegal';
import {configLoja,reais,textoAcesso,nomeParaMostrar,type Acesso,type Sessao} from './contaPlanos';
import {acessoAtual,produtosDaLoja,assinar,restaurar,atualizarAssinatura,ouvirCompras,gerenciarAssinatura,type ProdutoLoja} from './contaLoja';
import {sessaoAtual,appleDisponivel,entrarComApple,sair,conferirApple} from './contaSessao';
import {gruposDeLicencas,textoDaLicenca,resumoLicencas,type ListaLicencas,type ItemLicenca} from './licencas';
import licencasJson from './licencasTerceiros.json';
const licencas=licencasJson as unknown as ListaLicencas;
const consentFile=()=>new File(Paths.document,'pdfanimado-legal-consent.json');
function consentimentoGravado(){try{const f=consentFile();return f.exists&&validConsent(JSON.parse(f.textSync()))}catch{return false}}
/** Libera os estúdios de criação: aceite dos documentos vigentes + acesso ao Plano Criador (liberado enquanto a loja estiver desativada). */
export function currentCreatorConsent(){if(!consentimentoGravado())return false;try{return acessoAtual().criador}catch{return true}}
type Vista={tipo:'inicio'}|{tipo:'documento';id:string}|{tipo:'licencas'}|{tipo:'licenca';item:ItemLicenca};
export default function AccountStudio({onBack,onAccepted,onNavigate}:{onBack:()=>void;onAccepted:()=>void;onNavigate?:(r:StudioRoute)=>void}){
 const [accepted,setAccepted]=useState(consentimentoGravado),[checked,setChecked]=useState(false),[vista,setVista]=useState<Vista>({tipo:'inicio'}),[message,setMessage]=useState('');
 const [sessao,setSessao]=useState<Sessao|null>(sessaoAtual),[apple,setApple]=useState(false),[acesso,setAcesso]=useState<Acesso>(acessoAtual),[produtos,setProdutos]=useState<ProdutoLoja[]>([]),[ocupado,setOcupado]=useState(false),[busca,setBusca]=useState('');
 const erro=(e:unknown)=>setMessage(e instanceof Error?e.message:String(e));
 useEffect(()=>{void appleDisponivel().then(setApple);const s=sessaoAtual();if(s)void conferirApple(s).then(ok=>{if(!ok){setSessao(null);setMessage('O acesso com Apple foi revogado nos Ajustes. Você saiu da conta neste aparelho.')}})},[]);
 useEffect(()=>{if(!configLoja.ativa)return;const parar=ouvirCompras(a=>{setAcesso(a);setMessage(textoAcesso(a));if(a.criador&&consentimentoGravado())onAccepted()},setMessage);void produtosDaLoja().then(setProdutos,erro);void atualizarAssinatura().then(setAcesso,()=>{});return parar},[]);
 function save(){try{const value=acceptCreatorTerms(checked);const f=consentFile();if(!f.exists)f.create();f.writeSync(JSON.stringify(value));if(!consentimentoGravado())throw Error('Aceite não confirmado no aparelho.');setAccepted(true);if(acessoAtual().criador)onAccepted();else setMessage('Aceite registrado. Assine o Plano Criador para usar os estúdios.')}catch(e){erro(e)}}
 async function tarefa(fn:()=>Promise<void>){if(ocupado)return;setOcupado(true);setMessage('');try{await fn()}catch(e){erro(e)}finally{setOcupado(false)}}
 const entrar=()=>tarefa(async()=>{const s=await entrarComApple();if(s){setSessao(s);setMessage('Conectado como '+nomeParaMostrar(s)+'.')}});
 const sairDaConta=()=>{try{sair();setSessao(null);setMessage('Você saiu da conta neste aparelho. Seus arquivos continuam no aparelho.')}catch(e){erro(e)}};
 const comprar=(p:ProdutoLoja)=>tarefa(()=>assinar(p));
 const restaurarCompras=()=>tarefa(async()=>{const a=await restaurar();setAcesso(a);setMessage(a.criador?'Compras restauradas. '+textoAcesso(a):'Nenhuma assinatura ativa encontrada nesta conta da loja.')});
 const gerenciar=()=>tarefa(gerenciarAssinatura);
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} style={[s.button,disabled&&{opacity:.4}]} onPress={fn}><Text style={s.white}>{label}</Text></Pressable>;
 const grupos=useMemo(()=>vista.tipo==='licencas'?gruposDeLicencas(licencas,busca):[],[vista.tipo,busca]);
 if(vista.tipo==='licencas'){
  const linhas:({titulo:string}|{item:ItemLicenca})[]=grupos.flatMap(g=>[{titulo:g.titulo},...g.itens.map(item=>({item}))]);
  return <View style={s.root}><SafeAreaView style={{flex:1}}><View style={s.body}>{button('Voltar à Conta',()=>setVista({tipo:'inicio'}))}<Text style={s.title}>Licenças de terceiros</Text>
  <Text style={s.muted}>{licencas.total} itens · {resumoLicencas(licencas).slice(0,4).map(r=>r.licenca+' '+r.n).join(' · ')} · lista de {licencas.gerado}. Abre sem internet.</Text>
  <TextInput accessibilityLabel="Buscar licença" placeholder="Buscar por nome ou licença" placeholderTextColor="#8aa" style={s.input} value={busca} onChangeText={setBusca}/></View>
  <FlatList contentContainerStyle={{paddingHorizontal:20,paddingBottom:40,gap:6}} data={linhas} keyExtractor={(x,i)=>'titulo' in x?'t-'+x.titulo:x.item.nome+'@'+(x.item.versao??'')+'-'+i} initialNumToRender={30}
   renderItem={({item:x})=>'titulo' in x?<Text style={[s.title,{fontSize:18,marginTop:10}]}>{x.titulo}</Text>:<Pressable accessibilityRole="button" onPress={()=>setVista({tipo:'licenca',item:x.item})} style={s.item}><Text style={s.white}>{x.item.nome}{x.item.versao?' '+x.item.versao:''}</Text><Text style={s.muted}>{x.item.licenca}{x.item.autor?' · '+x.item.autor:''}</Text></Pressable>}/></SafeAreaView></View>}
 if(vista.tipo==='licenca')return <View style={s.root}><SafeAreaView style={{flex:1}}><ScrollView contentContainerStyle={s.body}>{button('Voltar às licenças',()=>setVista({tipo:'licencas'}))}<Text selectable style={s.mono}>{textoDaLicenca(licencas,vista.item)}</Text></ScrollView></SafeAreaView></View>;
 const doc=vista.tipo==='documento'?legalData.docs.find(d=>d.id===vista.id):undefined;
 if(doc)return <View style={s.root}><SafeAreaView style={{flex:1}}><ScrollView contentContainerStyle={s.body}>{button('Voltar aos documentos',()=>setVista({tipo:'inicio'}))}<Text style={s.title}>{doc.title}</Text><Text selectable style={s.white}>{doc.body}</Text></ScrollView></SafeAreaView></View>;
 return <View style={s.root}><SafeAreaView style={{flex:1}}><ScrollView contentContainerStyle={s.body}>
 <TopoPMI onVoltar={onBack}/>
 <Text style={s.title}>Conta</Text>
 <View style={s.panel}><Text style={s.subtitle}>Idioma</Text><EscolhaIdioma/></View>
 <View style={s.panel}><Text style={s.subtitle}>Entrar</Text>
  {sessao?<><Text style={s.white}>Conectado como {nomeParaMostrar(sessao)}{sessao.email&&sessao.nome?' ('+sessao.email+')':''}.</Text><Text style={s.muted}>Seus dados ficam só neste aparelho. A PMI não envia nome nem e-mail a servidores.</Text>{button('Sair da conta',sairDaConta,ocupado)}</>
  :apple?<><AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE} cornerRadius={14} style={{height:48}} onPress={()=>void entrar()}/><Text style={s.muted}>Entrar é opcional. O nome e o e-mail ficam guardados só neste aparelho.</Text></>
  :<Text style={s.muted}>{Platform.OS==='ios'?'Entrar com Apple não está disponível neste aparelho.':'Entrar com Apple existe no iPhone e no iPad. No Android, o app funciona sem entrar.'}</Text>}
 </View>
 <View style={s.panel}><Text style={s.subtitle}>Plano Criador</Text><Text style={s.white}>{reais(configLoja.planos.mensal.precoReferenciaCentavos)}/mês ou {reais(configLoja.planos.anual.precoReferenciaCentavos)}/ano</Text><Text style={s.white}>Leitor gratuito. Sem anúncios. Contratação exclusivamente pelas lojas oficiais.</Text>
  <Text style={s.white}>{textoAcesso(acesso)}</Text>
  {configLoja.ativa&&<>{produtos.map(p=><React.Fragment key={p.id}>{button('Assinar '+p.periodo+' · '+p.preco,()=>void comprar(p),ocupado||(acesso.criador&&acesso.motivo!=='loja-desativada'))}</React.Fragment>)}
   {!produtos.length&&<Text style={s.muted}>Carregando os planos da loja…</Text>}
   {button('Restaurar compras',()=>void restaurarCompras(),ocupado)}</>}
  {button('Gerenciar ou cancelar assinatura na loja',()=>void gerenciar(),ocupado||(Platform.OS!=='ios'&&Platform.OS!=='android'))}
  <Text style={s.muted}>O cancelamento é feito na loja (App Store ou Google Play) e vale até o fim do período pago.</Text>
 </View>
 <Text style={s.title}>Documentos jurídicos integrais</Text><Text style={s.muted}>Versão {legalData.version}</Text>
 {legalData.docs.map(d=><Pressable key={d.id} accessibilityRole="button" onPress={()=>setVista({tipo:'documento',id:d.id})} style={s.button}><Text style={s.white}>{d.title}</Text><Text style={s.muted}>{d.summary}</Text></Pressable>)}
 <Pressable accessibilityRole="button" onPress={()=>setVista({tipo:'licencas'})} style={s.button}><Text style={s.white}>Licenças de terceiros</Text><Text style={s.muted}>Bibliotecas de código aberto, vozes (Rápido TTS), fonte Poppins e modelos de IA usados no app.</Text></Pressable>
 {accepted?<Text style={s.white}>Aceite local da versão vigente registrado.</Text>:<><Pressable accessibilityRole="checkbox" accessibilityState={{checked}} onPress={()=>setChecked(v=>!v)} style={s.panel}><Text style={s.white}>{checked?'☑':'☐'} {legalData.consent}</Text></Pressable>{button('Concordar e continuar',save,!checked)}</>}
 <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>
 </ScrollView>{onNavigate&&<BottomNavigation active="account" onNavigate={onNavigate}/>}</SafeAreaView></View>
}
const s=StyleSheet.create({root:{flex:1,...estiloFundo},body:{padding:20,gap:12},title:{fontSize:24,color:'#007c83',fontWeight:'700'},subtitle:{fontSize:20,color:'#007c83',fontWeight:'700'},white:{color:'#082438',fontSize:16,lineHeight:24},muted:{color:'#3d5566',fontSize:14},button:{...estiloVidro,padding:14,borderRadius:18},panel:{backgroundColor:'rgba(255,255,255,0.78)',borderWidth:1,borderColor:'#ffffff',padding:16,borderRadius:18,gap:8},item:{backgroundColor:'rgba(255,255,255,0.78)',borderWidth:1,borderColor:'#ffffff',padding:12,borderRadius:12},input:{backgroundColor:'#fff',padding:12,borderRadius:12,color:'#082438',fontSize:16,borderWidth:1,borderColor:'#bfe3ea'},mono:{color:'#082438',fontSize:13,lineHeight:19,fontFamily:Platform.select({ios:'Menlo',default:'monospace'})}});
