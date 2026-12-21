export const PAGE_GROUP_SIZE=12;
export function pageGroup(pageCount:number,selected:string,group?:number){
 if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>100000)throw Error('Quantidade de páginas inválida.');
 const numeric=/^[1-9]\d*$/.test(selected)?Number(selected):0;
 const active=Number.isSafeInteger(numeric)&&numeric>=1&&numeric<=pageCount?numeric:null;
 const groups=Math.ceil(pageCount/PAGE_GROUP_SIZE);
 const current=group===undefined?Math.floor(((active??1)-1)/PAGE_GROUP_SIZE):group;
 if(!Number.isSafeInteger(current)||current<0||current>=groups)throw Error('Grupo de páginas inválido.');
 const start=current*PAGE_GROUP_SIZE+1,end=Math.min(pageCount,start+PAGE_GROUP_SIZE-1);
 return {active,current,groups,start,end,pages:Array.from({length:end-start+1},(_,i)=>start+i)};
}
