/** Native adapter of the verified backend PDF v2 writer. Same classic-xref and resource integrity rules. No Node APIs or network. */
import {strToU8,zlibSync} from 'fflate';
export type Digest=(bytes:Uint8Array)=>Promise<string>;
function latin1(bytes:Uint8Array){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return out}
function concat(parts:Uint8Array[],size:number){const out=new Uint8Array(size);let at=0;for(const part of parts){out.set(part,at);at+=part.length}return out}
const MiB = 1024 * 1024;
const MAX_SOURCE = 128 * MiB, MAX_ASSET = 64 * MiB, MAX_ASSETS = 128 * MiB;
const MAX_MANIFEST = 8 * MiB, MAX_TRAILER = 4 * MiB, MAX_RESOURCES = 4096;
const PREFIX = 'pdfanimado-resource:';
const END = '\nendstream\nendobj\n';
type JsonObject = Record<string, unknown>;
type Resource = { sha256: string; offset: number; length: number };
async function hash(bytes:Uint8Array,digest:Digest){const value=await digest(bytes);if(!/^[a-f0-9]{64}$/.test(value))throw Error('Invalid SHA-256 result');return value}
export const resourceReference = async (bytes:Uint8Array,digest:Digest):Promise<string> => PREFIX + await hash(bytes,digest);

