// Toca um arquivo de som até o fim. Usado por todas as leituras em voz alta.
import type { AudioPlayer } from 'expo-audio';

export type Ordem = 'espera' | 'tocar' | 'trocar' | 'fim' | 'erro';
const PARADO_MS = 2500, TENTATIVAS = 6;

/**
 * No iPhone o aviso de "terminou" às vezes não vem, e às vezes a frase seguinte nem começa (run 52835255097: 20 min parado
 * na frase 2). Este vigia olha se a posição anda: parou perto do fim = terminou; parou antes = manda tocar de novo e,
 * se não adiantar, troca o arquivo de novo. Nunca fica esperando para sempre.
 * @param anterior posição do som anterior no mesmo tocador, para não confundir a sobra dele com o som novo
 */
export function vigiaDoSom(anterior = -1) {
  let ultima = -1, mudou = -1, maior = 0, andou = false, tentativas = 0;
  return (agora: number, tocando: boolean, posicao: number, duracao: number): Ordem => {
    if (mudou < 0) mudou = agora;
    const sobra = !andou && anterior > 0 && Math.abs(posicao - anterior) < 0.01;
    if (!sobra && posicao > 0.05) andou = true;
    if (Math.abs(posicao - ultima) > 0.01) { ultima = posicao; mudou = agora; if (!sobra) maior = Math.max(maior, posicao); return 'espera'; }
    const parado = agora - mudou, noFim = andou && duracao > 0 && maior >= duracao - 0.3;
    if (noFim && !tocando && parado >= 1000) return 'fim';
    if (parado < PARADO_MS) return 'espera';
    if (noFim) return 'fim';
    mudou = agora;
    if (++tentativas > TENTATIVAS) return 'erro';
    // Já tocou uma parte: só continua. Nunca começou: alterna continuar e abrir de novo.
    return andou || tentativas % 2 ? 'tocar' : 'trocar';
  };
}

export function tocarAteOFim(player: AudioPlayer, uri: string, ativo: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    let fim = false; const vigiar = vigiaDoSom(player.currentTime || -1);
    const acabar = (erro?: Error) => { if (fim) return; fim = true; clearInterval(vigia); sub.remove(); if (erro) reject(erro); else resolve(); };
    const sub = player.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) acabar(); });
    const vigia = setInterval(() => {
      if (!ativo()) { player.pause(); acabar(); return; }
      const o = vigiar(Date.now(), player.playing, player.currentTime, player.duration);
      if (o === 'fim') acabar();
      else if (o === 'tocar') player.play();
      else if (o === 'trocar') { player.replace({ uri }); player.play(); }
      else if (o === 'erro') { player.pause(); acabar(Error('O aparelho não conseguiu tocar o som. Tente de novo.')); }
    }, 150);
    player.replace({ uri }); player.play();
  });
}
