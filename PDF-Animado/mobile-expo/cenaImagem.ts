/** Lê largura e altura do próprio arquivo PNG ou JPEG (sem decodificar a imagem). */
export function imageSize(b:Uint8Array):{width:number;height:number;mime:'image/png'|'image/jpeg'}{
 if(b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)){const v=new DataView(b.buffer,b.byteOffset,b.byteLength);const width=v.getUint32(16),height=v.getUint32(20);if(width>0&&height>0&&width<=20000&&height<=20000)return {width,height,mime:'image/png'};throw Error('PNG com tamanho inválido.')}
 if(b.length>4&&b[0]===255&&b[1]===216){let p=2;while(p+9<b.length){if(b[p]!==255){p++;continue}const m=b[p+1];if(m===216||m===1||(m>=208&&m<=215)){p+=2;continue}const len=(b[p+2]<<8)|b[p+3];if(len<2)break;if(m>=192&&m<=207&&m!==196&&m!==200&&m!==204){const height=(b[p+5]<<8)|b[p+6],width=(b[p+7]<<8)|b[p+8];if(width>0&&height>0)return {width,height,mime:'image/jpeg'};break}p+=2+len}throw Error('JPEG sem dimensões legíveis.')}
 throw Error('Selecione uma imagem PNG ou JPEG.')}
