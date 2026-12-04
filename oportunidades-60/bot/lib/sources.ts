/** Curated online-only sources for Brazil deal + earn hunting. */
export type SourceCategory =
  | "fintech"
  | "cashback"
  | "research"
  | "promo_agg"
  | "retail"
  | "official";

export type Source = {
  id: string;
  name: string;
  url: string;
  category: SourceCategory;
};

export const SOURCES: Source[] = [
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
    id: "zoom",
    name: "Zoom pechinchas",
    url: "https://www.zoom.com.br/",
    category: "promo_agg",
  },
  {
    id: "buscape",
    name: "Buscapé",
    url: "https://www.buscape.com.br/",
    category: "promo_agg",
  },
  {
    id: "amazon-br",
    name: "Amazon Brasil ofertas",
    url: "https://www.amazon.com.br/gp/goldbox",
    category: "retail",
  },
  {
    id: "magalu",
    name: "Magazine Luiza ofertas",
    url: "https://www.magazineluiza.com.br/selecao/ofertasdodia/",
    category: "retail",
  },
  {
    id: "americanas",
    name: "Americanas ofertas",
    url: "https://www.americanas.com.br/",
    category: "retail",
  },
  {
    id: "mercado-livre",
    name: "Mercado Livre ofertas",
    url: "https://www.mercadolivre.com.br/ofertas",
    category: "retail",
  },
  {
    id: "kabum",
    name: "KaBuM!",
    url: "https://www.kabum.com.br/",
    category: "retail",
  },
  {
    id: "apple-br",
    name: "Apple Store Brasil",
    url: "https://www.apple.com/br/shop/buy-iphone",
    category: "retail",
  },
  {
    id: "samsung-br",
    name: "Samsung Brasil",
    url: "https://www.samsung.com/br/offer/",
    category: "retail",
  },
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
    id: "mercado-pago",
    name: "Mercado Pago",
    url: "https://www.mercadopago.com.br/",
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

/** Brands/retailers treated as trustworthy for deal kind. */
export const TRUSTED_NAMES = [
  "amazon",
  "magazine luiza",
  "magalu",
  "americanas",
  "mercado livre",
  "kabum",
  "apple",
  "samsung",
  "lg",
  "sony",
  "dell",
  "lenovo",
  "nike",
  "adidas",
  "natura",
  "renner",
  "casas bahia",
  "ponto",
  "fast shop",
  "extra",
  "carrefour",
  "iphone",
  "macbook",
  "ipad",
] as const;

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
  "loja desconhecida",
  "site novo sem reputação",
] as const;
