// Junta traduções novas ao dicionário: node idiomas/juntar.mjs lote.json saida.json ...  (lote = [[n,arquivo,texto]], saida = {n:texto})
import fs from 'node:fs';const d=JSON.parse(fs.readFileSync('idiomas/en.json')),c=JSON.parse(fs.readFileSync('idiomas/textos.json')),M=new Map(d.modelos);const ex=new Set(c.exatos),mo=new Set(c.modelos);
for(let i=2;i<process.argv.length;i+=2){const l=JSON.parse(fs.readFileSync(process.argv[i])),s=JSON.parse(fs.readFileSync(process.argv[i+1]));for(const [n,,t] of l){const v=s[n];if(!v)continue;if(ex.has(t))d.exatos[t]=v;if(mo.has(t))M.set(t,v)}}
for(const k of Object.keys(d.exatos))if(!ex.has(k))delete d.exatos[k];d.modelos=[...M].filter(([k])=>mo.has(k));fs.writeFileSync('idiomas/en.json',JSON.stringify(d,null,0).replace(/","/g,'",\n"')+'\n');
const falta=[...c.exatos.filter(k=>!d.exatos[k]).map(k=>[k]),...c.modelos.filter(k=>!M.get(k)).map(k=>[k])].flat();console.log('faltam',falta.length,falta.slice(0,30));
