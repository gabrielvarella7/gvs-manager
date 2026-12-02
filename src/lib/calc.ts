/** Bloco de histórico usado no U20 / médias ponderadas. */
export type BlocoScore = {
  acertos: number;
  quantidade: number;
};

/** Alvo de questões da janela U20 (blocos inteiros até atingir). */
export const U20_QUESTOES = 20;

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
 * Janela U20 por questões: do mais recente ao mais antigo, inclui blocos
 * inteiros até a soma dos totais atingir ≥ {@link U20_QUESTOES}.
 * Inclui o bloco que estoura o alvo; nunca corta no meio. Dropa os mais antigos.
 * `blocos` em ordem cronológica (mais antigo → mais recente).
 */
export function janelaU20(blocos: BlocoScore[]): BlocoScore {
  let acertos = 0;
  let quantidade = 0;
  for (let i = blocos.length - 1; i >= 0; i--) {
    const b = blocos[i]!;
    acertos += b.acertos;
    quantidade += b.quantidade;
    if (quantidade >= U20_QUESTOES) break;
  }
  return { acertos, quantidade };
}

/**
 * ACUMULADO U20 = razão ponderada da janela por questões
 * (sum acertos / sum totais × 100 na janela), nunca média dos %.
 */
export function acumuladoU20(blocos: BlocoScore[]): number | null {
  if (blocos.length === 0) return null;
  return razaoPonderada([janelaU20(blocos)]);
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

/* ── Domínio da matéria (camada aparte da média U20) ───────────────────── */

/**
 * Fração da `meta: N` (piso de volume do tópico) exigida para elegibilidade.
 * Default: 50% do lifetime total ≥ meta. Ajuste fácil aqui.
 */
export const DOMINIO_VOLUME_FRACAO = 0.5;

/** Média U20 do tópico mínima para contar como dominado (%). */
export const DOMINIO_MEDIA_MIN = 70;

export type DominioTopicoInput = {
  /** Soma lifetime das questões do tópico. */
  total: number;
  /** Média U20 ponderada atual do tópico (inalterada). */
  media: number | null;
  /** Qtd. de assuntos — define `meta: N` via {@link minVolumeEstimado}. */
  qtdAssuntos: number;
};

export type DominioMateria = {
  /** (dominados / N) × 100; 0 se não há tópicos. */
  percentual: number;
  dominados: number;
  totalTopicos: number;
};

/**
 * Volume elegível: total lifetime ≥ {@link DOMINIO_VOLUME_FRACAO} × meta:N.
 * Sem assuntos (meta null) → não elegível.
 */
export function topicoElegivelVolume(
  total: number,
  qtdAssuntos: number,
  fracao: number = DOMINIO_VOLUME_FRACAO,
): boolean {
  const meta = minVolumeEstimado(qtdAssuntos);
  if (meta === null) return false;
  const limiar = meta * fracao;
  return total >= limiar;
}

/** Tópico dominado: elegível em volume E média U20 ≥ {@link DOMINIO_MEDIA_MIN}. */
export function topicoDominado(input: DominioTopicoInput): boolean {
  if (input.media === null || Number.isNaN(input.media)) return false;
  if (input.media < DOMINIO_MEDIA_MIN) return false;
  return topicoElegivelVolume(input.total, input.qtdAssuntos);
}

/**
 * Domínio da matéria: cada tópico dominado vale 100/N %.
 * Tópicos inelegíveis ou com média &lt; 70% não somam.
 */
export function dominioMateria(topicos: DominioTopicoInput[]): DominioMateria {
  const totalTopicos = topicos.length;
  if (totalTopicos === 0) {
    return { percentual: 0, dominados: 0, totalTopicos: 0 };
  }
  const dominados = topicos.filter(topicoDominado).length;
  return {
    percentual: (dominados / totalTopicos) * 100,
    dominados,
    totalTopicos,
  };
}

/** Linha curta PT-BR: "Domínio 30% (3/10)". Null se não há tópicos. */
export function formatDominio(d: DominioMateria | null | undefined): string | null {
  if (!d || d.totalTopicos <= 0) return null;
  const pct = Number.isInteger(d.percentual)
    ? String(d.percentual)
    : d.percentual.toFixed(1).replace(".", ",");
  return `Domínio ${pct}% (${d.dominados}/${d.totalTopicos})`;
}
