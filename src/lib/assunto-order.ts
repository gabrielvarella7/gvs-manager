/**
 * Ordem visual dos assuntos: UI mostra `N- Nome` pela posição na lista
 * (sort_order), sem número no nome persistido.
 */

/** Nomes na ordem atual; insere `novo` logo após o índice `afterIndex` (0-based). */
export function insertAssuntoBelow(
  nomes: string[],
  afterIndex: number,
  novo: string,
): string[] {
  if (afterIndex < -1 || afterIndex >= nomes.length) {
    throw new RangeError("afterIndex fora da lista");
  }
  const next = nomes.slice();
  next.splice(afterIndex + 1, 0, novo);
  return next;
}

/** Rótulos `1- …`, `2- …` após inserção abaixo. */
export function labelsAfterInsertBelow(
  nomes: string[],
  afterIndex: number,
  novo: string,
): string[] {
  return insertAssuntoBelow(nomes, afterIndex, novo).map(
    (nome, i) => `${i + 1}- ${nome}`,
  );
}
