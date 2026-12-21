// PDF Animado — portable publication reader (offline, read-only).
// Standard ES module. No framework, no network, no PDF JavaScript execution.
// Requires: Blob, TextDecoder/TextEncoder, crypto.subtle (SHA-256), DecompressionStream("deflate").
//
// Default limits (override via options):
//   maxManifestBytes      8 MiB   decompressed manifest JSON (also caps compressed /Length + 64 KiB)
//   maxResourceBytes      64 MiB per resource (WebCrypto hashes a whole buffer: one resource is held in memory while verified)
//   maxTotalResourceBytes 512 MiB sum of declared resource lengths
//   maxResources          4096    number of resource entries
//   maxTailBytes          64 KiB  bytes read from the end to locate startxref/trailer
// The hash is an integrity digest, NOT an authenticated signature: anyone can rewrite PDF + hash.

export const DEFAULT_LIMITS = Object.freeze({
  maxManifestBytes: 8 * 1024 * 1024,
  maxResourceBytes: 64 * 1024 * 1024,
  maxTotalResourceBytes: 512 * 1024 * 1024,
  maxResources: 4096,
  maxTailBytes: 64 * 1024,
});

export const RESOURCE_PREFIX = "pdfanimado-resource:";
const MANIFEST_SUBTYPE = "/application#2Fpdfanimado+json";
const OBJ_END = "\nendstream\nendobj\n";
const HEX64 = /^[0-9a-f]{64}$/;
const MAX_HEADER = 1024;

export class PortablePublicationError extends Error {
  constructor(code, message) {
    super(`${code}: ${message}`);
    this.name = "PortablePublicationError";
    this.code = code;
  }
}
const fail = (code, msg) => { throw new PortablePublicationError(code, msg); };

function latin1(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return s;
}
async function readBytes(source, start, end) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || end > source.size) fail("BAD_OFFSET", "invalid read range");
  const bytes = await source.read(start, end);
  if (!(bytes instanceof Uint8Array) || bytes.length !== end - start) fail("BAD_LENGTH", "short or invalid local read");
  return bytes;
}
function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
function checkCapabilities() {
  if (typeof Blob === "undefined") fail("CAPABILITY", "Blob unavailable");
  if (!globalThis.crypto?.subtle?.digest) fail("CAPABILITY", "WebCrypto SHA-256 unavailable");
  if (typeof DecompressionStream === "undefined") fail("CAPABILITY", "DecompressionStream unavailable");
  if (typeof TextDecoder === "undefined" || typeof TextEncoder === "undefined") fail("CAPABILITY", "TextDecoder/TextEncoder unavailable");
}
async function sha256Hex(bytes) {
  return toHex(await crypto.subtle.digest("SHA-256", bytes));
}
function parseUint(str, what) {
  if (!/^\d{1,15}$/.test(str)) fail("MALFORMED", `invalid ${what}`);
  const n = Number(str);
  if (!Number.isSafeInteger(n)) fail("MALFORMED", `invalid ${what}`);
  return n;
}

