import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { SOURCES, TRUSTED_NAMES } from "../lib/sources.js";

export default defineTool({
  description: prompt`
    Lista as fontes online curadas: retail/marcas, agregadores de pechincha,
    fintech, cashback e pesquisas. Use no início de uma varredura.
  `,
  effect: "read",
  inputSchema: z.object({
    category: z
      .enum([
        "fintech",
        "cashback",
        "research",
        "promo_agg",
        "retail",
        "official",
        "all",
      ])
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
      trustedNamesHint: TRUSTED_NAMES,
      note: "Priorize retail + promo_agg para deals; fintech/research para earn.",
    };
  },
});
