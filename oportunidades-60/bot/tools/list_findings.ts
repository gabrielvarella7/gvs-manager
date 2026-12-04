import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

const INDEX_KEY = "findings:index";

export default defineTool({
  description: prompt`
    Lista oportunidades já salvas que passaram o balizador R$60/h online.
    Use para responder "o que você achou?" ou resumir a última varredura.
  `,
  effect: "read",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(50).optional().default(10),
  }),
  async execute({ limit }, ctx) {
    const index = ((await ctx.host.kv.get(INDEX_KEY)) as string[] | null) ?? [];
    const ids = index.slice(0, limit);
    const findings = [];
    for (const id of ids) {
      const item = await ctx.host.kv.get(id);
      if (item) findings.push(item);
    }
    return {
      count: findings.length,
      totalIndexed: index.length,
      findings,
    };
  },
});
