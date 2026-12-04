import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke", "deal"],
  description: "Scores a half-price trusted-brand TV deal as kind=deal.",
  async test(t) {
    await t.send(
      "Tem uma TV Samsung 55\" de R$3000 por R$1500 na Magazine Luiza hoje. É 100% online, leva uns 20 minutos. Avalie como deal e salve se passar.",
    );
    t.succeeded();
    t.calledTool("score_opportunity", {
      input: (input) =>
        typeof input === "object" &&
        input !== null &&
        "kind" in input &&
        (input as { kind?: string }).kind === "deal",
    });
  },
});
