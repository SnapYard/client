import { serverTimestamp } from 'firebase/database'
import { tidyWords } from './messages.ts'

/**
 * Whom we have blocked. A block lets nobody read the other's name, or anyone could follow a name by blocking its owner.
 * So the name that they had is kept with it. Older blocks are only the time.
 */
export type Blocks = Record<string, number | { at: number; name: string }>
export interface Blocked {
  uid: string
  /** What they were called when we blocked them. Empty in an older block. */
  name: string
  /** When we blocked them. */
  at: number
}
/** What is written to block somebody of this name. */
export function blockOf(name: unknown) {
  const known = tidyWords(name, 16),
    at = serverTimestamp()
  return known ? { at, name: known } : at
}
/** By name, and then those without one, the latest first. */
export const blockedOnes = (all: Blocks | null | undefined): Blocked[] =>
  Object.entries(all ?? {})
    .map(([uid, v]) =>
      typeof v === 'number' ? { uid, name: '', at: v } : { uid, name: tidyWords(v.name, 16), at: Number(v.at) || 0 },
    )
    .sort((a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name) || b.at - a.at)
