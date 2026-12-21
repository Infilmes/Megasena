// Conta: compras e assinatura do Plano Criador pelas lojas oficiais (StoreKit no iPhone/iPad,
// Google Play Billing no Android) via expo-iap 6.7.3 (MIT, módulo Expo).
// Enquanto configLoja.ativa for false (sem conta Apple Developer paga), nada aqui abre a loja
// e o app funciona sem compra. Não há cobrança fora das lojas.
import {Platform, Linking} from 'react-native';
import {File, Paths} from 'expo-file-system';
import {initConnection, fetchProducts, requestPurchase, finishTransaction, getAvailablePurchases, restorePurchases, purchaseUpdatedListener, purchaseErrorListener, deepLinkToSubscriptions, type Purchase} from 'expo-iap';
import {acessoCriador, configLoja, idsDosProdutos, periodoDoProduto, resumirCompra, validarCache, type Acesso, type CacheAssinatura, type Periodo} from './contaPlanos';
import {openSubscriptionManagement} from './storeManagement';

const arquivoCache = () => new File(Paths.document, 'pdfanimado-assinatura.json');

export function lerCacheAssinatura(): CacheAssinatura | null {
  try { const f = arquivoCache(); return f.exists ? validarCache(JSON.parse(f.textSync())) : null; } catch { return null; }
}

function gravarCache(c: CacheAssinatura) {
  const f = arquivoCache();
  if (!f.exists) f.create();
  f.writeSync(JSON.stringify(c));
}

export const acessoAtual = (): Acesso => acessoCriador(configLoja, lerCacheAssinatura(), Date.now());

let conectado: Promise<unknown> | null = null;
function conectar() {
  if (!configLoja.ativa) throw Error('As assinaturas ainda não estão à venda. Todos os recursos estão liberados.');
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') throw Error('Assinatura só pelo app do iPhone, iPad ou Android.');
  conectado ??= initConnection().catch(e => { conectado = null; throw e; });
  return conectado;
}

export type ProdutoLoja = {periodo: Periodo; id: string; preco: string; titulo: string; ofertaAndroid?: string};

export async function produtosDaLoja(): Promise<ProdutoLoja[]> {
  await conectar();
  const lista = (await fetchProducts({skus: idsDosProdutos(configLoja, Platform.OS), type: 'subs'})) ?? [];
  const out: ProdutoLoja[] = [];
  for (const p of lista as any[]) {
    const periodo = periodoDoProduto(configLoja, p.id);
    if (!periodo) continue;
    out.push({periodo, id: p.id, preco: p.displayPrice, titulo: p.displayName ?? p.title ?? 'Plano Criador', ofertaAndroid: p.subscriptionOffers?.find((o: any) => o?.offerTokenAndroid)?.offerTokenAndroid ?? undefined});
  }
  return out.sort((a, b) => (a.periodo === 'mensal' ? 0 : 1) - (b.periodo === 'mensal' ? 0 : 1));
}

/** Abre a folha de pagamento da loja. O resultado chega por ouvirCompras. */
export async function assinar(p: ProdutoLoja) {
  await conectar();
  if (Platform.OS === 'android' && !p.ofertaAndroid) throw Error('A loja não devolveu a oferta deste plano.');
  await requestPurchase({type: 'subs', request: {apple: {sku: p.id}, google: {skus: [p.id], subscriptionOffers: p.ofertaAndroid ? [{sku: p.id, offerToken: p.ofertaAndroid}] : []}}});
}

/** Consulta a loja e guarda no aparelho só o resumo (produto, estado e validade). */
export async function atualizarAssinatura(): Promise<Acesso> {
  await conectar();
  const compras = (await getAvailablePurchases()) ?? [];
  gravarCache({compras: compras.filter(c => periodoDoProduto(configLoja, c.productId)).map(c => resumirCompra(c as any)), verificadoEm: Date.now()});
  return acessoAtual();
}

export async function restaurar(): Promise<Acesso> {
  await conectar();
  await restorePurchases();
  return atualizarAssinatura();
}

/** Recebe compras concluídas: finaliza a transação na loja e atualiza o acesso. */
export function ouvirCompras(aoMudar: (a: Acesso) => void, aoErrar: (texto: string) => void) {
  if (!configLoja.ativa) return () => {};
  const ok = purchaseUpdatedListener(async (compra: Purchase) => {
    try {
      if (compra.purchaseState === 'purchased') await finishTransaction({purchase: compra, isConsumable: false});
      aoMudar(await atualizarAssinatura());
    } catch (e) { aoErrar(e instanceof Error ? e.message : String(e)); }
  });
  const erro = purchaseErrorListener(e => { if (!/cancel/i.test(String(e.code))) aoErrar(e.message || 'A loja não concluiu a compra.'); });
  return () => { ok.remove(); erro.remove(); };
}

/** Cancelar ou trocar de plano é feito na própria loja. */
export async function gerenciarAssinatura() {
  if (configLoja.ativa) {
    try {
      await deepLinkToSubscriptions({skuAndroid: configLoja.planos.mensal.android, packageNameAndroid: 'com.aistudio.pdfanimado.k7m2vx'});
      return;
    } catch { /* usa o endereço oficial da loja */ }
  }
  await openSubscriptionManagement(Platform.OS, url => Linking.openURL(url));
}
