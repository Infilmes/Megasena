import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
const root=dirname(fileURLToPath(import.meta.url));
const targets=["IllustrationStudio.tsx","AccountStudio.tsx","AnimatedPDFStudio.tsx","MediaStudio.tsx","AnimationStudio.tsx","SceneStudio.tsx","EbookStudio.tsx","creatorDraftStorage.ts","ReaderCheckpoint.tsx","ReaderNotes.tsx"];
test('SDK 58 native persistence uses completed writes and copies before readback or state updates',()=>{
 let asyncCalls=0,syncCalls=0;
 for(const name of targets){
  const source=ts.createSourceFile(name,readFileSync(join(root,name),'utf8'),ts.ScriptTarget.Latest,true,name.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  function visit(node:ts.Node){
   if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)){
    const method=node.expression.name.text;
    if(method==='write'||method==='copy'){
     asyncCalls++;
     assert.ok(ts.isAwaitExpression(node.parent),name+': '+node.getText(source)+' must be awaited');
    }
    if(method==='writeSync'||method==='copySync')syncCalls++;
   }
   ts.forEachChild(node,visit);
  }
  visit(source);
 }
 assert.equal(asyncCalls,11);
 assert.equal(syncCalls,10);
});
