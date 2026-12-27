// Textos curtos do botão "?" (ajuda): um item por controle da tela, em português simples.
export type ItemAjuda={controle:string;explica:string};
export const AJUDA_ILUSTRAR:readonly ItemAjuda[]=[
 {controle:'Voltar (seta)',explica:'volta para o Estúdio.'},
 {controle:'Campo "Descreva sua imagem"',explica:'escreva em português o que quer ver. Pode ditar pelo microfone.'},
 {controle:'Microfone',explica:'fala em vez de digitar; toque de novo para parar.'},
 {controle:'Imagem de referência',explica:'escolhe uma foto sua para a nova imagem partir dela. O X tira a referência.'},
 {controle:'Estilos (Realista, Aquarela…)',explica:'muda o jeito do desenho. "Ver mais" mostra outros estilos.'},
 {controle:'Proporção',explica:'formato da imagem (quadrado, em pé, deitado).'},
 {controle:'Gerar imagem / Enviar',explica:'desenha no próprio aparelho, sem internet, em cerca de 2 a 4 minutos.'},
 {controle:'Resultados',explica:'toque numa imagem pronta para abrir. Lá: Variar faz outra parecida, Editar muda partes, Aprimorar amplia 4 vezes, Salvar guarda em Fotos e Exportar salva em Arquivos ou compartilha.'},
];
export function textoAjuda(itens:readonly ItemAjuda[]){return itens.map(i=>'• '+i.controle+': '+i.explica).join('\n')}
