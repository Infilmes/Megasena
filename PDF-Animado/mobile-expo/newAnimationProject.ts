import type {Timeline} from './timelineModel.ts';
export type ArchiveStore={has:(id:string)=>boolean;write:(id:string,text:string)=>void;read:(id:string)=>string};
const validId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export function archiveAnimationProject(current:Timeline,id:string,store:ArchiveStore,validate:(t:Timeline)=>Timeline){
 if(!validId.test(id)||store.has(id))throw Error('Preserve o projeto anterior.');
 const text=JSON.stringify(validate(current));
 store.write(id,text);
 if(store.read(id)!==text)throw Error('Arquivo anterior não confirmado.');
 return id;
}
export function openAnimationArchive(id:string,store:ArchiveStore,validate:(t:Timeline)=>Timeline){
 if(!validId.test(id)||!store.has(id))throw Error('Projeto arquivado indisponível.');
 return validate(JSON.parse(store.read(id)));
}
