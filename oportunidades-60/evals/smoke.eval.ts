import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "Scores a PIX-match deal and saves only when it passes.",
  async test(t) {
    await t.send(
      "Avalie esta oportunidade: Mercado Pago match — faço um PIX de R$80 e recebo R$80 de volta em 10 minutos, 100% no app. Se passar no balizador, salve.",
    );
    t.succeeded();
    t.calledTool("score_opportunity");
  },
});
