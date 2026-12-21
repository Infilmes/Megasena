import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';import {dirname,join} from 'node:path';import {fileURLToPath} from 'node:url';import {tmpdir} from 'node:os';import {strToU8,strFromU8} from 'fflate';import {identifyNeuralResult,recentNeuralArchives,archiveIllustrationPair,type IllustrationArchiveStore} from './localIllustration.ts';
const root=dirname(fileURLToPath(import.meta.url)),digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const photo=new Uint8Array(readFileSync(join(root,'../docs/evidence/2026-12-04/zimage-official/detailed-zimage-original.png'))),raw=JSON.parse(readFileSync(join(root,'../docs/evidence/2026-12-04/depth-v2-real/detailed-neural-depth.json'),'utf8'));
const photoHash='61c549ce529c96355db65440e7bec56645b2dc9ff87ac56fa7a2cb03fe967897';
const map=strToU8(JSON.stringify({...raw,origin:'neural',imageSha256:photoHash,modelSha256:'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d'}));
test('import original neural PNG and matching depth together, archive and reopen exact bytes offline',async()=>{
 assert.equal(await digest(photo),photoHash);
 assert.equal(createHash('sha256').update(Buffer.from(raw.samples,'base64')).digest('hex'),'b678a59944e455325167bdfd077592998486ff07ad957d9e83993c7b00c77e16');
 const pair=await identifyNeuralResult([{name:'depth.json',bytes:map},{name:'image.png',bytes:photo}],digest);
 const dir=mkdtempSync(join(tmpdir(),'pdfanimado-pair-'));try{
 const store:IllustrationArchiveStore={write:async(name,bytes)=>writeFileSync(join(dir,name),bytes,{flag:'wx'}),read:async(name)=>new Uint8Array(readFileSync(join(dir,name)))};
 const saved=await archiveIllustrationPair(store,pair.image,pair.depth,digest);
 const reopened=await identifyNeuralResult([{name:saved.imageName,bytes:await store.read(saved.imageName)},{name:saved.depthName,bytes:await store.read(saved.depthName)}],digest);
 assert.deepEqual(reopened.image,photo);assert.deepEqual(reopened.depth,map);assert.equal(saved.approvalStatus,'PENDING');
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('reject unpaired or tampered neural results and prioritize local archive candidates',async()=>{
 await assert.rejects(identifyNeuralResult([{name:'image.png',bytes:photo}],digest));
 const bad=strToU8(JSON.stringify({...JSON.parse(strFromU8(map)),imageSha256:'0'.repeat(64)}));
 await assert.rejects(identifyNeuralResult([{name:'depth.json',bytes:bad},{name:'image.png',bytes:photo}],digest));
 const a={name:'illustration-12345678-abcd-1234-abcd-123456789abc',modificationTime:10},b={name:'illustration-12345678-abcd-1234-abcd-123456789def',modificationTime:20};
 assert.deepEqual(recentNeuralArchives([a,{name:'../outside',modificationTime:99},b]),[b,a]);
});
