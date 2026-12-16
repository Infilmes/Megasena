import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contiguousNarration,prepareNarration} from './nativeNarrationQueue.ts';
const track=(pageIndex:number,voiceId='original-voice-17')=>({pageIndex,voiceId,voiceName:'Frederico',sampleWavPath:'sample-'+pageIndex});
test('starts at current page, retains original voice and stops at missing page',()=>{const p=track(2);assert.deepEqual(contiguousNarration([track(5),track(3),track(1),p,track(4,'other')],p).map(t=>t.pageIndex),[2,3])});
test('duplicate and mismatched tracks rejected',()=>{const p=track(1);assert.throws(()=>contiguousNarration([p,p],p));assert.throws(()=>contiguousNarration([p],{...p,sampleWavPath:'other'}))});
test('resolves in sequence without network or partial playback',async()=>{const calls:number[]=[];const result=await prepareNarration([track(1),track(2)],async t=>{calls.push(t.pageIndex);return 'file:///voice'+t.pageIndex},()=>true);assert.deepEqual(calls,[1,2]);assert.deepEqual(result,['file:///voice1','file:///voice2']);await assert.rejects(prepareNarration([track(1)],async()=> 'https://example.invalid/audio',()=>true))});
test('invalidated preparation cannot start playback or resolve further files',async()=>{let active=true,calls=0;const result=await prepareNarration([track(1),track(2)],async()=>{calls++;active=false;return 'file:///voice'},()=>active);assert.equal(result,null);assert.equal(calls,1)});
test('corrupt audio propagates failure before playlist is committed',async()=>{await assert.rejects(prepareNarration([track(1),track(2)],async t=>{if(t.pageIndex===2)throw Error('hash');return 'file:///voice'},()=>true),/hash/)});
