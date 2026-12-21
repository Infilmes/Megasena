// Conta > Licenças de terceiros: busca e agrupamento da lista gerada por gerarLicencas.mjs.
export type ItemLicenca = {grupo?: string; nome: string; versao?: string; licenca: string; autor: string; site: string; texto: string | null};
export type ListaLicencas = {gerado: string; total: number; outros: ItemLicenca[]; pacotes: ItemLicenca[]; textos: Record<string, string>};

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Grupos na ordem em que a tela mostra: modelos de IA, fontes e depois as bibliotecas. */
export function gruposDeLicencas(l: ListaLicencas, busca = '') {
  const q = sem(busca.trim());
  const casa = (i: ItemLicenca) => !q || sem(i.nome + ' ' + i.licenca + ' ' + i.autor).includes(q);
  const grupos: {titulo: string; itens: ItemLicenca[]}[] = [];
  for (const i of l.outros.filter(casa)) {
    const titulo = i.grupo ?? 'Outros';
    let g = grupos.find(x => x.titulo === titulo);
    if (!g) grupos.push(g = {titulo, itens: []});
    g.itens.push(i);
  }
  const libs = l.pacotes.filter(casa);
  if (libs.length) grupos.push({titulo: 'Bibliotecas de código aberto', itens: libs});
  return grupos;
}

export function textoDaLicenca(l: ListaLicencas, i: ItemLicenca) {
  const cabecalho = i.nome + (i.versao ? ' ' + i.versao : '') + '\nLicença: ' + i.licenca + (i.autor ? '\nTitular: ' + i.autor : '') + (i.site ? '\n' + i.site : '');
  const corpo = i.texto ? l.textos[i.texto] : undefined;
  return cabecalho + '\n\n' + (corpo ?? 'O pacote declara a licença ' + i.licenca + ' e não inclui texto próprio.');
}

/** Resumo por tipo de licença, do mais comum ao menos comum (ex.: "MIT: 424"). */
export function resumoLicencas(l: ListaLicencas) {
  const c = new Map<string, number>();
  for (const i of [...l.outros, ...l.pacotes]) c.set(i.licenca, (c.get(i.licenca) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([licenca, n]) => ({licenca, n}));
}
