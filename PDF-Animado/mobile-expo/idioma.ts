// Idioma do app: português do Brasil (original) ou inglês. Lógica pura, sem internet.
// Os textos ficam em português no código; em inglês, a troca acontece ao desenhar (idiomaTela.ts).
// Só troca frase inteira que esteja no dicionário ou siga um modelo ("Página {0} de {1}"): o que a pessoa escreve não muda.
export type Idioma='pt'|'en';
export type Dicionario={exatos:Record<string,string>;modelos:readonly (readonly [string,string])[]};
const escapar=(t:string)=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
type Modelo={re:RegExp;ordem:number[];para:string;peso:number};
const letras=(t:string)=>t.replace(/\{\d+\}/g,'').replace(/[^a-zà-ú]/gi,'').length;
function compilar([de,para]:readonly [string,string]):Modelo{
 const ordem:number[]=[],n=letras(de);
 // Modelo com pouca letra fixa ("{0} de {1}") só vale para números, para não mexer em nome dado pela pessoa.
 const lacuna=n<5?'(\\d[\\d.,:%]*)':'([\\s\\S]+?)';
 const re=new RegExp('^'+de.split(/(\{\d+\})/).map(x=>{const m=/^\{(\d+)\}$/.exec(x);if(m){ordem.push(Number(m[1]));return lacuna}return escapar(x)}).join('')+'$');
 return {re,ordem,para,peso:n}}
export function criarTradutor(d:Dicionario){
 const modelos=d.modelos.map(compilar).sort((a,b)=>b.peso-a.peso),cache=new Map<string,string>(),corridos=new Map(Object.keys(d.exatos).filter(k=>k.includes('\n')).map(k=>[k.replace(/\n/g,' '),d.exatos[k].replace(/\n/g,' ')])),tem=(k:string)=>Object.prototype.hasOwnProperty.call(d.exatos,k);
 function tr(texto:string,nivel=0):string{
  const limpo=texto.replace(/\u200b/g,'');const guardado=cache.get(limpo);if(guardado!==undefined)return guardado;
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(limpo)!,miolo=m[2];let r=miolo;
  if(miolo&&(/[a-zà-ú]/i.test(miolo)||/^\d+,\d+ ?×$/.test(miolo))){
   if(tem(miolo))r=d.exatos[miolo];
   else if(corridos.has(miolo))r=corridos.get(miolo)!;
   else if(miolo.length<600)for(const x of modelos){const g=x.re.exec(miolo);if(g){r=x.para.replace(/\{(\d+)\}/g,(_,n)=>{const i=x.ordem.indexOf(Number(n)),v=i<0?'':g[i+1];return nivel<3?tr(v,nivel+1):v});break}}
   // "Ocultar Páginas", "✓ Capítulo 1", "Capa ✓": palavra fixa em volta de um texto traduzível.
   if(r===miolo){const f=/^(Ocultar |Mostrar |✓ |\d{1,2}\.? |🎙 |● |\+ )([\s\S]+)$/.exec(miolo),q=/^([\s\S]+?)( ✓|,? selecionad[oa])$/.exec(miolo);if(f)r=(({'Ocultar ':'Hide ','Mostrar ':'Show ','✓ ':'✓ '} as Record<string,string>)[f[1]]??f[1])+tr(f[2],nivel+1);else if(q)r=tr(q[1],nivel+1)+q[2].replace(/selecionad[oa]/,'selected');else if(/^\d+,\d+ linhas?$/.test(miolo))r=miolo.replace(',','.').replace('linha','line');else if(/^(R\$ ?)?\d+,\d+ ?[x×s%]?$/.test(miolo))r=miolo.replace(',','.')}
   // "Fonte: Câmera frontal", "Página · Áudio": rótulo conhecido na frente, traduz cada parte.
   if(r===miolo&&miolo.length<200)for(const sep of [': ',' · ']){const i=miolo.indexOf(sep);if(i>0&&(tem(miolo.slice(0,i))||tem(miolo.slice(i+sep.length))||sep===' · '&&nivel<2&&tr(miolo.slice(i+3),nivel+1)!==miolo.slice(i+3))){r=tr(miolo.slice(0,i),nivel+1)+sep+tr(miolo.slice(i+sep.length),nivel+1);break}}}
  const saida=r===miolo?texto:m[1]+r+m[3];if(cache.size>4000)cache.clear();cache.set(limpo,saida);return saida}
 return (t:string)=>tr(t)}
export const idiomaDoAparelho=(local:string|undefined|null):Idioma=>/^pt\b/i.test(local??'')||!local?'pt':'en';
export const lerEscolha=(json:string|null|undefined):Idioma|null=>{try{const v=JSON.parse(json??'')?.idioma;return v==='pt'||v==='en'?v:null}catch{return null}};
