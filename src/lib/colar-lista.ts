/**
 * Parse de “Colar lista”: uma linha não vazia = um item.
 * Remove prefixo visual `N- ` / `N – ` se o usuário colar texto já numerado.
 * Também limpa OCR de prints LMS (professor, chrome da UI) e verifica títulos.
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

/** Confiança abaixo disso → destacar na revisão (0–100). */
export const OCR_LOW_CONFIDENCE = 72;

export type OcrTitleLine = {
  /** Título após strip de chrome, antes da verificação. */
  raw: string;
  /** Título após normalizar NR + acentos confiáveis. */
  verified: string;
  /** Confiança da linha OCR (0–100), se disponível. */
  confidence: number | null;
  lowConfidence: boolean;
  /** true se a verificação alterou o texto. */
  changed: boolean;
};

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
  // “Prof. Nome” colado no fim do título
  if (/\bprof\.?\s+[A-Za-zÀ-ÿ]/i.test(line) && /^prof/i.test(line.trim())) {
    return true;
  }
  return false;
}

/** Remove “Prof. …” grudado no fim de um título OCR. */
function stripTrailingProfessor(line: string): string {
  return line
    .replace(
      /\s+[–—-]?\s*(?:prof\.?a?\.?|professor(?:a)?|profa\.?)\s+.+$/i,
      "",
    )
    .trim();
}

/**
 * Corrige códigos NR mal lidos pelo OCR → `NR NN` (espaço + 2 dígitos).
 * Ex.: NRO5 / NROS / NR OS / NR-05 / NR05 → NR 05
 */
export function normalizeNrCode(text: string): string {
  return text.replace(
    /\bN\s*R[\s\-–—._]*([O0S5\d]{1,3})(?=\b|[^\w]|$)/gi,
    (full, digitsRaw: string) => {
      const mapped = digitsRaw
        .toUpperCase()
        .replace(/O/g, "0")
        .replace(/S/g, "5")
        .replace(/\D/g, "");
      if (!mapped) return full;
      // Limita a 2 dígitos típicos de NR (01–99); se 3, pega os 2 últimos.
      const num = mapped.length > 2 ? mapped.slice(-2) : mapped.padStart(2, "0");
      return `NR ${num}`;
    },
  );
}

/**
 * Acentos / grafias confiáveis em títulos de NR / CIPA (só quando o match é claro).
 * Não inventa palavras fora deste dicionário.
 */
const ACCENT_FIXES: Array<[RegExp, string]> = [
  [/\bcomissio\b/gi, "Comissão"],
  [/\bcomissao\b/gi, "Comissão"],
  [/\bcomissoes\b/gi, "Comissões"],
  [/\bseguranca\b/gi, "Segurança"],
  [/\binstalacoes\b/gi, "Instalações"],
  [/\bservicos\b/gi, "Serviços"],
  [/\bmaquinas\b/gi, "Máquinas"],
  [/\bequipamentos\b/gi, "Equipamentos"],
  [/\beletricidade\b/gi, "Eletricidade"],
  [/\bcomiss[aã]o\s+interna\b/gi, "Comissão Interna"],
  [/\bpreven[cç][aã]o\b/gi, "Prevenção"],
  [/\bacidentes\b/gi, "Acidentes"],
];

/** OCR costuma ler “III” como “Ill” / “lll” depois de CIPA. */
function restoreCipaRoman(text: string): string {
  return text.replace(/\b(CIPA)\s+([Il1|]{1,4})\b/gi, (_full, cipa: string, rom: string) => {
    const n = rom.replace(/[l1|]/gi, "I").replace(/i/g, "I").length;
    const map: Record<number, string> = { 1: "I", 2: "II", 3: "III", 4: "IV" };
    const fixed = map[n];
    if (!fixed) return `${cipa} ${rom}`;
    return `${cipa} ${fixed}`;
  });
}

export function restoreConfidentAccents(text: string): string {
  let out = text;
  for (const [re, replacement] of ACCENT_FIXES) {
    out = out.replace(re, (match) => {
      // Preserva caixa se o original era tudo minúsculo / tudo maiúsculo.
      if (match === match.toUpperCase() && match.length > 1) {
        return replacement.toUpperCase();
      }
      if (match === match.toLowerCase()) {
        return replacement.toLowerCase();
      }
      return replacement;
    });
  }
  out = restoreCipaRoman(out);
  return out;
}

/** Índice do círculo colado (“oO NR…”, “OO NR…”, “Il NR…”). */
const LEADING_OCR_GLUED =
  /^([oO0°º]{1,3}|[Il1|]{1,3})\s+(?=N\s*R\b)/i;

/** Camada de verificação pós-OCR: NR + acentos + strip Prof. residual. */
export function verifyOcrTitle(
  rawTitle: string,
  confidence: number | null = null,
): OcrTitleLine {
  const raw = stripTrailingProfessor(rawTitle.replace(/\s+/g, " ").trim());
  let verified = raw;
  // Junk do círculo da lista fica no “bruto”; some só no verificado.
  for (let i = 0; i < 3; i++) {
    const next = verified.replace(LEADING_OCR_GLUED, "").trim();
    if (next === verified) break;
    verified = next;
  }
  verified = normalizeNrCode(verified);
  verified = restoreConfidentAccents(verified);
  verified = verified.replace(/\s+/g, " ").trim();
  const lowConfidence =
    confidence != null && Number.isFinite(confidence)
      ? confidence < OCR_LOW_CONFIDENCE
      : false;
  return {
    raw,
    verified,
    confidence: confidence != null && Number.isFinite(confidence) ? confidence : null,
    lowConfidence,
    changed: raw !== verified,
  };
}

export function verifyOcrTitles(
  titles: Array<{ text: string; confidence?: number | null }>,
): OcrTitleLine[] {
  return titles.map((t) => verifyOcrTitle(t.text, t.confidence ?? null));
}

/**
 * Extrai nomes de assuntos a partir de texto OCR de print LMS.
 * Mantém títulos (ex.: NR 05…); remove Prof., índices soltos e chrome.
 * Aplica verificação (NR + acentos) antes de devolver.
 * Resultado: uma linha por assunto, sem prefixo visual N- (UI numera depois).
 */
export function extractAssuntosFromOcr(raw: string): string[] {
  return extractAssuntosFromOcrDetailed(raw).map((l) => l.verified);
}

/**
 * Como extractAssuntosFromOcr, mas com metadados de verificação / confiança.
 * `lineConfidences` alinha por índice às linhas brutas do OCR (mesmo split \n).
 */
export function extractAssuntosFromOcrDetailed(
  raw: string,
  lineConfidences?: Array<number | null | undefined>,
): OcrTitleLine[] {
  const kept: OcrTitleLine[] = [];
  const rawLines = raw.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const line = normalizeOcrLine(rawLines[i] ?? "");
    if (isDiscardableLmsLine(line)) continue;
    const withoutOrder = line.replace(LEADING_ORDER, "").trim();
    if (!withoutOrder) continue;
    const conf = lineConfidences?.[i];
    kept.push(
      verifyOcrTitle(
        withoutOrder,
        conf === undefined ? null : conf,
      ),
    );
  }
  return kept;
}
