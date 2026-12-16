import {validatePageActions,type PageAction} from './pageActions.ts';
/** Keep the original identity and order; validate the complete revised navigation table. */
export function editPageAction(actions:PageAction[],id:string,fields:{pageIndex:number;label:string;destinationPage:number},count:number):PageAction[]{
 const original=validatePageActions(actions,count);
 if(!original.some(x=>x.id===id))throw Error('Botão de página não encontrado.');
 return validatePageActions(original.map(x=>x.id===id?{id:x.id,pageIndex:fields.pageIndex,label:fields.label.trim(),destinationPage:fields.destinationPage}:x),count);
}
