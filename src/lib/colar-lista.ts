/**
 * Parse de “Colar lista”: uma linha não vazia = um item.
 * Remove prefixo visual `N- ` / `N – ` se o usuário colar texto já numerado.
 */

const LEADING_ORDER = /^\d+\s*[-–—.]\s*/;

/** Uma linha não vazia (após trim + strip de `N-`) = um nome; ordem da lista. */
export function parseAssuntoLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LEADING_ORDER, "").trim())
    .filter(Boolean);
}
