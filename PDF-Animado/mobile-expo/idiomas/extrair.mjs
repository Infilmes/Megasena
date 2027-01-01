// Junta todos os textos em português que podem aparecer na tela: node idiomas/extrair.mjs  -> idiomas/textos.json
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const FORA=/(movimentoIngles|comandosCamera|variedadeHumana|corpoHumano|classeSocial|tiposDeMaoERosto|traducaoPt|\.test\.ts|creatorLegalData|Telao|telao|idiomaTela|idiomaEscolha|idioma\.ts|zimagePipeline|nativePortableWriter)/;
const vistos=new Set(),fila=['App.tsx'];
while(fila.length){const f=fila.pop();if(vistos.has(f)||FORA.test(f))continue;vistos.add(f);
 for(const m of fs.readFileSync(f,'utf8').matchAll(/(?:from|import|require\()\s*['"](\.[^'"]+)['"]/g)){const b=path.join(path.dirname(f),m[1]);for(const e of ['','.tsx','.ts'])if(/\.tsx?$/.test(b+e)&&fs.existsSync(b+e)&&!b.startsWith('..')){fila.push(b+e);break}}}
const COMUNS=/(^|[\s"(])(de|da|do|das|dos|para|com|em|um|uma|no|na|nos|nas|ao|os|as|que|não|sem|por|seu|sua|este|esta|foi|é|ou|mais|até|o|a|e)(?=$|[\s,.;:!?)"])/i;
const acento=/[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/;
const tecnico=t=>/^[a-z0-9_./:#%@+-]+$/.test(t)||/^[a-z]+([A-Z][a-z]+)+$/.test(t)||/(rgba?\(|gradient|^M[\d ]|https?:|\\\\|=>|\{\{|<\/|^image\/|^video\/|^audio\/)/.test(t);
const serve=t=>{t=t.trim();if(t.length<2||!/[a-zà-ú]{2}/i.test(t)||tecnico(t))return false;return acento.test(t)||COMUNS.test(t)||/^[A-ZÀ-Ú][a-zà-ú]+/.test(t)};
const servePedaco=t=>{t=t.trim();return serve(t)||(/^[a-zà-ú]+( [a-zà-ú]+)*$/.test(t)&&t.length>3&&(acento.test(t)||/ /.test(t)))};
const exatos=new Map(),modelos=new Map();const por=(m,t,f)=>{const k=t.replace(/\u200b/g,'').trim();if(!m.has(k))m.set(k,f)};
const SK=ts.SyntaxKind;
for(const f of [...vistos].sort()){
 const js=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:99,module:99}}).outputText;const sf=ts.createSourceFile(f+'.js',js,99,true,ts.ScriptKind.JS);
 const temTexto=n=>ts.isStringLiteralLike(n)||ts.isTemplateExpression(n)||(ts.isParenthesizedExpression(n)&&temTexto(n.expression))||(ts.isBinaryExpression(n)&&n.operatorToken.kind===SK.PlusToken&&(temTexto(n.left)||temTexto(n.right)));
 const partes=n=>{if(ts.isParenthesizedExpression(n))return partes(n.expression);if(ts.isBinaryExpression(n)&&n.operatorToken.kind===SK.PlusToken)return !temTexto(n)?[null]: [...partes(n.left),...partes(n.right)];if(ts.isStringLiteralLike(n))return [n.text];if(ts.isNumericLiteral(n))return [n.text];
  if(ts.isTemplateExpression(n))return [n.head.text,...n.templateSpans.flatMap(s=>[...partes(s.expression),s.literal.text])];
  if(ts.isConditionalExpression(n)&&temTexto(n.whenTrue)&&temTexto(n.whenFalse))return [{alt:[partes(n.whenTrue),partes(n.whenFalse)]}];return [null]};
 const molde=ps=>{let i=0,s='',ant=false;for(const p of ps){if(p===null){if(!ant)s+='{'+(i++)+'}';ant=true}else{if(p!=='')ant=false;s+=p}}return {s,i}};
 const abrir=ps=>{let l=[[]];for(const p of ps){if(p&&p.alt&&l.length<8)l=l.flatMap(a=>p.alt.flatMap(q=>abrir(q).map(b=>[...a,...b])));else l.forEach(a=>a.push(p&&p.alt?null:p))}return l};
 const olhar=ps=>{if(ps.some(p=>p&&p.alt)){abrir(ps).forEach(olhar);return}if(!ps.some(p=>p!==null&&/[a-zà-ú]{2}/i.test(p)))return;const {s,i}=molde(ps);const so=s.replace(/\{\d+\}/g,' ').trim();if(tecnico(so.replace(/\s+/g,'')))if(!/ /.test(so))return;if(i===0){if(serve(s))por(exatos,s,f)}else if(servePedaco(so)||serve(so))por(modelos,s,f)};
 const v=n=>{
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))return;
  if(ts.isCallExpression(n)&&/^require$/.test(n.expression.getText(sf)))return;
  if(ts.isPropertyAssignment(n)){const k=n.name.getText(sf);if(/^(testID|id|style|icone|key|kind|type|name:|fontFamily|color|backgroundColor|accessibilityRole)$/.test(k)&&k!=='name'){ts.forEachChild(n.initializer,v);return}
   if(k==='children'&&ts.isArrayLiteralExpression(n.initializer)){const el=n.initializer.elements;const temElemento=el.some(x=>/\b_?jsxs?\(/.test(x.getText(sf)));if(!temElemento&&el.some(x=>ts.isStringLiteralLike(x)))olhar(el.flatMap(partes))}}
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===SK.PlusToken&&!(ts.isBinaryExpression(n.parent)&&n.parent.operatorToken.kind===SK.PlusToken)){olhar(partes(n));const des=x=>{if(ts.isParenthesizedExpression(x))return des(x.expression);if(ts.isBinaryExpression(x)&&x.operatorToken.kind===SK.PlusToken){des(x.left);des(x.right)}else if(!ts.isStringLiteralLike(x))v(x)};des(n);return}
  if(ts.isTemplateExpression(n)){olhar(partes(n));n.templateSpans.forEach(s=>v(s.expression));return}
  if(ts.isStringLiteralLike(n)){const c=n.parent;const curto=ts.isConditionalExpression(c)||ts.isArrayLiteralExpression(c)||ts.isPropertyAssignment(c)||ts.isBinaryExpression(c);if(serve(n.text)||(curto&&servePedaco(n.text)))por(exatos,n.text,f);return}
  ts.forEachChild(n,v)};
 v(sf)}
const saida={exatos:[...exatos.keys()].sort((a,b)=>exatos.get(a).localeCompare(exatos.get(b))),modelos:[...modelos.keys()].sort((a,b)=>modelos.get(a).localeCompare(modelos.get(b)))};
fs.writeFileSync('idiomas/textos.json',JSON.stringify(saida,null,1)+'\n');fs.writeFileSync('/tmp/origem.json',JSON.stringify({e:[...exatos],m:[...modelos]}));
console.log('telas/módulos',vistos.size,'exatos',saida.exatos.length,'modelos',saida.modelos.length,'letras',[...saida.exatos,...saida.modelos].join('').length);
