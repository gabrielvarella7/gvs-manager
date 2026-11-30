/** Bloco de histórico usado no U20 / médias ponderadas. */
export type BlocoScore = {
  acertos: number;
  quantidade: number;
};

/**
 * Razão ponderada: sum(acertos) / sum(quantidades) × 100.
 * Nunca média de percentuais. Null se lista vazia ou total 0.
 */
export function razaoPonderada(blocos: BlocoScore[]): number | null {
  if (blocos.length === 0) return null;
  let acertos = 0;
  let total = 0;
  for (const b of blocos) {
    acertos += b.acertos;
    total += b.quantidade;
  }
  if (total <= 0) return null;
  return (acertos / total) * 100;
}

/**
 * ACUMULADO U20 = razão ponderada dos últimos ≤20 blocos
 * (sum acertos / sum totais × 100), nunca média dos %.
 */
export function acumuladoU20(blocos: BlocoScore[]): number | null {
  if (blocos.length === 0) return null;
  return razaoPonderada(blocos.slice(-20));
}

/** Soma acertos/quantidades dos últimos ≤20 blocos (janela U20). */
export function janelaU20(blocos: BlocoScore[]): BlocoScore {
  const slice = blocos.slice(-20);
  let acertos = 0;
  let quantidade = 0;
  for (const b of slice) {
    acertos += b.acertos;
    quantidade += b.quantidade;
  }
  return { acertos, quantidade };
}

/** Média aritmética simples; null se lista vazia. */
export function mediaSimples(valores: number[]): number | null {
  if (valores.length === 0) return null;
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}

export function percentualEntrada(acertos: number, quantidade: number): number {
  return (acertos / quantidade) * 100;
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1).replace(".", ",")}%`;
}

/** Absolutos (≥2 dígitos): 5 → "05", 15 → "15", 100 → "100". */
export function formatAbs(value: number): string {
  const n = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return String(n).padStart(2, "0");
}

/**
 * Piso do Volume Total Estimado (aba Estratégia), pela qtd. de assuntos no tópico.
 * 1–6 → 30 · 7–12 → 140 · 13–30 → 195 · >30 → 300. Sem assuntos → null.
 */
export function minVolumeEstimado(qtdAssuntos: number): number | null {
  const n = Number.isFinite(qtdAssuntos) ? Math.max(0, Math.trunc(qtdAssuntos)) : 0;
  if (n <= 0) return null;
  if (n <= 6) return 30;
  if (n <= 12) return 140;
  if (n <= 30) return 195;
  return 300;
}

/** Questões/PDF para atingir o piso: ceil(min / assuntos). Sem assuntos → null. */
export function minQuestoesPorPdf(qtdAssuntos: number): number | null {
  const min = minVolumeEstimado(qtdAssuntos);
  if (min === null) return null;
  const n = Math.trunc(qtdAssuntos);
  return Math.ceil(min / n);
}

export function scoreTone(value: number | null | undefined): "ok" | "low" | "empty" {
  if (value === null || value === undefined || Number.isNaN(value)) return "empty";
  return value >= 70 ? "ok" : "low";
}
