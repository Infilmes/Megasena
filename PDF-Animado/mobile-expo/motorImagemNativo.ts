// Parte do aparelho do motor de imagem novo: módulo nativo PdfAnimadoImagem (stable-diffusion.cpp), download sob
// demanda com retomada e SHA-256, escolha do nível pelo aparelho. Se o módulo não existir (app antigo, web), o
// Ilustrar continua com o motor LiteRT (reserva).
import {requireOptionalNativeModule, type EventSubscription} from 'expo';
import {Directory, File, Paths} from 'expo-file-system';
import {createDownloadResumable} from 'expo-file-system/legacy';
import * as Device from 'expo-device';
import {conferirSha, type Progresso} from './zimageNativo';
import {escolherNivel, type Nivel} from './motorImagemNiveis';
import {arquivosDoNivel, type ArquivoMotor} from './motorImagemManifesto';

type Pedido = {dit: string; llm: string; vae: string; prompt: string; largura: number; altura: number; passos: number; semente: number; saida: string; partida?: string; forca?: number; mmap?: boolean; vaeLadrilhos?: boolean; threads?: number};
type Nativo = {versao(): string; cancelar(): void; gerar(p: Pedido): Promise<{saida: string; segundos: number}>; addListener(e: 'progresso', f: (x: {etapa: string; feito: number; total: number}) => void): EventSubscription};
const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoImagem');

export const pastaMotor = () => { const d = new Directory(Paths.document, 'motor-sdcpp-v1'); d.create({idempotent: true, intermediates: true}); return d; };
const arq = (nome: string) => new File(pastaMotor(), nome);
const conferidos = () => { const f = arq('conferidos.json'); try { return f.exists ? JSON.parse(f.textSync()) as Record<string, string> : {}; } catch { return {}; } };

export function motorNovoDisponivel() { return !!nativo; }
export function nivelDoAparelho(): Nivel | null {
  return escolherNivel({plataforma: Device.osName === 'iOS' || Device.osName === 'iPadOS' ? 'ios' : 'android', memoriaBytes: Device.totalMemory ?? 0, gpu: Device.osName === 'Android' ? 'vulkan' : 'metal'});
}
export function prontosDoNivel(n: Nivel) {
  const c = conferidos();
  return arquivosDoNivel(n).every(a => { const f = arq(a.nome); return f.exists && f.size === a.bytes && c[a.nome] === a.sha256; });
}
let cancelarBaixa = false;
export function cancelarMotor() { cancelarBaixa = true; nativo?.cancelar(); }

/** Baixa o que falta do nível, conferindo tamanho e SHA-256 de cada arquivo antes de dar o nome final. */
export async function baixarNivel(n: Nivel, avisar: (p: Progresso) => void) {
  cancelarBaixa = false;
  const c = conferidos(), falta = arquivosDoNivel(n).filter(a => !(arq(a.nome).exists && c[a.nome] === a.sha256));
  const total = falta.reduce((s, a) => s + a.bytes, 0);
  if (Number.isFinite(Paths.availableDiskSpace) && Paths.availableDiskSpace < total + 600e6) throw Error('Espaço livre insuficiente para o motor de imagem.');
  let antes = 0;
  for (let i = 0; i < falta.length; i++) {
    const a: ArquivoMotor = falta[i], parte = arq(a.nome + '.parte');
    const d = createDownloadResumable(a.url, parte.uri, {}, x => avisar({arquivo: a.nome, indice: i + 1, total: falta.length, bytesFeitos: antes + x.totalBytesWritten, bytesTotal: total, fase: 'baixando'}));
    const r = await d.downloadAsync();
    if (cancelarBaixa) throw Error('Baixa cancelada.');
    const f = new File(parte.uri);
    if (!r || !f.exists || f.size !== a.bytes) throw Error(a.nome + ' veio incompleto. Toque em Baixar de novo.');
    const sha = await conferirSha(f, a.bytes, x => avisar({arquivo: a.nome, indice: i + 1, total: falta.length, bytesFeitos: antes + x, bytesTotal: total, fase: 'conferindo'}), () => cancelarBaixa);
    if (sha !== a.sha256) { f.delete(); throw Error(a.nome + ' não confere (SHA-256). Arquivo descartado.'); }
    const fim = arq(a.nome); if (fim.exists) fim.delete(); f.moveSync(fim);
    const c2 = conferidos(); c2[a.nome] = sha; const g = arq('conferidos.json'); if (!g.exists) g.create(); g.writeSync(JSON.stringify(c2));
    antes += a.bytes;
  }
}

/** Gera no aparelho. saida: caminho (file://) do PNG. */
export async function gerarNovo(n: Nivel, p: {prompt: string; largura: number; altura: number; passos?: number; semente: number; saida: string; partida?: string; forca?: number}, avisar: (etapa: string, feito: number, total: number) => void) {
  if (!nativo) throw Error('Motor de imagem novo não está neste app.');
  const [dit, llm, vae] = arquivosDoNivel(n).map(a => arq(a.nome).uri.replace(/^file:\/\//, ''));
  const s = nativo.addListener('progresso', x => avisar(x.etapa, x.feito, x.total));
  try {
    return await nativo.gerar({dit, llm, vae, prompt: p.prompt, largura: p.largura, altura: p.altura, passos: p.passos ?? n.passos, semente: p.semente,
      saida: p.saida.replace(/^file:\/\//, ''), partida: p.partida?.replace(/^file:\/\//, ''), forca: p.forca, mmap: true, vaeLadrilhos: true});
  } finally { s.remove(); }
}
