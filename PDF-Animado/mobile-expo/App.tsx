import React,{useEffect,useState} from 'react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Keyboard,Modal} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import MediaStudio from './MediaStudio';
import EbookStudio from './EbookStudio';
import AnimationStudio from './AnimationStudio';
import type {Timeline} from './timelineModel';
import VoiceStudio from './VoiceStudio';
import NarrarStudio from './NarrarStudio';
import AccountStudio,{currentCreatorConsent} from './AccountStudio';
import AnimatedPDFStudio from './AnimatedPDFStudio';
import SpatialStudio,{type SpatialPair} from './SpatialStudio';
import StudioHome from './StudioHome';
import EstacaoDigital from './EstacaoDigital';
import type {ParteEstacao} from './estacaoProjeto';
import IlustrarTela from './IlustrarTela';
import {linhaDoTempoComImagem} from './ilustrarEntrega';
import ReaderStudio from './ReaderStudio';
import type {CreatorPreview} from './creatorPreview';
import {studioDestination,type StudioRoute,type CreatorRoute} from './studioNavigation';
import {avisar,ligarGuarda} from './studioNotifications';
import {tituloDoArquivo} from './readerLibrary';
// Avisos do sino gravados no aparelho (Documents/pdfanimado-avisos-v1/avisos.json).
function guardaDeAvisos(){const dir=new Directory(Paths.document,'pdfanimado-avisos-v1');dir.create({idempotent:true,intermediates:true});const f=new File(dir,'avisos.json');return {ler:()=>f.exists?f.textSync():null,gravar:(t:string)=>{if(!f.exists)f.create();f.writeSync(t)}}}
export default function App(){
 const [parteEstacao,setParteEstacao]=useState<ParteEstacao>('gravar'),[focoVideoIA,setFocoVideoIA]=useState(false);
 const [preview,setPreview]=useState<CreatorPreview|null>(null);
 const [route,setRoute]=useState<StudioRoute>('studio');
 const [illustrationPrompt,setIllustrationPrompt]=useState('');
 const [initialPDF,setInitialPDF]=useState<string|null>(null);
 const [initialAnimatedPDF,setInitialAnimatedPDF]=useState<string|null>(null);
 const [initialSpatialPair,setInitialSpatialPair]=useState<SpatialPair|null>(null);
 const [initialTimeline,setInitialTimeline]=useState<Timeline|null>(null);
 const [pendingCreator,setPendingCreator]=useState<CreatorRoute|null>(null);
 // Ao trocar de tela, o teclado da tela anterior fecha: no Android ele ficava aberto com o foco no campo antigo e a tela nova não aparecia (run 52113553381, fluxo 01).
 useEffect(()=>{Keyboard.dismiss()},[route]);
 function enterCreator(next:CreatorRoute){if(currentCreatorConsent()){setRoute(next);return}setPendingCreator(next);setRoute('account')}
 useEffect(()=>{try{ligarGuarda(guardaDeAvisos())}catch{/* avisos ficam só na memória */}return()=>ligarGuarda(null)},[]);
 function openGeneratedPDF(uri:string){avisar({titulo:'Exportação concluída',texto:tituloDoArquivo(uri)+' foi gerado e aberto no Leitor.',tipo:'sucesso'});setInitialPDF(uri);setRoute('reader')}
 function animateGeneratedPDF(uri:string){avisar({titulo:'E-book pronto',texto:tituloDoArquivo(uri)+' seguiu para Criar meu PDF Animado.',tipo:'sucesso'});setInitialAnimatedPDF(uri);enterCreator('animatedPDF')}
 function navigateStudio(next:StudioRoute){const destination=studioDestination(next,currentCreatorConsent());setPendingCreator(destination.pending);setRoute(destination.route)}
 return <SafeAreaProvider>{route==='studio'?<StudioHome onEstacao={p=>{setParteEstacao(p);setRoute('station')}} onVideoIA={()=>{setFocoVideoIA(true);navigateStudio('animation')}} onNavigate={navigateStudio} onIllustratePrompt={prompt=>{setIllustrationPrompt(prompt);navigateStudio('illustrate')}}/>:route==='station'?<EstacaoDigital parte={parteEstacao} onBack={()=>{setParteEstacao('gravar');setRoute('studio')}} onVozes={()=>navigateStudio('voices')} onAbrirPdf={uri=>{setInitialPDF(uri);setRoute('reader')}}/>:route==='illustrate'?<IlustrarTela initialPrompt={illustrationPrompt} onConsumedPrompt={()=>setIllustrationPrompt('')} onBack={()=>setRoute('studio')} onUse={pair=>{avisar({titulo:'Ilustração pronta',texto:'A ilustração seguiu para Criar meu PDF Animado.',tipo:'sucesso'});setInitialSpatialPair(pair);enterCreator('animatedPDF')}} onPdf={img=>{avisar({titulo:'Ilustração pronta',texto:'A ilustração seguiu para Criar meu PDF Animado.',tipo:'sucesso'});setInitialTimeline(linhaDoTempoComImagem(img.uri,'Ilustração',img.proporcao));enterCreator('animatedPDF')}} onAnimar={()=>enterCreator('animation')}/>:route==='spatial'?<SpatialStudio onAnimar={()=>enterCreator('animation')} onBack={()=>setRoute('reader')} onUse={pair=>{setInitialSpatialPair(pair);enterCreator('animatedPDF')}} onTimeline={timeline=>{avisar({titulo:'3D a olho nu pronto',texto:'A foto em 3D seguiu para Criar meu PDF Animado como camada animada.',tipo:'sucesso'});setInitialTimeline(timeline);enterCreator('animatedPDF')}}/>:route==='animatedPDF'?<AnimatedPDFStudio initialTimeline={initialTimeline} onConsumedTimeline={()=>setInitialTimeline(null)} initialPair={initialSpatialPair} onConsumedPair={()=>setInitialSpatialPair(null)} initialPDF={initialAnimatedPDF} onConsumedPDF={()=>setInitialAnimatedPDF(null)} onBack={()=>{setInitialAnimatedPDF(null);setInitialSpatialPair(null);setInitialTimeline(null);setRoute('reader')}} onOpenPDF={openGeneratedPDF} onPreview={setPreview}/>:route==='account'?<AccountStudio onNavigate={navigateStudio} onBack={()=>{setPendingCreator(null);setInitialAnimatedPDF(null);setInitialSpatialPair(null);setInitialTimeline(null);setRoute('reader')}} onAccepted={()=>{const next=pendingCreator;setPendingCreator(null);setRoute(next??'account')}}/>:route==='voices'?<VoiceStudio onNavigate={navigateStudio} onBack={()=>setRoute('reader')}/>:route==='narrate'?<NarrarStudio onBack={()=>setRoute('studio')} onSendToPDF={()=>enterCreator('animatedPDF')}/>:route==='animation'?<AnimationStudio focoVideoIA={focoVideoIA} onFocoUsado={()=>setFocoVideoIA(false)} onBack={()=>setRoute('reader')} onUse={timeline=>{avisar({titulo:'Animação pronta',texto:'A animação seguiu para Criar meu PDF Animado.',tipo:'sucesso'});setInitialTimeline(timeline);enterCreator('animatedPDF')}}/>:route==='ebook'?<EbookStudio onBack={()=>setRoute('reader')} onOpenPDF={openGeneratedPDF} onCreateAnimated={animateGeneratedPDF} onIlustrar={pedido=>{setIllustrationPrompt(pedido);navigateStudio('illustrate')}}/>:route==='media'?<MediaStudio onNavigate={navigateStudio} onBack={()=>setRoute('studio')}/>:<ReaderStudio onNavigate={navigateStudio} initialPDF={initialPDF} onConsumedPDF={()=>setInitialPDF(null)} onVoices={()=>setRoute('voices')} onMedia={()=>setRoute('media')} onAnimatedPDF={()=>enterCreator('animatedPDF')} onAccount={()=>{setPendingCreator(null);setRoute('account')}} onEbook={()=>enterCreator('ebook')} onAnimation={()=>enterCreator('animation')} onSpatial={()=>enterCreator('spatial')}/>}<Modal visible={preview!==null} onRequestClose={()=>setPreview(null)}>{preview&&<ReaderStudio key={preview.uri+':'+preview.page} preview={preview} onClosePreview={()=>setPreview(null)} onNavigate={()=>{}} initialPDF={preview.uri} onConsumedPDF={()=>{}} onVoices={()=>{}} onMedia={()=>{}} onAnimatedPDF={()=>{}} onAccount={()=>{}} onEbook={()=>{}} onAnimation={()=>{}} onSpatial={()=>{}}/>}</Modal></SafeAreaProvider>;
}
