// What a guest must know to read a host's world, and the VERSION that it belongs to. `npm run raise` compares it with
// tests/fixtures/version.json and brings both up to date, once for each publish. Publishing refuses until that is done.
import { createHash } from 'node:crypto'
import { COLORS, PARTS } from '../src/core/catalog.ts'
import { MOVES } from '../src/core/emotes.ts'
import { FOE_IDS } from '../src/core/horde.ts'
import { checkIsland } from '../src/core/island.ts'

export const LIST = new URL('./fixtures/version.json', import.meta.url),
  MESSAGES = new URL('../src/net/messages.ts', import.meta.url)

/** In order of their names, so that it does not matter where in the code something stands. Where players tell each other a place in a list and no name, that place is part of the name here. */
export interface Known {
  /** Each piece, and how many bodies it has: a guest refuses a world with a strange piece, or one with more or fewer. */
  pieces: string[]
  colors: string[]
  /** One strange gesture, and the whole list of who is doing what is left out. */
  emotes: string[]
  /** A strange foe is left out, so nobody sees what is hitting them. */
  foes: string[]
  /** The fields of an island's file, which the host sends. An island with a strange one does not open. */
  fields: string[]
}
export interface Recorded extends Known {
  version: number
  mark: string
}
const placed = (names: readonly string[]) => names.map((n, i) => `${String(i).padStart(3, '0')} ${n}`)
/** The checker names the fields it knows when it meets one that it does not. */
function fields() {
  const said = checkIsland({ '?': 0 }).find(w => w.includes('There is: '))
  if (!said) throw new Error('checkIsland no longer names its fields: see fields() in tests/version-list.ts')
  return said.split('There is: ')[1].split(', ')
}
export const known = (): Known => ({
  pieces: PARTS.map(p => (p.links === 1 ? p.id : `${p.id} (${p.links} bodies)`)).sort(),
  colors: placed(COLORS.map(c => c.name)),
  emotes: [...MOVES].sort(),
  foes: placed(FOE_IDS),
  fields: fields().sort(),
})
const KINDS = ['pieces', 'colors', 'emotes', 'foes', 'fields'] as const
/** Differs for every two lists. So two branches that each add something never merge into one by themselves. */
export const markOf = (k: Known) =>
  createHash('sha256')
    .update(JSON.stringify(KINDS.map(n => k[n])))
    .digest('hex')
    .slice(0, 16)
/** What has been recorded, or null if it cannot be read, as after a merge that stopped there. */
export function read(text: string): Recorded | null {
  try {
    const r = JSON.parse(text) as Recorded
    return Number.isInteger(r.version) && KINDS.every(n => Array.isArray(r[n])) ? r : null
  } catch {
    return null
  }
}
export const versionIn = (source: string) => Number(/^export const VERSION = (\d+)$/m.exec(source)?.[1])

const TODO =
  'Run `npm run raise`: it raises VERSION in src/net/messages.ts if that is still to be done, and writes tests/fixtures/version.json again. Commit both files, and never edit version.json by hand.'
/** What is wrong, with what to do about it, or nothing. */
export function wrong(now: Known, version: number, r: Recorded | null): string {
  if (!r) return `tests/fixtures/version.json cannot be read. ${TODO}`
  const changes = KINDS.flatMap(n => [
    ...now[n].filter(x => !r[n].includes(x)).map(x => `${n}: ${x} is new`),
    ...r[n].filter(x => !now[n].includes(x)).map(x => `${n}: ${x} is gone`),
  ])
  if (changes.length || r.mark !== markOf(now))
    return `What a guest must know to read a world has changed since VERSION ${r.version}. ${TODO}\n${changes.join('\n') || 'Two changes were merged into one list.'}`
  return version === r.version ? '' : `VERSION is ${version}, and version.json belongs to ${r.version}. ${TODO}`
}
/** Both files as they should be. VERSION goes up only if nobody has raised it for this change yet. */
export function raise(now: Known, source: string, r: Recorded | null) {
  let version = versionIn(source)
  if (!version) throw new Error('src/net/messages.ts has no line `export const VERSION = ` with a number')
  if (!r || (r.mark !== markOf(now) && version <= r.version)) version = Math.max(version, r?.version ?? 0) + 1
  return {
    version,
    source: source.replace(/^export const VERSION = \d+$/m, `export const VERSION = ${version}`),
    list: JSON.stringify({ version, mark: markOf(now), ...now }, null, 2) + '\n',
  }
}
