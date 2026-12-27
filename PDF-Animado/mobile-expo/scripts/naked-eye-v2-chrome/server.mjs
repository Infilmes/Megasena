// Servidor local das provas no Chrome sem tela: serve os módulos (TypeScript com tipos removidos pelo próprio Node),
// o three do node_modules e recebe os quadros renderizados (POST /save). Sem rede externa.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {stripTypeScriptTypes} from 'node:module';
const here=path.dirname(new URL(import.meta.url).pathname),app=path.resolve(here,'../..'),pkg=path.resolve(app,'../packages'),out=process.argv[2]??path.resolve(here,'saida');
fs.mkdirSync(out,{recursive:true});
const mods={'/m/nakedEyeV2Scene.mjs':app+'/nakedEyeV2Scene.ts','/m/nakedEyeV2.mjs':app+'/nakedEyeV2.ts','/m/nakedEyeRig.mjs':app+'/nakedEyeRig.ts','/m/nakedEyeCenaTeste.mjs':app+'/nakedEyeCenaTeste.ts','/m/nakedEyeMath.mjs':pkg+'/visual-engine/src/nakedEyeMath.ts','/m/presentation.mjs':pkg+'/visual-engine/src/presentation.ts','/m/legado.mjs':here+'/legado.ts'};
const fix=(s)=>s.replace(/from '\.\.\/packages\/visual-engine\/src\/([A-Za-z]+)\.ts'/g,"from './$1.mjs'").replace(/from '\.\/([A-Za-z0-9]+)\.ts'/g,"from './$1.mjs'").replace(/from '\.\.\/\.\.\/\.\.\/packages\/visual-engine\/src\/([A-Za-z]+)\.ts'/g,"from './$1.mjs'").replace(/from '\.\.\/\.\.\/([A-Za-z0-9]+)\.ts'/g,"from './$1.mjs'");
http.createServer((req,res)=>{const u=new URL(req.url,'http://x');
 if(req.method==='POST'&&u.pathname==='/save'){const b=[];req.on('data',c=>b.push(c));req.on('end',()=>{const name=path.basename(u.searchParams.get('name'));const body=Buffer.concat(b);
  if(name.endsWith('.json'))fs.writeFileSync(path.join(out,name),body);else fs.writeFileSync(path.join(out,name),Buffer.from(body.toString().replace(/^data:image\/png;base64,/,''),'base64'));
  res.end('ok');if(name==='fim.json'){console.log('FIM');setTimeout(()=>process.exit(0),200)}});return}
 let file=null,type='text/javascript';
 if(mods[u.pathname])return res.writeHead(200,{'content-type':type}).end(fix(stripTypeScriptTypes(fs.readFileSync(mods[u.pathname],'utf8'))));
 if(u.pathname.startsWith('/three/'))file=path.join(app,'node_modules/three/build',path.basename(u.pathname));
 else if(u.pathname==='/'||u.pathname==='/index.html'){file=path.join(here,'index.html');type='text/html'}
 else if(u.pathname.startsWith('/entrada/')&&process.env.ENTRADA){file=path.join(process.env.ENTRADA,path.basename(u.pathname));type='application/octet-stream'}
 if(!file||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':type}).end(fs.readFileSync(file));
}).listen(Number(process.env.PORTA??8766),'127.0.0.1',()=>console.log('pronto'));
