// Biblioteca do Leitor: lista dos PDFs abertos neste aparelho, com capa e última página lida.
// Lógica pura (sem React Native) para poder ser testada com node --test.
export type LivroBiblioteca={id:string;titulo:string;arquivo:string;capa:string|null;paginas:number;ultimaPagina:number;abertoEm:string};
export const LIMITE_BIBLIOTECA=60;
const ID=/^[a-f0-9]{64}$/;
function valido(x:unknown):x is LivroBiblioteca{
 const v=x as LivroBiblioteca;
 return !!v&&typeof v==='object'&&ID.test(v.id)&&typeof v.titulo==='string'&&v.titulo.trim().length>0&&v.titulo.length<=300
  &&typeof v.arquivo==='string'&&v.arquivo.startsWith('file:///')&&(v.capa===null||(typeof v.capa==='string'&&v.capa.startsWith('file:///')))
  &&Number.isSafeInteger(v.paginas)&&v.paginas>=1&&v.paginas<=100000&&Number.isSafeInteger(v.ultimaPagina)&&v.ultimaPagina>=0&&v.ultimaPagina<v.paginas
  &&typeof v.abertoEm==='string'&&!Number.isNaN(Date.parse(v.abertoEm));
}
/** Lê o arquivo guardado; itens estragados são ignorados, nunca derrubam a lista inteira. */
export function lerBiblioteca(json:string|null|undefined):LivroBiblioteca[]{
 if(!json)return [];
 let raw:unknown;try{raw=JSON.parse(json)}catch{return []}
 const itens=Array.isArray(raw)?raw:(raw as {livros?:unknown})?.livros;
 if(!Array.isArray(itens))return [];
 const vistos=new Set<string>(),saida:LivroBiblioteca[]=[];
 for(const x of itens)if(valido(x)&&!vistos.has(x.id)){vistos.add(x.id);saida.push({...x})}
 return ordenar(saida).slice(0,LIMITE_BIBLIOTECA);
}
export function gravarBiblioteca(lista:readonly LivroBiblioteca[]):string{return JSON.stringify({versao:1,livros:lista})}
export function ordenar(lista:readonly LivroBiblioteca[]):LivroBiblioteca[]{return [...lista].sort((a,b)=>Date.parse(b.abertoEm)-Date.parse(a.abertoEm)||a.titulo.localeCompare(b.titulo,'pt-BR'))}
/** Nome do arquivo vira título legível: sem pasta, sem .pdf, com espaços. */
export function tituloDoArquivo(uriOuNome:string):string{
 let nome=uriOuNome.split(/[\\/]/).pop()??'';
 try{nome=decodeURIComponent(nome)}catch{/* mantém como veio */}
 nome=nome.replace(/\.pdf$/i,'').replace(/[_]+/g,' ').replace(/\s+/g,' ').trim();
 return (nome||'PDF sem nome').slice(0,300);
}
/** Coloca (ou atualiza) o livro no topo. Mantém a última página já lida, a não ser que outra seja informada. */
export function registrarLivro(lista:readonly LivroBiblioteca[],novo:Omit<LivroBiblioteca,'ultimaPagina'|'abertoEm'>&{ultimaPagina?:number},agora:Date):LivroBiblioteca[]{
 const antigo=lista.find(x=>x.id===novo.id);
 const ultima=novo.ultimaPagina??(antigo&&antigo.paginas===novo.paginas?antigo.ultimaPagina:0);
 const item:LivroBiblioteca={id:novo.id,titulo:novo.titulo,arquivo:novo.arquivo,capa:novo.capa??antigo?.capa??null,paginas:novo.paginas,ultimaPagina:Math.min(Math.max(0,ultima),novo.paginas-1),abertoEm:agora.toISOString()};
 if(!valido(item))throw Error('Livro inválido para a biblioteca.');
 return [item,...lista.filter(x=>x.id!==novo.id)].slice(0,LIMITE_BIBLIOTECA);
}
export function atualizarPagina(lista:readonly LivroBiblioteca[],id:string,pagina:number):LivroBiblioteca[]{
 return lista.map(x=>x.id===id&&Number.isSafeInteger(pagina)&&pagina>=0&&pagina<x.paginas&&x.ultimaPagina!==pagina?{...x,ultimaPagina:pagina}:x);
}
export function removerLivro(lista:readonly LivroBiblioteca[],id:string):LivroBiblioteca[]{return lista.filter(x=>x.id!==id)}
export function descricaoLivro(x:LivroBiblioteca):string{return 'Página '+(x.ultimaPagina+1)+' de '+x.paginas}
