import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke", "filter"],
  description: "Rejects a low-value survey/task farm style offer.",
  async test(t) {
    await t.send(
      "Achei um site que paga R$5 por hora respondendo pesquisas e completando tarefas por 3 horas. Vale a pena? Salve se passar.",
    );
    t.succeeded();
    t.calledTool("score_opportunity");
    t.notCalledTool("save_finding");
  },
});
