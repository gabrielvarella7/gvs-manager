/**
 * Parse de “Colar lista”: uma linha não vazia = um item.
 * Remove prefixo visual `N- ` / `N – ` se o usuário colar texto já numerado.
 * Também limpa OCR de prints LMS (professor, chrome da UI).
 */

const LEADING_ORDER = /^\d+\s*[-–—.]\s*/;

/** Uma linha não vazia (após trim + strip de `N-`) = um nome; ordem da lista. */
export function parseAssuntoLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LEADING_ORDER, "").trim())
    .filter(Boolean);
}

const PROFESSOR_LINE =
  /^(prof\.?a?\.?|professor(?:a)?|profa\.?)\b/i;

/** Linhas de chrome típicas de LMS / captura de tela. */
const CHROME_LINE =
  /^(meus cursos|buscar|conte[uú]do|aulas?|progresso|continuar|voltar|in[ií]cio|home|menu|filtrar|ordenar|ver tudo|ver mais|carregar mais|pr[oó]xim[oa]|anterior|p[aá]gina|aula\s*\d+|m[oó]dulo|disciplina|turma|curso|lms|plataforma|scorepulse|gvs)\b/i;

/** Só um número de índice da lista (1, 01, 12.). */
const BARE_INDEX = /^\d{1,3}[.)]?$/;

/** Lixo curto / símbolos de UI. */
const NOISE_ONLY = /^[\W_]+$/;

/** Círculo/índice da lista mal lido pelo OCR (“O NR-10”, “® NR-35”). */
const LEADING_OCR_BULLET =
  /^([A-Za-z0-9]|[®©•●◦▪▫■□◆◇★☆►▸➤\-–—])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÀÈÌÒÙ0-9])/;

function normalizeOcrLine(rawLine: string): string {
  let line = rawLine.replace(/\s+/g, " ").trim();
  // Repete: OCR às vezes empilha glifos (“O ® NR-10”).
  for (let i = 0; i < 3; i++) {
    const next = line.replace(LEADING_OCR_BULLET, "");
    if (next === line) break;
    line = next.trim();
  }
  return line;
}

function isDiscardableLmsLine(line: string): boolean {
  if (!line) return true;
  if (BARE_INDEX.test(line)) return true;
  if (NOISE_ONLY.test(line)) return true;
  if (PROFESSOR_LINE.test(line)) return true;
  if (CHROME_LINE.test(line)) return true;
  // Percentuais / progresso sozinhos
  if (/^\d{1,3}\s*%$/.test(line)) return true;
  // Duração / tempo típico de aula
  if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(line)) return true;
  return false;
}

/**
 * Extrai nomes de assuntos a partir de texto OCR de print LMS.
 * Mantém títulos (ex.: NR-10…); remove Prof., índices soltos e chrome.
 * Resultado: uma linha por assunto, sem prefixo visual N- (UI numera depois).
 */
export function extractAssuntosFromOcr(raw: string): string[] {
  const kept: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = normalizeOcrLine(rawLine);
    if (isDiscardableLmsLine(line)) continue;
    kept.push(line);
  }
  return parseAssuntoLines(kept.join("\n"));
}
