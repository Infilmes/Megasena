import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {restoreIllustrationDraft,selectLatestIllustrationDraft} from './approvedWorkspaceModel.ts';
const id='12345678-1234-1234-1234-123456789abc', other=id.replace(/^1/,'2');
const request={version:1,language:'pt-BR',prompt:'Cena da página',style:'Cinemático',ratio:'4:5',status:'NOT_GENERATED'};
const hash='pdfanimado-resource:'+'a'.repeat(64);
const root='file:///var/documents';
test('reopen the saved local draft from disk with original settings and relocate its verified-reference path',()=>{
 const dir=mkdtempSync(join(tmpdir(),'pdfanimado-draft-'));try{
  const older='illustration-request-'+id+'.json', recent='illustration-request-'+other+'.json', file=join(dir,recent);
  writeFileSync(join(dir,older),JSON.stringify({...request,prompt:'Anterior'}));
  writeFileSync(file,JSON.stringify({...request,reference:{uri:'file:///old/illustration-'+id+'/image.png',hash}}));
  writeFileSync(join(dir,'unrelated.json'),'{}');
  const files=readdirSync(dir).map(name=>({name,modificationTime:statSync(join(dir,name)).mtimeMs+(name===recent?1:0)}));
  assert.equal(selectLatestIllustrationDraft(files)?.name,recent);
  assert.deepEqual(restoreIllustrationDraft(readFileSync(file,'utf8'),root,['Cinemático'],['4:5']),{prompt:request.prompt,style:request.style,ratio:request.ratio,reference:{uri:root+'/illustration-'+id+'/image.png',hash}});
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('reject invalid payloads, remote references and non-archive image paths without interpreting them as generated',()=>{
 for(const data of [{...request,status:'GENERATED'},{...request,ratio:'20:1'},{...request,reference:{uri:'https://example.com/illustration-'+id+'/image.png',hash}},{...request,reference:{uri:'file:///outside/other/image.png',hash}}]){
  assert.throws(()=>restoreIllustrationDraft(JSON.stringify(data),root,['Cinemático'],['4:5']));
 }
 assert.equal(selectLatestIllustrationDraft([{name:'notes.json'}]),undefined);
});
