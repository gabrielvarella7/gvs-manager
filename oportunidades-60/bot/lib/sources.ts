/** Curated online-only sources for Brazil deal hunting. */
export type Source = {
  id: string;
  name: string;
  url: string;
  category: "fintech" | "cashback" | "research" | "promo_agg" | "official";
};

export const SOURCES: Source[] = [
  {
    id: "meliuz",
    name: "Méliuz",
    url: "https://www.meliuz.com.br/",
    category: "cashback",
  },
  {
    id: "cuponomia",
    name: "Cuponomia",
    url: "https://www.cuponomia.com.br/",
    category: "cashback",
  },
  {
    id: "pelando",
    name: "Pelando",
    url: "https://www.pelando.com.br/",
    category: "promo_agg",
  },
  {
    id: "promobit",
    name: "Promobit",
    url: "https://www.promobit.com.br/",
    category: "promo_agg",
  },
  {
    id: "mercado-pago",
    name: "Mercado Pago promoções",
    url: "https://www.mercadopago.com.br/developers/pt/news",
    category: "fintech",
  },
  {
    id: "picpay-ajuda",
    name: "PicPay Indique e Ganhe",
    url: "https://meajuda.picpay.com/hc/pt-br/articles/57134603180819-Como-funciona-o-Programa-Indique-e-Ganhe-e-Cashback-do-Cr%C3%A9dito-do-Trabalhador-PicPay",
    category: "fintech",
  },
  {
    id: "recargapay",
    name: "RecargaPay",
    url: "https://recargapay.com.br/",
    category: "fintech",
  },
  {
    id: "bossa-labs",
    name: "Bossa Labs pesquisas",
    url: "https://bossaresearch.com/pt/labs",
    category: "research",
  },
  {
    id: "testaisso",
    name: "Testaisso",
    url: "https://testaisso.com.br/",
    category: "research",
  },
  {
    id: "sumup-indique",
    name: "SumUp Indique e Ganhe",
    url: "https://www.sumup.com/pt-br/indique-e-ganhe/",
    category: "official",
  },
];

export const BLACKLIST_HINTS = [
  "renda extra fácil",
  "ganhe moedas",
  "complete tarefas",
  "survey farm",
  "clique em anúncios",
  "assista vídeos por dinheiro",
  "jogo que paga",
  "pirâmide",
  "investimento garantido",
] as const;
