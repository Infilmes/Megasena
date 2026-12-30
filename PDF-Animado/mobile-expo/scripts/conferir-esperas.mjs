// Procura chamadas assíncronas soltas (sem await): uma delas fazia a narração perder o fim ao salvar. uso: node scripts/conferir-esperas.mjs
import ts from 'typescript';import path from 'node:path';
const c=ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json',ts.sys.readFile).config,ts.sys,'.');const p=ts.createProgram(c.fileNames,c.options),k=p.getTypeChecker();
for(const f of p.getSourceFiles()){if(f.isDeclarationFile||f.fileName.includes('node_modules')||/test\.tsx?$/.test(f.fileName))continue;
const v=n=>{if(ts.isExpressionStatement(n)&&ts.isCallExpression(n.expression)){const t=k.getTypeAtLocation(n.expression);if(t.getProperty&&t.getProperty('then')){const {line}=f.getLineAndCharacterOfPosition(n.getStart());const s=n.getText().replace(/\s+/g,' ');if(!/\.catch\(|\.finally\(/.test(s))console.log(path.relative('.',f.fileName)+':'+(line+1),s.slice(0,130))}}ts.forEachChild(n,v)};v(f)}