// ---- trailer --------------------------------------------------------------
async function locateMarker(pdf, limits) {
  const size = pdf.size;
  const tailStart = Math.max(0, size - limits.maxTailBytes);
  const tail = latin1(await readBytes(pdf, tailStart, size));
  const sx = tail.lastIndexOf("startxref");
  const mentions = tail.includes("PDFAnimado");
  if (sx < 0) {
    if (mentions) fail("BAD_MARKER", "PDFAnimado marker without startxref");
    return null;
  }
  const after = tail.slice(sx);
  const m = /^startxref\r?\n(\d+)\r?\n%%EOF[\r\n\t ]*$/.exec(after);
  if (!m) {
    if (mentions) fail("BAD_MARKER", "malformed startxref/%%EOF");
    return null;
  }
  const startxref = parseUint(m[1], "startxref");
  if (startxref >= size) fail("BAD_MARKER", "startxref beyond file");
  const xrefPrefix = latin1(await readBytes(pdf,startxref,Math.min(size,startxref+5)));
  if (!/^xref\s$/.test(xrefPrefix)) return null;
  // The current xref may be larger than the initial tail. Bound its read separately.
  if (size - startxref > 4 * 1024 * 1024) fail("LIMIT","xref exceeds 4 MiB budget");
  const section = latin1(await readBytes(pdf,startxref,size));
  const trailerMatch = /^xref\s+[0-9fn\s]+trailer\s*(<<[\s\S]*?>>)\s*startxref\s+\d+\s+%%EOF\s*$/.exec(section);
  if (!trailerMatch) fail("BAD_MARKER","invalid current classic xref");
  const tr = tail.lastIndexOf("trailer", sx);
  const dict = trailerMatch[1];
  const hasObj = dict.includes("/PDFAnimadoObject");
  const hasOff = dict.includes("/PDFAnimadoOffset");
  if (!hasObj && !hasOff) {

    return null;
  }
  const om = dict.match(/\/PDFAnimadoObject[ \r\n]+(\d+)[ \r\n]+0[ \r\n]+R(?![\w])/g);
  const fm = dict.match(/\/PDFAnimadoOffset[ \r\n]+(\d+)(?![\w.])/g);
  if (!om || !fm || om.length !== 1 || fm.length !== 1) fail("BAD_MARKER", "PDFAnimadoObject/Offset malformed or ambiguous");
  const previous = /\/Prev\s+(\d+)\b/.exec(dict);
  if (!previous || Number(previous[1]) >= startxref) fail("BAD_MARKER", "invalid /Prev");
  const objNum = parseUint(/(\d+)/.exec(om[0].slice(17))[1], "object number");
  const offset = parseUint(/(\d+)/.exec(fm[0].slice(17))[1], "offset");
  if (startxref >= size) fail("BAD_MARKER", "startxref beyond file");
  const xrefHead = latin1(await readBytes(pdf, startxref, Math.min(size, startxref + 4)));
  if (xrefHead !== "xref") fail("BAD_MARKER", "startxref does not point at classic xref");
  if (offset >= startxref) fail("BAD_MARKER", "manifest offset not before xref");
  const lines = section.slice(0,section.indexOf("trailer")).trim().split(/\r?\n/);
  let found=false;
  for(let i=1;i<lines.length;){
    const line=lines[i++].trim(); if(!line)continue;
    const header=/^(\d+)\s+(\d+)$/.exec(line);
    if(!header)fail("BAD_MARKER","invalid xref subsection");
    const first=Number(header[1]), count=Number(header[2]);
    if(!Number.isSafeInteger(first)||!Number.isSafeInteger(count)||count>lines.length-i)fail("BAD_MARKER","invalid xref count");
    for(let j=0;j<count;j++){
      const entry=/^(\d{10})\s+(\d{5})\s+([fn])$/.exec(lines[i++].trim());
      if(!entry)fail("BAD_MARKER","invalid xref entry");
      if(first+j===objNum && entry[3]==="n" && entry[2]==="00000" && Number(entry[1])===offset)found=true;
    }
  }
  if(!found)fail("BAD_OBJECT","manifest missing from current xref");
  return { objNum, offset, startxref };
}

