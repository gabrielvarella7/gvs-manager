import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { scoreOpportunity } from "../lib/score.js";

export default defineTool({
  description: prompt`
    Aplica o balizador determinístico: ganho líquido ≥ R$60 por ≤1h,
    100% online, sem capital preso absurdo.
    Chame SEMPRE antes de save_finding. Se passes=false, não salve.
  `,
  effect: "read",
  inputSchema: z.object({
    title: z.string().min(3),
    netGainBrl: z.number().nonnegative(),
    effortMinutes: z.number().positive().max(24 * 60),
    requiresOfflineNetwork: z.boolean().default(false),
    requiresTiedCapitalBrl: z.number().nonnegative().optional().default(0),
    category: z.string().optional(),
  }),
  async execute(input) {
    const result = scoreOpportunity({
      netGainBrl: input.netGainBrl,
      effortMinutes: input.effortMinutes,
      requiresOfflineNetwork: input.requiresOfflineNetwork,
      requiresTiedCapitalBrl: input.requiresTiedCapitalBrl,
      category: input.category,
    });
    return {
      title: input.title,
      ...result,
    };
  },
});
