export const MIN_BRL_PER_HOUR = 60;
export const MAX_EFFORT_HOURS = 1;

export type ScoreInput = {
  netGainBrl: number;
  effortMinutes: number;
  requiresOfflineNetwork: boolean;
  requiresTiedCapitalBrl?: number;
  category?: string;
};

export type ScoreResult = {
  passes: boolean;
  brlPerHour: number;
  reasons: string[];
  filters: {
    minBrlPerHour: number;
    maxEffortHours: number;
    onlineOnly: true;
  };
};

export function scoreOpportunity(input: ScoreInput): ScoreResult {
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

  const junk = (input.category ?? "").toLowerCase();
  if (
    junk.includes("survey") ||
    junk.includes("moeda") ||
    junk.includes("tarefa") ||
    junk.includes("click")
  ) {
    reasons.push("Categoria na blacklist (survey/tarefas/moedas).");
  }

  return {
    passes: reasons.length === 0 && brlPerHour >= MIN_BRL_PER_HOUR,
    brlPerHour,
    reasons,
    filters: {
      minBrlPerHour: MIN_BRL_PER_HOUR,
      maxEffortHours: MAX_EFFORT_HOURS,
      onlineOnly: true,
    },
  };
}