// ---- object header -------------------------------------------------------
async function readObjectHeader(pdf, offset, objNum, limitEnd) {
  const head = latin1(await readBytes(pdf, offset, Math.min(limitEnd, offset + MAX_HEADER)));
  const prefix = `${objNum} 0 obj\n<<`;
  if (!head.startsWith(prefix)) fail("BAD_OBJECT", `object ${objNum} not found at offset ${offset}`);
  const endDict = head.indexOf(">>\nstream\n");
  if (endDict < 0) fail("BAD_OBJECT", "object dictionary not terminated");
  return { dict: head.slice(prefix.length, endDict), dataStart: offset + endDict + 10 };
}
function parseDict(dict, expected) {
  // exact-order, exact-key dictionary: tokens separated by single spaces
  const tokens = dict.trim().split(" ");
  const out = {};
  let i = 0;
  for (const [key, kind, value] of expected) {
    if (tokens[i++] !== key) fail("BAD_OBJECT", `expected ${key}`);
    const tok = tokens[i++];
    if (tok === undefined) fail("BAD_OBJECT", `missing value for ${key}`);
    if (kind === "lit") { if (tok !== value) fail("BAD_OBJECT", `bad ${key}`); }
    else if (kind === "hash") {
      const h = /^\(([0-9a-f]{64})\)$/.exec(tok);
      if (!h) fail("BAD_HASH", `bad ${key}`);
      out[key] = h[1];
    } else if (kind === "int") out[key] = parseUint(tok, key);
  }
  if (i !== tokens.length) fail("BAD_OBJECT", "unexpected dictionary entries");
  return out;
}
async function checkObjectEnd(pdf, at) {
  const t = latin1(await readBytes(pdf, at, at + OBJ_END.length));
  if (t !== OBJ_END) fail("BAD_LENGTH", "stream /Length does not end at endstream/endobj");
}

// ---- manifest --------------------------------------------------------------
async function inflateLimited(blob, max) {
  const reader = blob.stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => {});
        fail("LIMIT", `manifest exceeds ${max} bytes decompressed`);
      }
      chunks.push(value);
    }
  } catch (e) {
    if (e instanceof PortablePublicationError) throw e;
    fail("BAD_COMPRESSION", "invalid zlib stream");
  }
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.byteLength; }
  return out;
}

function countKey(node, key) {
  if (Array.isArray(node)) return node.reduce((n, v) => n + countKey(v, key), 0);
  if (node && typeof node === "object")
    return Object.keys(node).reduce((n, k) => n + (k === key ? 1 : 0) + countKey(node[k], key), 0);
  return 0;
}

async function verifyDigest(bytes, text, parsed, dictHash, runtime) {
  const KEY = '"contentSha256"';
  const first = text.indexOf(KEY);
  if (first < 0 || text.indexOf(KEY, first + 1) >= 0) fail("BAD_HASH", "contentSha256 must appear exactly once");
  if (countKey(parsed, "contentSha256") !== 1) fail("BAD_HASH", "ambiguous contentSha256");
  let i = first + KEY.length;
  while (" \t\r\n".includes(text[i])) i++;
  if (text[i++] !== ":") fail("BAD_HASH", "malformed contentSha256");
  while (" \t\r\n".includes(text[i])) i++;
  if (text[i++] !== '"') fail("BAD_HASH", "contentSha256 must be a string");
  const hex = text.slice(i, i + 64);
  if (!HEX64.test(hex) || text[i + 64] !== '"') fail("BAD_HASH", "contentSha256 must be 64 lowercase hex");
  const declared = parsed.schemaVersion === 2 ? parsed.manifest?.contentSha256 : parsed.contentSha256;
  if (declared !== hex) fail("BAD_HASH", "contentSha256 not at expected location");
  // characters before index i are mapped to UTF-8 byte offset without reserializing
  const bytePos = runtime.encodeUTF8(text.slice(0, i)).length;
  const blanked = new Uint8Array(bytes.length - 64);
  blanked.set(bytes.subarray(0, bytePos), 0);
  blanked.set(bytes.subarray(bytePos + 64), bytePos);
  const computed = await runtime.sha256(blanked);
  if (computed !== hex || dictHash !== hex) fail("HASH_MISMATCH", "manifest digest mismatch (tampered or corrupt)");
  return hex;
}

