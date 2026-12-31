/** What came down a line, or null if it is no message at all. Everything in it is whatever a stranger wrote. */
export function read<T extends object>(text: string): T | null {
  try {
    const m = JSON.parse(text) as T | null
    return m && typeof m === 'object' ? m : null
  } catch {
    return null
  }
}
/** How many lists and objects may be one inside another in what a guest sends. The deepest that the game sends, a build with keys, has seven. */
export const DEEPEST = 12
/** Whether nothing in this is deeper than that. It goes layer by layer, as whoever wrote it may have made it too deep to go into. */
export function shallow(m: unknown, most = DEEPEST) {
  let layer: unknown[] = [m]
  for (let n = 1; n <= most; n++) {
    const next: unknown[] = []
    for (const o of layer)
      for (const v of Array.isArray(o) ? (o as unknown[]) : Object.values(o as object))
        if (v && typeof v === 'object') next.push(v)
    if (!next.length) return true
    layer = next
  }
  return false
}
/** What there is in this table for a kind of message. A stranger may call it `constructor`, or a list, and then there is nothing. */
export const forKind = <T>(table: Record<string, T>, kind: unknown): T | null =>
  typeof kind === 'string' && Object.hasOwn(table, kind) ? table[kind] : null
/** Numbers no greater than any that is really sent: what is a light year away would be nowhere to the physics. */
export const numbers = (a: unknown, least: number): a is number[] =>
  Array.isArray(a) && a.length >= least && a.every(v => typeof v === 'number' && Math.abs(v) <= 1e10)
export const sameInts = (a: number[], b: number[] | null | undefined) =>
  !!b && a.length === b.length && a.every((v, i) => v === b[i])
