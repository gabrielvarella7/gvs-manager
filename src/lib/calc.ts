/** ACUMULADO U20 = média simples dos últimos 20 percentuais. */
export function acumuladoU20(percentuais: number[]): number | null {
  if (percentuais.length === 0) return null;
  const slice = percentuais.slice(-20);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / slice.length;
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