// ---- references -------------------------------------------------------------
const PATH_FIELDS = [
  // [getter of collection, field, required]
  [(m) => m.timeline?.layers, "imagePath", false],
  [(m) => m.timeline?.media, "localPath", true],
  [(m) => m.illustrations, "localImagePath", true],
  [(m) => m.illustrations, "depthMapPath", false],
  [(m) => m.spatialObjects, "localSourcePath", false],
  [(m) => m.narrations, "sampleWavPath", false],
  [(m) => m.audioTracks, "localAudioPath", true],
  [(m) => m.videoClips, "localVideoPath", true],
];
export function parseReference(ref) {
  if (typeof ref !== "string" || !ref.startsWith(RESOURCE_PREFIX)) fail("BAD_REFERENCE", "not a pdfanimado-resource reference (external paths and URLs are rejected)");
  const h = ref.slice(RESOURCE_PREFIX.length);
  if (!HEX64.test(h)) fail("BAD_REFERENCE", "invalid resource hash");
  return h;
}
function collectReferences(manifest, known) {
  const refs = new Set();
  for (const [get, field, required] of PATH_FIELDS) {
    const coll = get(manifest);
    if (coll === undefined || coll === null) continue;
    if (!Array.isArray(coll)) fail("BAD_MANIFEST", `collection for ${field} must be an array`);
    for (const item of coll) {
      if (!item || typeof item !== "object") fail("BAD_MANIFEST", `invalid entry for ${field}`);
      const v = item[field];
      if (v === undefined || v === null || v === "") {
        if (required || (field === "imagePath" && item.kind === "IMAGE")) fail("BAD_MANIFEST", `missing ${field}`);
        continue;
      }
      const h = parseReference(v);
      if (!known.has(h)) fail("MISSING_RESOURCE", `resource ${h} not in resource table`);
      refs.add(h);
    }
  }
  return refs;
}

