/** Browser reader component; persistent verified embedded audio, never TTS.
 * The visual page can change independently of the active audio. */
export interface Track {
  pageIndex:number; voiceId:string; voiceName:string; sampleWavPath:string;
}
export interface Publication {
  manifest:{pageCount:number; narrations?:unknown[];reviewOnly?:boolean;releaseApproved?:boolean};
  readResource(reference:string):Promise<Blob>;
}
const ref=/^pdfanimado-resource:[a-f0-9]{64}$/;
export function completeVoices(pub:Publication):Track[][] {return collectVoices(pub,false)}
export function reviewVoices(pub:Publication):Track[][] {return pub.manifest.reviewOnly===true&&pub.manifest.releaseApproved===false?collectVoices(pub,true):[]}
function collectVoices(pub:Publication,partial:boolean):Track[][] {
  const count=pub.manifest.pageCount;
  if(!Number.isSafeInteger(count)||count<1||count>100000)return [];
  const groups=new Map<string,Map<number,Track>>();
  const invalid=new Set<string>();
  for(const raw of pub.manifest.narrations??[]){
    if(!raw||typeof raw!=='object')continue;
    const t=raw as Track & {approvalStatus?:string};
    if(partial&&(t.approvalStatus!=='APPROVED_BY_AUTHOR'||t.voiceId!=='original-voice-17'||t.voiceName!=='Frederico'))continue;
    if(typeof t.voiceId!=='string'||!t.voiceId||typeof t.voiceName!=='string'||!t.voiceName)continue;
    if(!Number.isSafeInteger(t.pageIndex)||t.pageIndex<0||t.pageIndex>=count||typeof t.sampleWavPath!=='string'||!ref.test(t.sampleWavPath)){invalid.add(t.voiceId);continue;}
    const pages=groups.get(t.voiceId)??new Map<number,Track>();
    if(pages.has(t.pageIndex)){invalid.add(t.voiceId);continue;}
    pages.set(t.pageIndex,t);groups.set(t.voiceId,pages);
  }
  return [...groups].filter(([id,pages])=>!invalid.has(id)&&(partial?pages.size>0:pages.size===count))
    .map(([,pages])=>[...pages.values()].sort((a,b)=>a.pageIndex-b.pageIndex))
    .filter(tracks=>tracks.every(t=>t.voiceName===tracks[0].voiceName));
}

export class EmbeddedNarrationPlayer {
  private pub:Publication|null=null;
  private tracks:Track[]=[];
  private revision=0;
  private url:string|null=null;
  private index=-1;
  private next:{index:number;url:string}|null=null;
  private audio:HTMLAudioElement;
  private status:(message:string)=>void;
  private changed:(index:number)=>void;
  constructor(audio:HTMLAudioElement,status:(message:string)=>void,
    changed:(index:number)=>void=()=>{}){
    this.audio=audio;this.status=status;this.changed=changed;
    audio.addEventListener('ended',()=>{if(this.index>=0&&this.tracks.some(t=>t.pageIndex===this.index+1))void this.playPage(this.index+1);});
  }
  private release(){
    ++this.revision;
    this.audio.pause();this.audio.removeAttribute('src');this.audio.load();
    if(this.url)URL.revokeObjectURL(this.url);
    if(this.next)URL.revokeObjectURL(this.next.url);
    this.url=null;this.next=null;this.index=-1;
  }
  setPublication(pub:Publication|null){
    this.release();this.pub=pub;this.tracks=[];
  }
  selectVoice(id:string,review=false):boolean{
    this.release();
    this.tracks=this.pub?(review?reviewVoices(this.pub):completeVoices(this.pub)).find(t=>t[0].voiceId===id)??[]:[];
    return this.tracks.length>0;
  }
  get pageIndex(){return this.index}
  private async verifiedURL(pub:Publication,track:Track){
    const blob=await pub.readResource(track.sampleWavPath);
    if(!blob.type.startsWith('audio/')&&blob.type!=='video/mp4')throw Error('Tipo de narração incompatível.');
    return URL.createObjectURL(blob);
  }
  private async preload(index:number,token:number,pub:Publication){
    const track=this.tracks.find(t=>t.pageIndex===index);if(!track)return;
    try{
      const url=await this.verifiedURL(pub,track);
      if(token!==this.revision){URL.revokeObjectURL(url);return;}
      this.next={index,url};
    }catch{/* Next play will retry verification and surface any error. */}
  }
  async playPage(index:number){
    const pub=this.pub, track=this.tracks.find(t=>t.pageIndex===index);
    if(!pub||!track){this.status('Narração completa indisponível.');return false;}
    if(index===this.index&&this.url){
      try{await this.audio.play();return true;}catch{this.status('Toque em reproduzir para continuar.');return false;}
    }
    const token=++this.revision;
    const cached=this.next;
    this.next=null;
    let url:string|null=null;
    try{
      if(cached?.index===index)url=cached.url;
      else {if(cached)URL.revokeObjectURL(cached.url);url=await this.verifiedURL(pub,track);}
      if(token!==this.revision){URL.revokeObjectURL(url);return false;}
      this.audio.pause();
      if(this.url)URL.revokeObjectURL(this.url);
      this.url=url;url=null;
      this.audio.src=this.url;this.index=index;
      this.changed(index);this.status(track.voiceName+' • página '+(index+1));
      void this.preload(index+1,token,pub);
      await this.audio.play();
      return token===this.revision;
    }catch(error){
      if(url)URL.revokeObjectURL(url);
      if(token===this.revision)this.status(error instanceof Error?error.message:'Falha na reprodução.');
      return false;
    }
  }
  pause(){this.audio.pause()}
  rewind15(){this.audio.currentTime=Math.max(0,this.audio.currentTime-15)}
  setRate(rate:number){if(Number.isFinite(rate)&&rate>=0.5&&rate<=2)this.audio.playbackRate=rate}
  dispose(){this.setPublication(null)}
}
