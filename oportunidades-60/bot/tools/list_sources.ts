import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { SOURCES } from "../lib/sources.js";

export default defineTool({
  description: prompt`
    Lista as fontes online curadas para caçar oportunidades no Brasil.
    Use no início de uma varredura antes de fetch_page.
  `,
  effect: "read",
  inputSchema: z.object({
    category: z
      .enum(["fintech", "cashback", "research", "promo_agg", "official", "all"])
      .optional()
      .default("all"),
  }),
  async execute({ category }) {
    const items =
      category === "all"
        ? SOURCES
        : SOURCES.filter((s) => s.category === category);
    return {
      count: items.length,
      sources: items,
      note: "Só fontes online. Ignore blogs de renda-extra/tarefas.",
    };
  },
});