function insist(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function integer(text: string): number {
  const n = Number(text);
  insist(/^\d+$/.test(text) && Number.isSafeInteger(n), 'Invalid PDF integer');
  return n;
}
function inspectClassic(source: Uint8Array) {
  insist(source.length > 16 && source.length <= MAX_SOURCE, 'Source size outside reference budget');
  insist(latin1(source.subarray(0, 5)) === '%PDF-', 'Invalid PDF header');
  const tail = latin1(source.subarray(Math.max(0, source.length - MAX_TRAILER)));
  const eof = /startxref\s+(\d+)\s+%%EOF[\r\n\t ]*$/.exec(tail);
  insist(eof, 'Missing startxref/EOF');
  const previous = integer(eof[1]);
  insist(previous < source.length && source.length - previous <= MAX_TRAILER, 'Invalid xref offset or budget');
  const entries = new Map<number, { offset: number; gen: number; live: boolean }>();
  const inherited=new Map<string,string>();
  let sectionOffset=previous, upper=source.length, newestSize=0, newerSize=0, revisions=0, budget=0;
  while (true) {
    insist(++revisions<=64,'Too many classic xref revisions');
    const section=latin1(source.subarray(sectionOffset,Math.min(upper,sectionOffset+MAX_TRAILER)));
    const match=/^xref\s+([0-9fn\s]+)trailer\s*<<([\s\S]*?)>>\s*startxref\s+(\d+)\s+%%EOF(?=\s|$)/.exec(section);
    insist(match && integer(match[3])===sectionOffset,'Only classic xref is qualified; invalid previous section');
    budget+=match[0].length;
    insist(budget<=16*MiB,'Combined xref budget exceeded');
    const fields=new Map<string,string>();
    // Only recognized simple fields; encryption and hybrid/stream xrefs stay
    // outside this qualification. Decode nothing and never rewrite the source.
    const tokens=/\s*\/(Size|Root|Info|ID|Prev|PDFAnimadoObject|PDFAnimadoOffset)(?:\s+|(?=\[))(\d+\s+\d+\s+R|\[\s*<[0-9a-fA-F]+>\s*<[0-9a-fA-F]+>\s*\]|\d+)/y;
    let rest=match[2].trim();
    while(rest.length){
      tokens.lastIndex=0;
      const token=tokens.exec(rest);
      insist(token && !fields.has(token[1]),'Unsupported or ambiguous PDF trailer');
      // A PDF delimiter can terminate a name without whitespace, e.g. /ID[<...><...>].
      // Arrays remain permitted exclusively for the ID field.
      insist((token[1]==='ID')===token[2].startsWith('['),'Invalid trailer field type');
      fields.set(token[1],token[2]);
      rest=rest.slice(tokens.lastIndex).trimStart();
    }
    const size=integer(fields.get('Size')??'');
    insist(size>1&&size<2_000_000_000,'Invalid PDF size');
    if(revisions===1)newestSize=size;
    else insist(size<=newerSize,'Invalid decreasing /Size across revisions');
    newerSize=size;
    const local=new Set<number>();
    const lines=match[1].trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    for(let i=0;i<lines.length;){
      const subsection=/^(\d+)\s+(\d+)$/.exec(lines[i++]);
      insist(subsection,'Invalid xref subsection');
      const first=integer(subsection[1]),count=integer(subsection[2]);
      insist(count>0&&count<=lines.length-i&&first+count<=size,'Invalid xref count');
      for(let j=0;j<count;j++){
        const row=/^(\d{10})\s+(\d{5})\s+([fn])$/.exec(lines[i++]);
        const n=first+j;
        insist(row&&!local.has(n),'Ambiguous xref entry');local.add(n);
        const offset=integer(row[1]),gen=integer(row[2]),live=row[3]==='n';
        if(live){
          insist(offset<sectionOffset,'Xref points outside source objects');
          const prefix=latin1(source.subarray(offset,Math.min(sectionOffset,offset+64)));
          insist(new RegExp('^'+n+'\\s+'+gen+'\\s+obj(?:\\s|<)').test(prefix),'Xref object identity mismatch');
        }
        // A newer free entry also masks the older live entry.
        if(!entries.has(n))entries.set(n,{offset,gen,live});
      }
    }
    for(const key of ['Root','Info','ID']){
      const value=fields.get(key);
      if(value!==undefined&&!inherited.has(key))inherited.set(key,value);
    }
    const prev=fields.get('Prev');
    if(prev===undefined)break;
    const next=integer(prev);
    insist(next>0&&next<sectionOffset,'Invalid /Prev chain');
    upper=sectionOffset;sectionOffset=next;
  }
  const root=inherited.get('Root')??'',info=inherited.get('Info'),id=inherited.get('ID');
  insist(/^\d+\s+\d+\s+R$/.test(root),'Invalid PDF root');
  insist(!info||/^\d+\s+\d+\s+R$/.test(info),'Invalid Info reference');
  insist(!id||/^\[\s*<[0-9a-fA-F]+>\s*<[0-9a-fA-F]+>\s*\]$/.test(id),'Invalid ID array');
  for(const ref of [root,info].filter((r):r is string=>!!r)){
    const [n,g]=ref.split(/\s+/).map(Number),e=entries.get(n);
    insist(e?.live&&e.gen===g,'Trailer reference missing from source xref');
  }
  return {previous,size:newestSize,root,info,id};
}

function verifyReferences(manifest: JsonObject, known: ReadonlySet<string>) {
  const timeline=manifest.timeline;
  insist(timeline===undefined || (timeline!==null && typeof timeline==='object' && !Array.isArray(timeline)),'Invalid timeline');
  const t=(timeline ?? {}) as JsonObject;
  const groups: Array<[unknown,string,boolean]> = [
    [t.layers,'imagePath',false],[t.media,'localPath',true],
    [manifest.illustrations,'localImagePath',true],[manifest.illustrations,'depthMapPath',false],
    [manifest.spatialObjects,'localSourcePath',false],[manifest.narrations,'sampleWavPath',false],
    [manifest.audioTracks,'localAudioPath',true],[manifest.videoClips,'localVideoPath',true],
  ];
  for(const [items,key,required] of groups){
    if(items===undefined || items===null) continue;
    insist(Array.isArray(items),'Invalid media collection');
    for(const item of items){
      insist(item!==null && typeof item==='object' && !Array.isArray(item),'Invalid media entry');
      const value=item[key];
      if(value===undefined||value===null||value===''){
        insist(!required && !(key==='imagePath'&&item.kind==='IMAGE'),'Required media missing');
      } else {
        insist(typeof value==='string' && /^pdfanimado-resource:[0-9a-f]{64}$/.test(value) && known.has(value.slice(PREFIX.length)),
          'Missing or external media reference');
      }
    }
  }
}

export async function appendPortablePdf(sourceBytes:Uint8Array,manifest:JsonObject,assets:readonly Uint8Array[],digestProvider:Digest):Promise<Uint8Array> {
  insist(manifest!==null && typeof manifest==='object' && !Array.isArray(manifest),'Invalid manifest');
  const source = Uint8Array.from(sourceBytes);
  const meta=inspectClassic(source);
  insist(assets.length<=MAX_RESOURCES,'Too many resources');
  const unique=new Map<string,Uint8Array>();
  let total=0;
  for(const input of assets){
    insist(input.byteLength>0 && input.byteLength<=MAX_ASSET,'Resource size outside budget');
    const bytes=Uint8Array.from(input), digest=await hash(bytes,digestProvider);
    if(!unique.has(digest)){
      total+=bytes.length;
      insist(total<=MAX_ASSETS,'Resource total outside budget');
      unique.set(digest,bytes);
    }
  }
  const raw=JSON.stringify(manifest);
  insist(typeof raw==='string' && !raw.includes('"contentSha256"') && strToU8(raw).byteLength<=MAX_MANIFEST,'Invalid or oversized manifest digest field');
  const copied=JSON.parse(raw) as JsonObject;
  verifyReferences(copied,new Set(unique.keys()));
  const parts:Uint8Array[]=[source];
  let pos=source.length;
  const push=(part:string|Uint8Array)=>{const bytes=typeof part==='string'?strToU8(part):part;parts.push(bytes);pos+=bytes.length;};
  push('\n');
  const table:Resource[]=[], offsets:number[]=[];
  let object=meta.size;
  for(const [sha256,bytes] of unique){
    const offset=pos;
    offsets.push(offset);table.push({sha256,offset,length:bytes.length});
    push(object+++' 0 obj\n<< /Type /EmbeddedFile /PDFAnimadoAsset true /PDFAnimadoHash ('+sha256+') /Length '+bytes.length+' >>\nstream\n');
    push(bytes);push(END);
  }
  const blank=JSON.stringify({schemaVersion:2,manifest:{...copied,contentSha256:''},resources:table});
  insist(strToU8(blank).byteLength+64<=MAX_MANIFEST,'Manifest exceeds budget');
  const digest=await hash(strToU8(blank),digestProvider);
  const compressed=zlibSync(strToU8(blank.replace('"contentSha256":""','"contentSha256":"'+digest+'"')));
  const manifestOffset=pos; offsets.push(pos);
  push(object+' 0 obj\n<< /Type /EmbeddedFile /Subtype /application#2Fpdfanimado+json /PDFAnimadoManifest true /PDFAnimadoVersion (1.0) /PDFAnimadoHash ('+digest+') /Filter /FlateDecode /Length '+compressed.length+' >>\nstream\n');
  push(compressed);push(END);
  const xref=pos;
  push('xref\n'+meta.size+' '+offsets.length+'\n');
  for(const offset of offsets) push(String(offset).padStart(10,'0')+' 00000 n \n');
  push('trailer\n<< /Size '+(object+1)+' /Root '+meta.root+' /Prev '+meta.previous+
    ' /PDFAnimadoObject '+object+' 0 R /PDFAnimadoOffset '+manifestOffset+
    (meta.info?' /Info '+meta.info:'')+(meta.id?' /ID '+meta.id:'')+' >>\nstartxref\n'+xref+'\n%%EOF\n');
  return concat(parts,pos);
}
