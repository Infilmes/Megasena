// Barrinha deslizante dentro de uma tela que rola: só muda o valor em arrasto para o lado ou toque parado.
// Antes ela agarrava o dedo no primeiro contato, e rolar a tela por cima mudava o tempo da camada (iPhone, run 52722213225).
export type Gesto = 'espera' | 'arrasta' | 'rola';
export const decidirGesto = (atual: Gesto, dx: number, dy: number, folga = 4): Gesto =>
  atual !== 'espera' || Math.max(Math.abs(dx), Math.abs(dy)) <= folga ? atual : Math.abs(dx) > Math.abs(dy) ? 'arrasta' : 'rola';
