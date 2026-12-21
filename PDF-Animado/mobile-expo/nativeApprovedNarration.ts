import {resourceReference,type Digest} from './nativePortableWriter.ts';
import {sniffMime} from '../extensions/pdf-animado-webext/portablePublication.mjs';
import {reviewVoices} from '../packages/visual-engine/src/embeddedNarration.ts';
import type {SourceIdentity} from './nativeCreatorIntegrity.ts';
import type {Publication} from './nativePublication';
// Exact existing author-approved recording, not an inferred voice identity.
// Private recording bytes are deliberately NOT bundled in the distributed app.
const approved={sourceHash:'d6b681f96cf5b8b3c989389be56a2bd8d7d7b8166ec897827925210650589426',pageCount:134,pageIndex:10,voiceId:'original-voice-17',voiceName:'Frederico',audioSHA256:'f8b30c5b58bb3b6f2027df7260a67e20fac1675a97db7c688b53b1aae57a28b9',sourceTextSHA256:'405497b5210ba250ac382c4d7e034ab99d1983cbff965daadf9a8cee6d5e47f3'} as const;
export function hasApprovedNarration(source:SourceIdentity|null){return !!source&&source.sha256===approved.sourceHash&&source.pageCount===approved.pageCount}
export async function bindApprovedNarration(source:SourceIdentity,audio:Uint8Array,digest:Digest){
 if(!hasApprovedNarration(source)||audio.length<44||audio.length>64*1024*1024||sniffMime(audio)!=='audio/wav'||await digest(audio)!==approved.audioSHA256)throw Error('Gravação não corresponde à aprovação original de Frederico.');
 const track={pageIndex:approved.pageIndex,voiceId:approved.voiceId,voiceName:approved.voiceName,sampleWavPath:await resourceReference(audio,digest),approvalStatus:'APPROVED_BY_AUTHOR',sourceTextSHA256:approved.sourceTextSHA256} as const;
 return {track,audio};
}
export type ApprovedNarration=Awaited<ReturnType<typeof bindApprovedNarration>>;
export async function verifyApprovedNarration(pub:Publication,source:SourceIdentity,expected:ApprovedNarration|null,digest:Digest){
 const tracks=pub.manifest.narrations??[];
 if(!expected){if(tracks.length)throw Error('Narração inesperada');return}
 const verified=await bindApprovedNarration(source,expected.audio,digest);
 if(pub.manifest.reviewOnly!==true||pub.manifest.releaseApproved!==false||tracks.length!==1)throw Error('Manifesto de revisão vocal inválido.');
 const t=tracks[0],v=verified.track;
 if(t.pageIndex!==v.pageIndex||t.voiceId!==v.voiceId||t.voiceName!==v.voiceName||t.sampleWavPath!==v.sampleWavPath||t.approvalStatus!==v.approvalStatus||t.sourceTextSHA256!==v.sourceTextSHA256)throw Error('Identidade da narração alterada.');
 const resource=await pub.readResource(v.sampleWavPath);
 if(resource.mime!=='audio/wav'||await digest(resource.bytes)!==approved.audioSHA256)throw Error('Gravação não restaurada.');
 const groups=reviewVoices({manifest:pub.manifest,readResource:async()=>{throw Error('Native byte resource')}});
 if(groups.length!==1||groups[0].length!==1||groups[0][0].pageIndex!==approved.pageIndex)throw Error('Gravação não disponível para o leitor.');
}
