import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { scoreOpportunity } from "../lib/score.js";

type Finding = {
  id: string;
  title: string;
  url: string;
  netGainBrl: number;
  effortMinutes: number;
  brlPerHour: number;
  action: string;
  caveats: string;
  sourceId?: string;
  savedAt: string;
};

const INDEX_KEY = "findings:index";

function findingId(title: string, url: string): string {
  const base = `${title.trim().toLowerCase()}|${url.trim().toLowerCase()}`;
  let hash = 0;
  for (let i = 0; i < base.length; i++) {
    hash = (hash * 31 + base.charCodeAt(i)) >>> 0;
  }
  return `finding:${hash.toString(16)}`;
}

export default defineTool({
  description: prompt`
    Salva uma oportunidade que JÁ passou em score_opportunity (passes=true).
    Deduplica por título+URL em host.kv. Não salve se o score falhou.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    title: z.string().min(3),
    url: z.string().url(),
    netGainBrl: z.number().nonnegative(),
    effortMinutes: z.number().positive(),
    action: z.string().min(5),
    caveats: z.string().default(""),
    sourceId: z.string().optional(),
    requiresOfflineNetwork: z.boolean().default(false),
    requiresTiedCapitalBrl: z.number().nonnegative().optional().default(0),
    category: z.string().optional(),
  }),
  async execute(input, ctx) {
    const scored = scoreOpportunity({
      netGainBrl: input.netGainBrl,
      effortMinutes: input.effortMinutes,
      requiresOfflineNetwork: input.requiresOfflineNetwork,
      requiresTiedCapitalBrl: input.requiresTiedCapitalBrl,
      category: input.category,
    });
    if (!scored.passes) {
      return {
        saved: false,
        reason: "Rejeitado pelo balizador",
        scored,
      };
    }

    const id = findingId(input.title, input.url);
    const existing = await ctx.host.kv.get(id);
    if (existing) {
      return { saved: false, reason: "Já existia (dedupe)", id, finding: existing };
    }

    const finding: Finding = {
      id,
      title: input.title,
      url: input.url,
      netGainBrl: input.netGainBrl,
      effortMinutes: input.effortMinutes,
      brlPerHour: scored.brlPerHour,
      action: input.action,
      caveats: input.caveats,
      sourceId: input.sourceId,
      savedAt: new Date().toISOString(),
    };
    await ctx.host.kv.put(id, finding);

    const index = ((await ctx.host.kv.get(INDEX_KEY)) as string[] | null) ?? [];
    if (!index.includes(id)) {
      index.unshift(id);
      await ctx.host.kv.put(INDEX_KEY, index.slice(0, 200));
    }

    return { saved: true, id, finding };
  },
});
