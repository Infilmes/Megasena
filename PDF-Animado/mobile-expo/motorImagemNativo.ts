// Parte do aparelho do motor de imagem novo: módulo nativo PdfAnimadoImagem (stable-diffusion.cpp), download sob
// demanda com retomada e SHA-256, escolha do nível pelo aparelho. Se o módulo não existir (app antigo, web), o
// Ilustrar continua com o motor LiteRT (reserva).
import {requireOptionalNativeModule, type EventSubscription} from 'expo';
import {Directory, File, Paths} from 'expo-file-system';
import * as Device from 'expo-device';
import type {Progresso} from './zimageNativo';
import {arquivoPronto, baixarArquivos} from './baixarMotor';
import {escolherNivel, type Nivel} from './motorImagemNiveis';
import {arquivosDoNivel} from './motorImagemManifesto';

type Pedido = {dit: string; llm: string; vae: string; prompt: string; largura: number; altura: number; passos: number; semente: number; saida: string; partida?: string; vaeLeve?: string; ruido?: number; poros?: number; forca?: number; mmap?: boolean; vaeLadrilhos?: boolean; threads?: number};
type Nativo = {versao(): string; cancelar(): void; gerar(p: Pedido): Promise<{saida: string; segundos: number}>; addListener(e: 'progresso', f: (x: {etapa: string; feito: number; total: number}) => void): EventSubscription};
const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoImagem');

export const pastaMotor = () => { const d = new Directory(Paths.document, 'motor-sdcpp-v1'); d.create({idempotent: true, intermediates: true}); return d; };
const arq = (nome: string) => new File(pastaMotor(), nome);
const conferidos = () => { const f = arq('conferidos.json'); try { return f.exists ? JSON.parse(f.textSync()) as Record<string, string> : {}; } catch { return {}; } };

export function motorNovoDisponivel() { return !!nativo; }
export function nivelDoAparelho(): Nivel | null {
  return escolherNivel({plataforma: Device.osName === 'iOS' || Device.osName === 'iPadOS' ? 'ios' : 'android', memoriaBytes: Device.totalMemory ?? 0, gpu: Device.osName === 'Android' ? 'nenhuma' : 'metal'});
}
const pronto = (a: ReturnType<typeof arquivosDoNivel>[number]) => { const f = arq(a.nome); return arquivoPronto(pastaMotor(), a) || (f.exists && f.size === a.bytes && conferidos()[a.nome] === a.sha256); };
export function prontosDoNivel(n: Nivel) {
  return arquivosDoNivel(n).every(pronto);
}
/** Quanto baixar ao todo, quanto ainda falta e o espaço livre pedido (o que já está guardado não conta de novo). */
export function baixaDoNivel(n: Nivel) {
  const todos = arquivosDoNivel(n), falta = todos.filter(a => !pronto(a));
  const guardado = falta.reduce((s, a) => { const f = arq(a.nome + '.baixando'); return s + (f.exists ? f.size ?? 0 : 0); }, 0);
  const total = todos.reduce((s, a) => s + a.bytes, 0), faltam = falta.reduce((s, a) => s + a.bytes, 0);
  return {total, falta, faltam, livres: falta.length ? faltam - guardado + 600e6 : 0};
}
let cancelarBaixa = false;
export function cancelarMotor() { cancelarBaixa = true; nativo?.cancelar(); }

/** Baixa o que falta do nível em pedaços: se a internet cair, continua de onde parou. Confere tamanho e SHA-256. */
export async function baixarNivel(n: Nivel, avisar: (p: Progresso) => void) {
  cancelarBaixa = false;
  const {falta, faltam: total, livres} = baixaDoNivel(n);
  if (!falta.length) return;
  if (Number.isFinite(Paths.availableDiskSpace) && Paths.availableDiskSpace < livres) throw Error('Espaço livre insuficiente para o motor de imagem.');
  const CONFERINDO = 'conferindo';
  await baixarArquivos(pastaMotor(), falta, {baixando: 'baixando', conferindo: CONFERINDO, falhou: 'Um arquivo do motor de imagem veio com defeito e foi descartado. Toque em Baixar de novo.'}, (fase, fracao) => {
    const feitos = fracao * total; let soma = 0, i = 0;
    while (i < falta.length - 1 && soma + falta[i].bytes <= feitos - (fase === CONFERINDO ? 1 : 0)) soma += falta[i++].bytes;
    avisar({arquivo: falta[i].nome, indice: i + 1, total: falta.length, bytesFeitos: feitos, bytesTotal: total, fase: fase === CONFERINDO ? 'conferindo' : 'baixando'});
  }, () => cancelarBaixa);
}

/** Gera no aparelho. saida: caminho (file://) do PNG. */
export async function gerarNovo(n: Nivel, p: {prompt: string; largura: number; altura: number; passos?: number; semente: number; saida: string; partida?: string; forca?: number; ruido?: number; poros?: number}, avisar: (etapa: string, feito: number, total: number) => void) {
  if (!nativo) throw Error('Motor de imagem novo não está neste app.');
  const [dit, llm, vae, vaeLeve] = arquivosDoNivel(n).map(a => arq(a.nome).uri.replace(/^file:\/\//, ''));
  const s = nativo.addListener('progresso', x => avisar(x.etapa, x.feito, x.total));
  try {
    return await nativo.gerar({dit, llm, vae, prompt: p.prompt, largura: p.largura, altura: p.altura, passos: p.passos ?? n.passos, semente: p.semente,
      saida: p.saida.replace(/^file:\/\//, ''), partida: p.partida?.replace(/^file:\/\//, ''), vaeLeve, forca: p.forca, ruido: p.ruido, poros: p.poros, mmap: true, vaeLadrilhos: true});
  } finally { s.remove(); }
}
