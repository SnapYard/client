import { american } from './spelling.ts'

/**
 * Puts the files of a folder in the order the game lists them: those with an `order` first, the least first, then the rest
 * by name. What is not a group of fields is left out: scripts/check-places.ts says so.
 */
export function inOrder(files: Record<string, unknown>): unknown[] {
  const rank = (v: unknown) => {
    const { order } = v as { order?: unknown }
    return typeof order === 'number' ? order : Infinity
  }
  return Object.entries(files)
    .filter(([, v]) => typeof v === 'object' && v !== null && !Array.isArray(v))
    .sort(([a, x], [b, y]) => (rank(x) < rank(y) ? -1 : rank(x) > rank(y) ? 1 : a < b ? -1 : 1))
    .map(([, v]) => american(v))
}
