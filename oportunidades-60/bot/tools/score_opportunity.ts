import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { scoreOpportunity } from "../lib/score.js";

export default defineTool({
  description: prompt`
    Aplica o balizador determinístico.
    kind=earn: ganho líquido ≥ R$60 por ≤1h (PIX match, pesquisa, indicação online).
    kind=deal: promoção/upgrade de marca ou loja confiável com economia ≥ R$60,
    desconto forte (≥35% ou economia ≥ R$200) e ≤1h — ex. TV metade do preço na Magalu/Amazon.
    Chame SEMPRE antes de save_finding. Se passes=false, não salve.
  `,
  effect: "read",
  inputSchema: z.object({
    title: z.string().min(3),
    kind: z.enum(["earn", "deal"]).optional().default("earn"),
    netGainBrl: z.number().nonnegative(),
    effortMinutes: z.number().positive().max(24 * 60),
    requiresOfflineNetwork: z.boolean().default(false),
    requiresTiedCapitalBrl: z.number().nonnegative().optional().default(0),
    category: z.string().optional(),
    discountPct: z.number().min(0).max(100).optional(),
    trustedBrandOrRetailer: z.boolean().optional().default(false),
    brandOrRetailer: z.string().optional(),
  }),
  async execute(input) {
    const result = scoreOpportunity({
      kind: input.kind,
      netGainBrl: input.netGainBrl,
      effortMinutes: input.effortMinutes,
      requiresOfflineNetwork: input.requiresOfflineNetwork,
      requiresTiedCapitalBrl: input.requiresTiedCapitalBrl,
      category: input.category,
      discountPct: input.discountPct,
      trustedBrandOrRetailer: input.trustedBrandOrRetailer,
      brandOrRetailer: input.brandOrRetailer,
    });
    return {
      title: input.title,
      brandOrRetailer: input.brandOrRetailer ?? null,
      ...result,
    };
  },
});
