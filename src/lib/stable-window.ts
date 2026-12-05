/**
 * First index to show so the board fills cell by cell like the game: rounds keep their
 * place, and when the board is full the oldest whole column leaves at once (never a
 * one-cell shift that makes every bead jump).
 */
export function stableStart(
  ids: readonly string[],
  anchor: string | null,
  max: number,
  step: number,
): number {
  const n = ids.length;
  let start = anchor ? ids.indexOf(anchor) : -1;
  if (start < 0) {
    // First render or a gap: align so the newest column is the one still filling.
    const keep = Math.min(n, max - ((max - (n % step)) % step || 0));
    start = Math.max(0, n - (n <= max ? n : keep));
  }
  while (n - start > max) start += step;
  return start;
}