// ---- MIME sniffing ---------------------------------------------------------
const OBJ_LINE = /^(?:\s*|#.*|(?:v|vt|vn|vp|f|l|p|o|g|s|usemtl|mtllib)(?:\s.*)?)$/;
export function sniffMime(bytes, decodeUTF8 = b => new TextDecoder("utf-8", { fatal: true }).decode(b)) {
  const b = bytes;
  const at = (i, s) => s.split("").every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b.length >= 8 && b[0] === 0x89 && at(1, "PNG\r\n\x1a\n")) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (b.length >= 12 && at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
  if (b.length >= 3 && at(0, "ID3")) return "audio/mpeg";
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (b.length >= 12 && at(4, "ftyp")) return "video/mp4";
  // Wavefront OBJ: valid UTF-8 text, every line an OBJ statement. Delivered as inert text/plain.
  let text;
  try { text = decodeUTF8(b); } catch { return null; }
  if (/[\x00-\x08\x0e-\x1f<]/.test(text)) return null; // no binary, no markup (HTML/SVG)
  // Only the bounded, image-bound depth map schema is accepted as JSON.
  if (b.length <= 65536 && text.trimStart().startsWith("{")) {
    try {
      const d = JSON.parse(text);
      if (d && Object.keys(d).sort().join(",") === "columns,imageSha256,modelSha256,origin,rows,samples" &&
          d.columns === 72 && d.rows === 128 && d.origin === "neural" &&
          HEX64.test(d.imageSha256) && d.modelSha256 === "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d" &&
          typeof d.samples === "string" && /^[A-Za-z0-9+/]+$/.test(d.samples) && d.samples.length === 12288) {
        const samples = atob(d.samples);
        let lo=255,hi=0;
        for (let i=0;i<samples.length;i++) { const value=samples.charCodeAt(i); lo=Math.min(lo,value);hi=Math.max(hi,value); }
        if(samples.length===9216&&hi-lo>=8) return "application/vnd.pdfanimado.depth+json";
      }
    } catch {}
    return null;
  }
  const lines = text.split(/\r?\n/);
  if (!lines.some((l) => /^(v|f)\s/.test(l))) return null;
  return lines.every((l) => OBJ_LINE.test(l)) ? "text/plain;charset=utf-8" : null;
}

// ---- public API -------------------------------------------------------------
/**
 * @param {Blob} pdf
 * @param {{maxManifestBytes?:number,maxResourceBytes?:number,maxTotalResourceBytes?:number,maxResources?:number,maxTailBytes?:number}} [options]
 * @returns {Promise<null | {version:1|2, manifest:object, contentSha256:string, resourceHashes:string[], readResource(reference:string):Promise<Blob>}>}
 * null = conventional PDF without PDF Animado marker. Throws PortablePublicationError otherwise on any problem.
 * readResource returns a verified Blob (MIME from bytes). It never creates object URLs; callers that
 * call URL.createObjectURL must revoke it themselves.
 */
export async function openPortablePublication(pdf, options = {}) {
  checkCapabilities();
  if (!(pdf instanceof Blob)) fail("BAD_INPUT", "pdf must be a Blob");
  const source = { size: pdf.size, read: async (start, end) => new Uint8Array(await pdf.slice(start, end).arrayBuffer()) };
  const runtime = {
    sha256: sha256Hex,
    inflate: (bytes, max) => inflateLimited(new Blob([bytes]), max),
    encodeUTF8: value => new TextEncoder().encode(value),
    decodeUTF8: bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  };
  const publication = await openPortablePublicationSource(source, runtime, options);
  if (!publication) return null;
  return { ...publication, async readResource(reference) {
    const resource = await publication.readResource(reference);
    return new Blob([resource.bytes], { type: resource.mime });
  }};
}

/** Shared byte-range core: no DOM, Blob or WebCrypto dependency. Runtime supplied by host. */
export async function openPortablePublicationSource(pdf, runtime, options = {}) {
  if (!pdf || !Number.isSafeInteger(pdf.size) || pdf.size < 5 || typeof pdf.read !== "function") fail("BAD_INPUT", "invalid local byte source");
  for (const method of ["sha256", "inflate", "encodeUTF8", "decodeUTF8"])
    if (typeof runtime?.[method] !== "function") fail("CAPABILITY", "missing runtime " + method);
  const limits = { ...DEFAULT_LIMITS, ...options };
  for (const k of Object.keys(DEFAULT_LIMITS))
    if (!Number.isSafeInteger(limits[k]) || limits[k] <= 0) fail("BAD_INPUT", `invalid option ${k}`);

  const head = latin1(await readBytes(pdf, 0, 5));
  if (head !== "%PDF-") fail("NOT_PDF", "missing %PDF- header");

  const marker = await locateMarker(pdf, limits);
  if (!marker) return null;
  const { objNum, offset, startxref } = marker;

  const { dict, dataStart } = await readObjectHeader(pdf, offset, objNum, startxref);
  const d = parseDict(dict, [
    ["/Type", "lit", "/EmbeddedFile"],
    ["/Subtype", "lit", MANIFEST_SUBTYPE],
    ["/PDFAnimadoManifest", "lit", "true"],
    ["/PDFAnimadoVersion", "lit", "(1.0)"],
    ["/PDFAnimadoHash", "hash"],
    ["/Filter", "lit", "/FlateDecode"],
    ["/Length", "int"],
  ]);
  const L = d["/Length"];
  if (L <= 0 || L > limits.maxManifestBytes + 65536) fail("LIMIT", "manifest stream length out of bounds");
  if (dataStart + L + OBJ_END.length > startxref) fail("BAD_LENGTH", "manifest object overruns xref");
  await checkObjectEnd(pdf, dataStart + L);

  const packed = await readBytes(pdf, dataStart, dataStart + L);
  const bytes = await runtime.inflate(packed, limits.maxManifestBytes);
  if (!(bytes instanceof Uint8Array) || bytes.length > limits.maxManifestBytes) fail("LIMIT", "invalid decompression result");
  let text, parsed;
  try { text = runtime.decodeUTF8(bytes); } catch { fail("BAD_MANIFEST", "manifest is not UTF-8"); }
  if (text.charCodeAt(0) === 0xfeff) fail("BAD_MANIFEST", "BOM not allowed");
  try { parsed = JSON.parse(text); } catch { fail("BAD_MANIFEST", "manifest is not JSON"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail("BAD_MANIFEST", "manifest must be an object");

  const contentSha256 = await verifyDigest(bytes, text, parsed, d["/PDFAnimadoHash"], runtime);

  const v2 = parsed.schemaVersion === 2;
  if (parsed.schemaVersion !== undefined && !v2) fail("UNSUPPORTED", "unknown schemaVersion");
  const manifest = v2 ? parsed.manifest : parsed;
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) fail("BAD_MANIFEST", "missing manifest");
  const rawResources = v2 ? parsed.resources ?? [] : [];
  if (!Array.isArray(rawResources)) fail("BAD_MANIFEST", "resources must be an array");
  if (rawResources.length > limits.maxResources) fail("LIMIT", "too many resources");

  const table = new Map();
  let total = 0;
  for (const r of rawResources) {
    if (!r || typeof r !== "object") fail("BAD_MANIFEST", "invalid resource entry");
    if (typeof r.sha256 !== "string" || !HEX64.test(r.sha256)) fail("BAD_HASH", "invalid resource sha256");
    if (!Number.isSafeInteger(r.offset) || r.offset <= 0) fail("BAD_OFFSET", "invalid resource offset");
    if (!Number.isSafeInteger(r.length) || r.length <= 0) fail("BAD_LENGTH", "invalid resource length");
    if (r.length > limits.maxResourceBytes) fail("LIMIT", "resource exceeds maxResourceBytes");
    if (table.has(r.sha256)) fail("DUPLICATE", "duplicate resource hash");
    total += r.length;
    if (total > limits.maxTotalResourceBytes) fail("LIMIT", "resources exceed maxTotalResourceBytes");
    table.set(r.sha256, { sha256: r.sha256, offset: r.offset, length: r.length });
  }
  // validate every resource object header, compute spans, check overlap and bounds
  let n = 0;
  for (const res of table.values()) {
    if (res.offset >= offset) fail("BAD_OFFSET", "resource offset beyond manifest");
    const hdr = latin1(await readBytes(pdf, res.offset, Math.min(offset, res.offset + MAX_HEADER)));
    const sp = hdr.indexOf(" 0 obj\n<<");
    if (sp <= 0 || !/^\d{1,10}$/.test(hdr.slice(0, sp))) fail("BAD_OBJECT", "resource object header not at offset");
    const { dict: rd, dataStart: rs } = await readObjectHeader(pdf, res.offset, hdr.slice(0, sp), offset);
    const rdd = parseDict(rd, [
      ["/Type", "lit", "/EmbeddedFile"],
      ["/PDFAnimadoAsset", "lit", "true"],
      ["/PDFAnimadoHash", "hash"],
      ["/Length", "int"],
    ]);
    if (rdd["/PDFAnimadoHash"] !== res.sha256) fail("HASH_MISMATCH", "resource object hash differs from table");
    if (rdd["/Length"] !== res.length) fail("BAD_LENGTH", "resource object length differs from table");
    res.dataStart = rs;
    res.end = rs + res.length + OBJ_END.length;
    if (res.end > offset) fail("BAD_OFFSET", "resource overruns manifest");
    await checkObjectEnd(pdf, rs + res.length);
    if (++n > limits.maxResources) break;
  }
  const spans = [...table.values()].sort((a, b) => a.offset - b.offset);
  for (let i = 1; i < spans.length; i++)
    if (spans[i].offset < spans[i - 1].end) fail("OVERLAP", "resource objects overlap");

  collectReferences(manifest, table);

  // Keep only locations, not a cache of entire media files.
  return {
    version: v2 ? 2 : 1,
    manifest,
    contentSha256,
    resourceHashes: [...table.keys()],
    async readResource(reference) {
      const h = parseReference(reference);
      const res = table.get(h);
      if (!res) fail("MISSING_RESOURCE", "unknown resource");

      const data = await readBytes(pdf, res.dataStart, res.dataStart + res.length);
      if (data.length !== res.length) fail("BAD_LENGTH", "truncated resource");
      if ((await runtime.sha256(data)) !== h) fail("HASH_MISMATCH", "resource bytes tampered");
      const mime = sniffMime(data, runtime.decodeUTF8);
      if (!mime) fail("UNSUPPORTED_MEDIA", "resource type not in allowlist");
      return { bytes: data, mime };
    },
  };
}