import test from 'node:test';import assert from 'node:assert/strict';import {creatorPreview,previewStart} from './creatorPreview.ts';import {timelineSeekPosition} from './approvedEditorModel.ts';import {emptyBook,validateBook} from './bookModel.ts';import {exportBook} from './bookExport.ts';import {readBookImage,bookImageSize} from './bookImage.ts';import {PDFDocument,PDFName} from 'pdf-lib';import {readFileSync} from 'node:fs';import {join,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {bookImageFromNeuralArchive} from './bookImage.ts';
import {animationExample,pose} from './timelineModel.ts';
import {resolveTimelineAttachment,restoreTimeline,verifyTimelineAttachment} from './nativeTimeline.ts';
import {appendPortablePdf} from './nativePortableWriter.ts';
import {openPortablePublicationSource} from '../extensions/pdf-animado-webext/portablePublication.mjs';
import {strFromU8,strToU8,unzlibSync} from 'fflate';
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
test('creator preview binds selected page to the same local exported PDF and rejects changed page count',()=>{const x=creatorPreview('file:///private/review.pdf',5,134);assert.deepEqual(x,{uri:'file:///private/review.pdf',page:5,count:134});assert.equal(previewStart(x,134),4);assert.throws(()=>previewStart(x,133));assert.throws(()=>creatorPreview('https://invalid.example/a.pdf',5,134));assert.throws(()=>creatorPreview(x.uri,135,134))});
test('direct timeline position maps actual touch coordinate to shared clock without escaping duration',()=>{assert.equal(timelineSeekPosition(75,300,10000),2500);assert.equal(timelineSeekPosition(-2,300,10000),0);assert.equal(timelineSeekPosition(310,300,10000),10000);assert.throws(()=>timelineSeekPosition(1,0,10000))});
test('actual local interior PNG survives editable ebook serialization and is embedded in the PDF chapter, not just the cover',async()=>{const bytes=new Uint8Array(readFileSync(join(dirname(fileURLToPath(import.meta.url)),'../app/src/test/resources/media/illustration.png'))),image={uri:'file:///internal.png',mime:'image/png' as const,sha256:await digest(bytes),caption:'Legenda original',widthPercent:75};const d=emptyBook();d.title='Livro';d.chapters[0].paragraphs[0].text='Texto original';d.chapters[0].paragraphs[0].image=image;const restored=validateBook(JSON.parse(JSON.stringify(d)));const read=async(uri:string)=>{assert.equal(uri,image.uri);return bytes};const output=await exportBook(restored,read,digest),pdf=await PDFDocument.load(output);assert.equal(pdf.getPageCount(),2);assert.ok(pdf.getPage(1).node.Resources()?.get(PDFName.of('XObject')));const plain=await exportBook({...restored,chapters:[{...restored.chapters[0],paragraphs:[{...restored.chapters[0].paragraphs[0],image:undefined}]}]});assert.ok(output.length>plain.length);assert.deepEqual(await readBookImage(image,read,digest),bytes);await assert.rejects(exportBook(restored,async()=>{const bad=bytes.slice();bad[bad.length-1]^=1;return bad},digest),/alterada/);assert.throws(()=>bookImageSize(5000,5000,300,500,75));});

test('ebook IA imports the verified local neural archive into the chosen paragraph and reopens its exported PDF', async () => {
 const evidence = join(dirname(fileURLToPath(import.meta.url)), '../docs/evidence/2026-12-04');
 const photo = readFileSync(join(evidence, 'zimage-official/detailed-zimage-original.png'));
 const originalHash = '61c549ce529c96355db65440e7bec56645b2dc9ff87ac56fa7a2cb03fe967897';
 assert.equal(await digest(photo), originalHash);
 const grid = JSON.parse(readFileSync(join(evidence, 'depth-v2-real/detailed-neural-depth.json'), 'utf8'));
 assert.equal(await digest(Buffer.from(grid.samples, 'base64')), 'b678a59944e455325167bdfd077592998486ff07ad957d9e83993c7b00c77e16');
 const depth = Buffer.from(JSON.stringify({...grid,origin:'neural',imageSha256:originalHash,modelSha256:'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d'}));
 const uri = 'file:///private/illustration-12345678-abcd-1234-abcd-123456789abc/image.png';
 const image = await bookImageFromNeuralArchive(uri, photo, depth, digest);
 const book = emptyBook();
 book.title = 'Ensaio de integração do arquivo neural';
 const first = book.chapters[0].paragraphs[0];
 first.text = 'O primeiro parágrafo segue sem imagem.';
 book.chapters[0].paragraphs.push({...first,text:'O segundo parágrafo recebe a imagem.',image});
 const restored = validateBook(JSON.parse(JSON.stringify(book)));
 assert.equal(restored.chapters[0].paragraphs[0].image, undefined);
 assert.equal(restored.chapters[0].paragraphs[1].image?.sha256, originalHash);
 const pdf = await PDFDocument.load(await exportBook(restored,async requested=>{assert.equal(requested,uri);return photo},digest));
 assert.ok(pdf.getPage(1).node.Resources()?.get(PDFName.of('XObject')));
 const altered = Buffer.from(photo);
 altered[altered.length-1] ^= 1;
 await assert.rejects(bookImageFromNeuralArchive(uri, altered, depth, digest));
});

test('Animar example moves on the timeline and direct creator export plays it on the selected PDF page', async () => {
 const timeline = animationExample();
 const layer = timeline.layers[0];
 assert.equal(layer.text,'PDF Animado');
 assert.notDeepEqual(pose(layer,125),pose(layer,900));
 assert.equal(timeline.duration,3000);
 const readLocal = async ():Promise<Uint8Array> => { throw Error('The text animation uses no external asset'); };
 const attachment = await resolveTimelineAttachment(null,timeline,undefined,1,2,readLocal,digest);
 assert.ok(attachment);
 assert.equal(attachment.timeline.pageIndex,1);
 assert.equal(await resolveTimelineAttachment(attachment,timeline,undefined,0,2,readLocal,digest),attachment);
 assert.equal(await resolveTimelineAttachment(null,timeline,attachment.timeline,0,2,readLocal,digest),null);
 assert.equal(await resolveTimelineAttachment(null,null,undefined,0,2,readLocal,digest),null);
 await assert.rejects(resolveTimelineAttachment(null,timeline,undefined,2,2,readLocal,digest),/Página/);

 const document = await PDFDocument.create();
 document.addPage().drawText('Original page');
 document.addPage().drawText('Animation destination');
 const original = await document.save({useObjectStreams:false});
 const output = await appendPortablePdf(original,{pageCount:2,timeline:attachment.timeline},attachment.assets,digest);
 assert.deepEqual(output.slice(0,original.length),original);
 const reopened = await openPortablePublicationSource({size:output.length,read:async(a:number,b:number)=>output.slice(a,b)}, {
  sha256:digest,inflate:unzlibSync,encodeUTF8:strToU8,decodeUTF8:strFromU8,
 });
 assert.ok(reopened);
 await verifyTimelineAttachment(reopened.manifest.timeline,2,attachment,reopened.readResource,digest);
 const restored = await restoreTimeline(reopened.manifest.timeline,1,2,reopened.readResource,async()=>{throw Error('Text requires no local media file');},digest);
 assert.deepEqual(pose(restored.layers[0],900),pose(layer,900));
});
