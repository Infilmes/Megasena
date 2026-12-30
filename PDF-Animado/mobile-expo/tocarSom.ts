// Toca um arquivo de som até o fim. Usado por todas as leituras em voz alta.
import type { AudioPlayer } from 'expo-audio';

/** O sistema às vezes não avisa que o som acabou (visto no iPhone simulado): parado no fim por ~1 s também conta como fim. */
export function vigiaDoFim(voltas = 7) {
  let tocou = false, paradas = 0;
  return (tocando: boolean, posicao: number, duracao: number): boolean => {
    if (tocando && (duracao <= 0 || posicao < duracao - 0.05)) { tocou = true; paradas = 0; return false; }
    paradas = tocou && !tocando && duracao > 0 && posicao >= duracao - 0.25 ? paradas + 1 : 0;
    return paradas >= voltas;
  };
}

export function tocarAteOFim(player: AudioPlayer, uri: string, ativo: () => boolean): Promise<void> {
  return new Promise(resolve => {
    let fim = false; const acabou = vigiaDoFim();
    const acabar = () => { if (fim) return; fim = true; clearInterval(vigia); sub.remove(); resolve(); };
    const sub = player.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) acabar(); });
    const vigia = setInterval(() => {
      if (!ativo()) { player.pause(); acabar(); } else if (acabou(player.playing, player.currentTime, player.duration)) acabar();
    }, 150);
    player.replace({ uri }); player.play();
  });
}
