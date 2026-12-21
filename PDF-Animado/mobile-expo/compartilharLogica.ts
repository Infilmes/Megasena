// Regras puras de "Compartilhar", "Salvar em Arquivos" e "Salvar em Fotos".
// Sem módulos nativos: testável com node --test.

export type TipoArquivo = {mime: string; uti: string; fotos: boolean};

const tipos: Record<string, TipoArquivo> = {
  pdf: {mime: 'application/pdf', uti: 'com.adobe.pdf', fotos: false},
  png: {mime: 'image/png', uti: 'public.png', fotos: true},
  jpg: {mime: 'image/jpeg', uti: 'public.jpeg', fotos: true},
  jpeg: {mime: 'image/jpeg', uti: 'public.jpeg', fotos: true},
  heic: {mime: 'image/heic', uti: 'public.heic', fotos: true},
  gif: {mime: 'image/gif', uti: 'com.compuserve.gif', fotos: true},
  obj: {mime: 'model/obj', uti: 'public.geometry-definition-format', fotos: false},
  mp3: {mime: 'audio/mpeg', uti: 'public.mp3', fotos: false},
  m4a: {mime: 'audio/mp4', uti: 'com.apple.m4a-audio', fotos: false},
  aac: {mime: 'audio/aac', uti: 'public.aac-audio', fotos: false},
  wav: {mime: 'audio/wav', uti: 'com.microsoft.waveform-audio', fotos: false},
  caf: {mime: 'audio/x-caf', uti: 'com.apple.coreaudio-format', fotos: false},
  flac: {mime: 'audio/flac', uti: 'org.xiph.flac', fotos: false},
  ogg: {mime: 'audio/ogg', uti: 'org.xiph.ogg', fotos: false},
  opus: {mime: 'audio/ogg', uti: 'org.xiph.ogg', fotos: false},
  aiff: {mime: 'audio/aiff', uti: 'public.aiff-audio', fotos: false},
  mp4: {mime: 'video/mp4', uti: 'public.mpeg-4', fotos: true},
  m4v: {mime: 'video/x-m4v', uti: 'com.apple.m4v-video', fotos: true},
  mov: {mime: 'video/quicktime', uti: 'com.apple.quicktime-movie', fotos: true},
  '3gp': {mime: 'video/3gpp', uti: 'public.3gpp', fotos: false},
  webm: {mime: 'video/webm', uti: 'org.webmproject.webm', fotos: false},
  mkv: {mime: 'video/x-matroska', uti: 'org.matroska.mkv', fotos: false},
  json: {mime: 'application/json', uti: 'public.json', fotos: false},
  txt: {mime: 'text/plain', uti: 'public.plain-text', fotos: false},
  zip: {mime: 'application/zip', uti: 'public.zip-archive', fotos: false},
};

const generico: TipoArquivo = {mime: 'application/octet-stream', uti: 'public.data', fotos: false};

export function extensaoDe(nome: string) {
  const m = /\.([a-z0-9]{1,8})$/i.exec(nome.trim());
  return m ? m[1].toLowerCase() : '';
}

export function tipoDoArquivo(nome: string): TipoArquivo {
  return tipos[extensaoDe(nome)] ?? generico;
}

/** Fotos (iPhone) e Galeria (Android) só aceitam imagens e vídeos comuns. */
export function podeSalvarEmFotos(nome: string) {
  return tipoDoArquivo(nome).fotos;
}

/**
 * Nome visível para quem recebe o arquivo: sem barras, sem caracteres de controle,
 * sem ponto inicial, com a extensão obrigatória e no máximo 120 caracteres.
 */
export function nomeSeguro(nome: string, extensao: string) {
  const ext = extensao.replace(/^\./, '').toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(ext)) throw Error('Extensão inválida.');
  let base = String(nome ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (extensaoDe(base) === ext) base = base.slice(0, -(ext.length + 1)).trim();
  base = base.replace(/^\.+/, '').trim();
  if (!base) base = 'PDF Animado';
  const limite = 120 - ext.length - 1;
  if (base.length > limite) base = base.slice(0, limite).trim();
  return base + '.' + ext;
}

/** Evita sobrescrever um arquivo com o mesmo nome na pasta escolhida. */
export function nomeLivre(nome: string, existentes: Iterable<string>) {
  const usados = new Set(Array.from(existentes, n => n.toLowerCase()));
  if (!usados.has(nome.toLowerCase())) return nome;
  const ext = extensaoDe(nome), base = ext ? nome.slice(0, -(ext.length + 1)) : nome;
  for (let i = 2; i < 10000; i++) {
    const candidato = base + ' (' + i + ')' + (ext ? '.' + ext : '');
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
  throw Error('Muitos arquivos com o mesmo nome nesta pasta.');
}

export type AcaoArquivo = 'compartilhar' | 'arquivos' | 'fotos';

/** Ações oferecidas na tela para um arquivo. */
export function acoesPara(nome: string): AcaoArquivo[] {
  return podeSalvarEmFotos(nome) ? ['compartilhar', 'arquivos', 'fotos'] : ['compartilhar', 'arquivos'];
}

export const rotuloDaAcao: Record<AcaoArquivo, string> = {
  compartilhar: 'Compartilhar',
  arquivos: 'Salvar em Arquivos',
  fotos: 'Salvar em Fotos',
};

/** Blocos de cópia: 4 MB por vez para não carregar um vídeo inteiro na memória. */
export const BLOCO_COPIA = 4 * 1024 * 1024;
export function blocosDeCopia(tamanho: number, bloco = BLOCO_COPIA) {
  if (!Number.isSafeInteger(tamanho) || tamanho < 0 || !Number.isSafeInteger(bloco) || bloco < 1) throw Error('Tamanho inválido.');
  const out: {inicio: number; tamanho: number}[] = [];
  for (let inicio = 0; inicio < tamanho; inicio += bloco) out.push({inicio, tamanho: Math.min(bloco, tamanho - inicio)});
  return out;
}
