import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base=new URL('./',import.meta.url),dest=new URL('./generated/',base);
mkdirSync(dest,{recursive:true});
const files=[['../packages/visual-engine/src/embeddedNarration.ts','embeddedNarration.ts'],['../extensions/pdf-animado-webext/portablePublication.mjs','portablePublication.mjs']] as const;
for(const [source,name] of files){
 const bytes=readFileSync(new URL(source,base));if(!bytes.length)throw Error('Empty canonical shared source: '+source);
 const output=new URL(name,dest);writeFileSync(output,bytes);
 if(!readFileSync(output).equals(bytes))throw Error('Shared source staging mismatch: '+name);
 console.log(name,createHash('sha256').update(bytes).digest('hex'));
}
