// Produtos do Plano Criador nas lojas. Edite aqui quando os produtos forem criados no
// App Store Connect (conta Apple Developer paga) e no Google Play Console.
// Enquanto `ativa` for false, o app funciona por completo sem compra e não abre a loja.
// Preços de referência aprovados: R$ 79,90/mês e R$ 399,90/ano (o preço real cobrado é o que a loja mostrar).
export const produtosLoja = {
  ativa: false,
  diasSemInternet: 7,
  planos: {
    mensal: {ios: 'com.aistudio.pdfanimado.criador.mensal', android: 'criador_mensal', precoReferenciaCentavos: 7990},
    anual: {ios: 'com.aistudio.pdfanimado.criador.anual', android: 'criador_anual', precoReferenciaCentavos: 39990},
  },
};
