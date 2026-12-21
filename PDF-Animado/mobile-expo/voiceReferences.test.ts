import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {validateVoiceReferences,FREDERICO_SHA} from './voiceReferences.ts';
const root=dirname(fileURLToPath(import.meta.url));
const dir=join(root,'../app/src/main/assets/approved_voices');
const catalog=JSON.parse(readFileSync(join(dir,'catalog.json'),'utf8'));
test('all canonical voice files retain their original hashes and are not falsely marked as synthesis',()=>{const rows=validateVoiceReferences(catalog);for(const row of rows){const bytes=readFileSync(join(dir,row.file));assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);assert.equal(row.newTextReady,false)}assert.equal(rows.find(r=>r.label==='Frederico')?.sha256,FREDERICO_SHA)});
test('reject catalog changes that substitute voices, falsely approve synthesis or remove a reference',()=>{assert.throws(()=>validateVoiceReferences(catalog.slice(1)));assert.throws(()=>validateVoiceReferences(catalog.map((r:object,i:number)=>i===0?{...r,newTextReady:true}:r)));assert.throws(()=>validateVoiceReferences(catalog.map((r:object,i:number)=>i===14?{...r,label:'Outro'}:r)))});
test('each original entry is wired to a static local asset in the mobile screen',()=>{const source=readFileSync(join(root,'VoiceStudio.tsx'),'utf8');for(const row of validateVoiceReferences(catalog))assert.ok(source.includes("require('./assets/approved_voices/"+row.file+"')"));assert.ok(source.includes('player.replace(assets[row.number])'))});

test('application-root asset paths preserve every original recording and catalog byte for byte',()=>{const local=join(root,'assets/approved_voices');assert.deepEqual(readFileSync(join(local,'catalog.json')),readFileSync(join(dir,'catalog.json')));for(const row of validateVoiceReferences(catalog)){assert.deepEqual(readFileSync(join(local,row.file)),readFileSync(join(dir,row.file)));}});
