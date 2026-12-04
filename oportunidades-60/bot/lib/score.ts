export const MIN_BRL_PER_HOUR = 60;
export const MIN_DEAL_SAVINGS_BRL = 60;
export const MIN_DEAL_DISCOUNT_PCT = 35;
export const MAX_EFFORT_HOURS = 1;

export type OpportunityKind = "earn" | "deal";

export type ScoreInput = {
  kind?: OpportunityKind;
  /** For earn: net cash gained. For deal: estimated real savings vs fair/recent price. */
  netGainBrl: number;
  effortMinutes: number;
  requiresOfflineNetwork: boolean;
  requiresTiedCapitalBrl?: number;
  category?: string;
  /** deal-only: percent off vs reference price (0-100). */
  discountPct?: number;
  /** deal-only: brand or retailer is widely trusted (Samsung, Magalu, Amazon, Apple…). */
  trustedBrandOrRetailer?: boolean;
  brandOrRetailer?: string;
};

export type ScoreResult = {
  passes: boolean;
  kind: OpportunityKind;
  brlPerHour: number;
  reasons: string[];
  filters: {
    minBrlPerHour: number;
    minDealSavingsBrl: number;
    minDealDiscountPct: number;
    maxEffortHours: number;
    onlineOnly: true;
  };
};

export function scoreOpportunity(input: ScoreInput): ScoreResult {
  const kind: OpportunityKind = input.kind ?? "earn";
  const reasons: string[] = [];
  const effortHours = Math.max(input.effortMinutes, 1) / 60;
  const brlPerHour =
    Math.round((input.netGainBrl / effortHours) * 100) / 100;

  if (input.requiresOfflineNetwork) {
    reasons.push("Requer rede offline (fora do escopo: só internet).");
  }
  if (input.effortMinutes > MAX_EFFORT_HOURS * 60) {
    reasons.push(`Esforço estimado > ${MAX_EFFORT_HOURS}h.`);
  }

  const junk = (input.category ?? "").toLowerCase();
  if (
    junk.includes("survey") ||
    junk.includes("moeda") ||
    junk.includes("tarefa") ||
    junk.includes("click")
  ) {
    reasons.push("Categoria na blacklist (survey/tarefas/moedas).");
  }

  if (kind === "deal") {
    if (!input.trustedBrandOrRetailer) {
      reasons.push(
        "Deal exige marca/loja confiável (ex.: Magalu, Amazon, Apple, Samsung).",
      );
    }
    if (input.netGainBrl < MIN_DEAL_SAVINGS_BRL) {
      reasons.push(
        `Economia estimada R$${input.netGainBrl} abaixo do piso R$${MIN_DEAL_SAVINGS_BRL}.`,
      );
    }
    const discount = input.discountPct ?? 0;
    if (discount < MIN_DEAL_DISCOUNT_PCT && input.netGainBrl < 200) {
      reasons.push(
        `Desconto ${discount}% fraco (mín. ${MIN_DEAL_DISCOUNT_PCT}% salvo economia ≥ R$200).`,
      );
    }
    if (brlPerHour < MIN_BRL_PER_HOUR) {
      reasons.push(
        `Economia/hora R$${brlPerHour} abaixo do balizador R$${MIN_BRL_PER_HOUR}/h.`,
      );
    }
  } else {
    if (input.netGainBrl < MIN_BRL_PER_HOUR && effortHours <= 1) {
      reasons.push(
        `Ganho líquido R$${input.netGainBrl} abaixo do piso R$${MIN_BRL_PER_HOUR} em ≤1h.`,
      );
    } else if (brlPerHour < MIN_BRL_PER_HOUR) {
      reasons.push(
        `R$${brlPerHour}/h abaixo do balizador R$${MIN_BRL_PER_HOUR}/h.`,
      );
    }
    if ((input.requiresTiedCapitalBrl ?? 0) > input.netGainBrl * 5) {
      reasons.push(
        "Capital preso alto demais em relação ao ganho (ROI/hora fraco).",
      );
    }
  }

  return {
    passes: reasons.length === 0 && brlPerHour >= MIN_BRL_PER_HOUR,
    kind,
    brlPerHour,
    reasons,
    filters: {
      minBrlPerHour: MIN_BRL_PER_HOUR,
      minDealSavingsBrl: MIN_DEAL_SAVINGS_BRL,
      minDealDiscountPct: MIN_DEAL_DISCOUNT_PCT,
      maxEffortHours: MAX_EFFORT_HOURS,
      onlineOnly: true,
    },
  };
}
