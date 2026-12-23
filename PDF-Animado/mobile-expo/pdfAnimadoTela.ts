// Regras puras da tela "Criar meu PDF Animado" (apresentação adaptável e decisões dos controles).
// Sem React: testadas com node --test (pdfAnimadoTela.test.ts).
export const BASE_ARTE=941;
/** Escala da arte aprovada (941 de largura) para a janela. Celular: ocupa a largura. Tablet/monitor: cresce,
 *  mas a coluna não passa de 1,25× a altura (em monitor deitado não vira uma faixa gigante). */
export function medidaTela(w:number,h:number){const largura=Math.max(320,Math.min(w,h>0?h*1.25:w,1600));return {u:largura/BASE_ARTE,largura,margem:Math.max(0,(w-largura)/2)}}
export const passos=['Importar','Editar','Animar','Exportar'] as const;
export type Passo=typeof passos[number];
/** O que o passo "4 Exportar" faz: exporta de verdade quando há o que exportar; senão explica o que falta. */
export function passoExportar(c:{temPdf:boolean;podeExportar:boolean;modo:'review'|'final';bloqueios:string[];ocupado:boolean}):{acao:'exportar'|'avisar';mensagem:string}{
 if(c.ocupado)return {acao:'avisar',mensagem:'Aguarde: o aparelho ainda está trabalhando.'};
 if(!c.temPdf)return {acao:'avisar',mensagem:'Importe um PDF primeiro (passo 1).'};
 if(!c.podeExportar)return {acao:'avisar',mensagem:'Adicione algo ao PDF antes de exportar: efeito, transição, texto animado, link, botão, áudio, vídeo, ilustração ou animação.'};
 if(c.modo==='final'&&c.bloqueios.length)return {acao:'avisar',mensagem:c.bloqueios[0]};
 return {acao:'exportar',mensagem:c.modo==='final'?'Exportando o PDF Animado final…':'Exportando o PDF Animado (versão de revisão)…'};
}
export type ItemMenu={id:'abrir'|'renomear'|'duplicar'|'compartilhar'|'importar'|'excluir'|'ajuda';rotulo:string;ativo:boolean};
/** Menu "…" do canto superior direito. Cada item só fica ativo quando consegue funcionar. */
export function itensMenu(c:{temPdf:boolean;projetoSalvo:boolean;podeCompartilhar:boolean;ocupado:boolean}):ItemMenu[]{const o=c.ocupado;return [
 {id:'abrir',rotulo:'Abrir projeto',ativo:!o},
 {id:'renomear',rotulo:'Renomear projeto',ativo:!o&&c.temPdf},
 {id:'duplicar',rotulo:'Duplicar projeto',ativo:!o&&c.temPdf},
 {id:'compartilhar',rotulo:'Compartilhar PDF Animado',ativo:!o&&c.podeCompartilhar},
 {id:'importar',rotulo:'Importar outro PDF',ativo:!o},
 {id:'excluir',rotulo:'Excluir projeto',ativo:!o&&c.projetoSalvo},
 {id:'ajuda',rotulo:'Como usar esta tela',ativo:true},
]}
/** Nome do projeto: o que a pessoa escreveu, sem espaços sobrando; vazio volta ao nome do arquivo. */
export function nomeDoProjeto(digitado:string,arquivo:string){const t=digitado.replace(/\s+/g,' ').trim().slice(0,200);return t||arquivo.replace(/\.pdf$/i,'').trim()||'PDF Animado'}
export const AJUDA_PDF='Como usar o Criar meu PDF Animado:\n\n1 Importar: escolha o PDF do aparelho (ou venha do e-book).\n2 Editar: escolha a página nas miniaturas e use as abas Páginas, Efeitos, Transições, Áudio/Voz e Configurações.\n3 Animar: abre o Animar para criar uma animação da página.\n4 Exportar: grava o PDF Animado no aparelho e confere o arquivo.\n\nColuna da direita: Ilustrar (gera imagem), Texto Animado (frase que entra animada por cima da página), Elementos 3D, Links Interativos e Botões.\n\nEfeitos de página: toque num efeito para a página escolhida.\nNarração: grave sua voz ou gere a fala de uma das vozes; o ▶ toca a narração da página.\n\nSalvar Projeto guarda tudo no aparelho; o menu … abre, renomeia, duplica, compartilha ou exclui.';
