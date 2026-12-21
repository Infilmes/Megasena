import test from 'node:test';
import assert from 'node:assert/strict';
import {localPDFPath,verifyNativePage,prepareLocalDocument} from './nativeReaderIdentity.ts';
test('native reader accepts local file with encoded Portuguese name, refuses URLs and traversal',()=>{
 assert.equal(localPDFPath('file:///tmp/Li%C3%A7%C3%A3o.pdf'),'/tmp/Lição.pdf');
 for(const value of ['https://example.com/book.pdf','content://book','file://remote/book.pdf','file:///tmp/%2e%2e/book.pdf','file:///tmp/%00.pdf'])assert.throws(()=>localPDFPath(value));
});
test('native 134 page identity validates zero-based final page, refuses mismatched manifest and invalid page',()=>{
 assert.deepEqual(verifyNativePage(133,134,134),{page:133,total:134});
 assert.deepEqual(verifyNativePage(0,1),{page:0,total:1});
 assert.throws(()=>verifyNativePage(0,133,134));assert.throws(()=>verifyNativePage(134,134,134));assert.throws(()=>verifyNativePage(-1,134,134));
});

test('document import survives independent audio cancellation and retains original path',async()=>{let audioRevision=0,documentRevision=1;const result=await prepareLocalDocument('file:///tmp/Li%C3%A7%C3%A3o.pdf',async()=>{audioRevision++;return {pageCount:134}},()=>documentRevision===1);assert.equal(audioRevision,1);assert.deepEqual(result,{path:'/tmp/Lição.pdf',publication:{pageCount:134}})});
test('document import never commits a stale result or a remote file',async()=>{let current=true;assert.equal(await prepareLocalDocument('file:///tmp/book.pdf',async()=>{current=false;return null},()=>current),null);await assert.rejects(prepareLocalDocument('https://example.com/book.pdf',async()=>{throw Error('unexpected access')},()=>true),/local/)});
