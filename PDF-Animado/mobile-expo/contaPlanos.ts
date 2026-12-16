// Conta: Plano Criador (assinatura nas lojas oficiais), acesso e sessão local.
// Só lógica (testada em Node). A ponte com a loja fica em contaLoja.ts; a do Apple em contaSessao.ts.
import {produtosLoja} from './contaProdutos.ts';

export type Periodo = 'mensal' | 'anual';
export type ConfigLoja = {
  /** false enquanto não houver conta Apple Developer paga / Play Console com os produtos aprovados: o app libera tudo, sem compra. */
  ativa: boolean;
  /** Dias que a última assinatura confirmada vale sem internet (o app abre e cria offline). */
  diasSemInternet: number;
  planos: Record<Periodo, {ios: string; android: string; precoReferenciaCentavos: number}>;
};

export function validarConfig(c: unknown): ConfigLoja {
  const x = c as ConfigLoja;
  const id = (s: unknown) => typeof s === 'string' && /^[a-zA-Z0-9._-]{1,150}$/.test(s);
  if (!x || typeof x.ativa !== 'boolean' || !Number.isSafeInteger(x.diasSemInternet) || x.diasSemInternet < 0 || x.diasSemInternet > 60) throw Error('Configuração da loja inválida.');
  for (const p of ['mensal', 'anual'] as const) {
    const pl = x.planos?.[p];
    if (!pl || !id(pl.ios) || !id(pl.android) || !Number.isSafeInteger(pl.precoReferenciaCentavos) || pl.precoReferenciaCentavos <= 0) throw Error('Produto ' + p + ' mal configurado.');
  }
  return x;
}

export const configLoja = validarConfig(produtosLoja);

export const idsDosProdutos = (c: ConfigLoja, plataforma: string) =>
  (['mensal', 'anual'] as const).map(p => plataforma === 'ios' ? c.planos[p].ios : c.planos[p].android);

export function periodoDoProduto(c: ConfigLoja, productId: string): Periodo | null {
  for (const p of ['mensal', 'anual'] as const) if (c.planos[p].ios === productId || c.planos[p].android === productId) return p;
  return null;
}

export const reais = (centavos: number) => 'R$ ' + (centavos / 100).toFixed(2).replace('.', ',');

/** Resumo de uma compra da loja guardado no aparelho (sem tokens nem recibos). */
export type CompraLocal = {productId: string; estado: 'purchased' | 'pending' | 'unknown'; transacaoEm: number; expiraEm: number | null};
export type CacheAssinatura = {compras: CompraLocal[]; verificadoEm: number};

export type Acesso =
  | {criador: true; motivo: 'loja-desativada'}
  | {criador: true; motivo: 'assinatura-ativa'; periodo: Periodo; expiraEm: number | null}
  | {criador: true; motivo: 'sem-internet'; periodo: Periodo; ate: number}
  | {criador: false; motivo: 'sem-assinatura' | 'pagamento-pendente' | 'verificacao-vencida'};

const DIA = 86_400_000;

export function compraAtiva(c: ConfigLoja, x: CompraLocal, agora: number) {
  return x.estado === 'purchased' && periodoDoProduto(c, x.productId) !== null && (x.expiraEm === null || x.expiraEm > agora);
}

/**
 * Quem pode usar os estúdios de criação. O Leitor é sempre gratuito e sem anúncios (não passa por aqui).
 * - Loja desativada (ainda sem conta paga): libera tudo.
 * - Assinatura confirmada pela loja e dentro da validade: libera.
 * - Sem internet: vale a última confirmação por `diasSemInternet` dias.
 */
export function acessoCriador(c: ConfigLoja, cache: CacheAssinatura | null, agora: number): Acesso {
  if (!c.ativa) return {criador: true, motivo: 'loja-desativada'};
  if (!cache) return {criador: false, motivo: 'sem-assinatura'};
  const ativas = cache.compras.filter(x => compraAtiva(c, x, agora)).sort((a, b) => (b.expiraEm ?? Infinity) - (a.expiraEm ?? Infinity));
  const melhor = ativas[0];
  if (melhor) {
    const periodo = periodoDoProduto(c, melhor.productId)!;
    if (agora - cache.verificadoEm <= DIA) return {criador: true, motivo: 'assinatura-ativa', periodo, expiraEm: melhor.expiraEm};
    const ate = cache.verificadoEm + c.diasSemInternet * DIA;
    if (agora <= ate) return {criador: true, motivo: 'sem-internet', periodo, ate};
    return {criador: false, motivo: 'verificacao-vencida'};
  }
  if (cache.compras.some(x => x.estado === 'pending' && periodoDoProduto(c, x.productId))) return {criador: false, motivo: 'pagamento-pendente'};
  return {criador: false, motivo: 'sem-assinatura'};
}

