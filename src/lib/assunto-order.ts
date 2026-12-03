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

/** Nomes na ordem atual; insere `novo` logo antes do índice `beforeIndex` (0-based). */
export function insertAssuntoAbove(
  nomes: string[],
  beforeIndex: number,
  novo: string,
): string[] {
  if (beforeIndex < 0 || beforeIndex >= nomes.length) {
    throw new RangeError("beforeIndex fora da lista");
  }
  const next = nomes.slice();
  next.splice(beforeIndex, 0, novo);
  return next;
}

/** Rótulos `1- …`, `2- …` após inserção acima. */
export function labelsAfterInsertAboveAt(
  nomes: string[],
  beforeIndex: number,
  novo: string,
): string[] {
  return insertAssuntoAbove(nomes, beforeIndex, novo).map(
    (nome, i) => `${i + 1}- ${nome}`,
  );
}

/** Insere novos nomes no início (colar acima); ordem dos novos é preservada. */
export function insertAssuntosAbove(
  existentes: string[],
  novos: string[],
): string[] {
  return [...novos, ...existentes];
}

/** Rótulos após colar acima. */
export function labelsAfterInsertAbove(
  existentes: string[],
  novos: string[],
): string[] {
  return insertAssuntosAbove(existentes, novos).map(
    (nome, i) => `${i + 1}- ${nome}`,
  );
}

/**
 * Remove assuntos pelos índices 0-based; renumeração visual é a nova posição.
 * Índices inválidos / duplicados são ignorados.
 */
export function removeAssuntosAt(
  nomes: string[],
  indices: number[],
): string[] {
  const drop = new Set(
    indices.filter((i) => Number.isInteger(i) && i >= 0 && i < nomes.length),
  );
  return nomes.filter((_, i) => !drop.has(i));
}

/** Rótulos `1- …` após exclusão em lote. */
export function labelsAfterRemoveAssuntos(
  nomes: string[],
  indices: number[],
): string[] {
  return removeAssuntosAt(nomes, indices).map(
    (nome, i) => `${i + 1}- ${nome}`,
  );
}