export function textoAcesso(a: Acesso) {
  switch (a.motivo) {
    case 'loja-desativada': return 'Todos os recursos de criação estão liberados nesta versão. As assinaturas ainda não estão à venda nas lojas.';
    case 'assinatura-ativa': return 'Plano Criador ' + a.periodo + ' ativo' + (a.expiraEm ? ' até ' + new Date(a.expiraEm).toLocaleDateString('pt-BR') : '') + '.';
    case 'sem-internet': return 'Plano Criador ' + a.periodo + ' confirmado. Sem internet, vale até ' + new Date(a.ate).toLocaleDateString('pt-BR') + '.';
    case 'pagamento-pendente': return 'Pagamento em análise pela loja. O acesso libera quando a loja confirmar.';
    case 'verificacao-vencida': return 'Conecte-se à internet para confirmar sua assinatura.';
    default: return 'Assine o Plano Criador para usar os estúdios de criação. O Leitor continua gratuito.';
  }
}

/** Converte a resposta da loja (expo-iap Purchase) no resumo local. */
export function resumirCompra(p: {productId: string; purchaseState: string; transactionDate: number; expirationDateIOS?: number | null}): CompraLocal {
  const estado = p.purchaseState === 'purchased' || p.purchaseState === 'pending' ? p.purchaseState : 'unknown';
  const exp = typeof p.expirationDateIOS === 'number' && Number.isFinite(p.expirationDateIOS) ? p.expirationDateIOS : null;
  return {productId: String(p.productId).slice(0, 150), estado, transacaoEm: Number.isFinite(p.transactionDate) ? p.transactionDate : 0, expiraEm: exp};
}

export function validarCache(v: unknown): CacheAssinatura | null {
  const x = v as CacheAssinatura;
  if (!x || !Array.isArray(x.compras) || !Number.isFinite(x.verificadoEm) || x.compras.length > 50) return null;
  const ok = x.compras.every(c => c && typeof c.productId === 'string' && ['purchased', 'pending', 'unknown'].includes(c.estado) && Number.isFinite(c.transacaoEm) && (c.expiraEm === null || Number.isFinite(c.expiraEm)));
  return ok ? x : null;
}

// ---- Sessão (Entrar com Apple). Fica só no aparelho; não há servidor do PDF Animado. ----

export type Sessao = {provedor: 'apple'; id: string; nome: string; email: string; entrouEm: string};
export type CredencialApple = {user: string; email?: string | null; fullName?: {givenName?: string | null; familyName?: string | null} | null};

/** A Apple só manda nome e e-mail no primeiro acesso: mantém o que já estava guardado. */
export function sessaoDaApple(cred: CredencialApple, anterior: Sessao | null, agora = new Date()): Sessao {
  if (typeof cred.user !== 'string' || !cred.user.trim() || cred.user.length > 256) throw Error('Resposta do Apple inválida.');
  const mesma = anterior && anterior.id === cred.user ? anterior : null;
  const nome = [cred.fullName?.givenName, cred.fullName?.familyName].filter(s => typeof s === 'string' && s.trim()).join(' ').trim();
  return {provedor: 'apple', id: cred.user, nome: (nome || mesma?.nome || '').slice(0, 120), email: (cred.email?.trim() || mesma?.email || '').slice(0, 200), entrouEm: agora.toISOString()};
}

export function validarSessao(v: unknown): Sessao | null {
  const s = v as Sessao;
  return s && s.provedor === 'apple' && typeof s.id === 'string' && s.id.length > 0 && typeof s.nome === 'string' && typeof s.email === 'string' && Number.isFinite(Date.parse(s.entrouEm)) ? s : null;
}

export const nomeParaMostrar = (s: Sessao) => s.nome || s.email || 'Conta Apple';
