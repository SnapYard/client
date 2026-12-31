import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { LISTED } from './options.ts'

interface Listable {
  code: string
  text: string
  group: string
  address: string
  host: { socket: unknown }
  guests: Map<number, { socket: unknown; address: string }>
}
/** Worlds of one address that come before everybody else's on the list. */
const FIRST = 2
/**
 * The listed worlds with room, the busiest first so that they fill up: as the plain list, and as the directory, which also counts the
 * players in each group's worlds that are full or did not fit.
 *
 * Nobody can fill the list by themselves. Guests from the host's own address do not make a world busier, and of the worlds of one address
 * only two come before everybody else's: the others take what room is left.
 */
export function listing(worlds: Iterable<Listable>, guests: number) {
  const busy = (w: Listable) => [...w.guests.values()].filter(g => g.address !== w.address).length,
    some = [...worlds].filter(w => w.text && w.host.socket).map(w => ({ w, busy: busy(w) }))
  some.sort((a, b) => b.busy - a.busy)
  const had = new Map<string, number>(),
    first: Listable[] = [],
    rest: Listable[] = []
  for (const { w } of some) {
    const n = (had.get(w.address) ?? 0) + 1
    had.set(w.address, n)
    ;(n <= FIRST ? first : rest).push(w)
  }
  const open = [],
    more = new Map<string, number>()
  for (const w of [...first, ...rest]) {
    const free = guests - w.guests.size,
      players = 1 + [...w.guests.values()].filter(s => s.socket).length
    if (free > 0 && open.length < LISTED.most) open.push({ code: w.code, free, text: w.text, players })
    else if (w.group) more.set(w.group, (more.get(w.group) ?? 0) + players)
  }
  return {
    list: JSON.stringify(open.map(({ code, free, text }) => ({ code, free, text }))),
    directory: JSON.stringify({ open, more: [...more] }),
  }
}

const both = (text: string) => {
  const plain = Buffer.from(text),
    zipped = gzipSync(plain)
  return { plain, zipped: zipped.length < plain.length ? zipped : null }
}
/** The same answer for everybody who looks, made at most once a second, or when a host has said something new about their world. */
export class Lists {
  private at = -Infinity
  private made: Record<'list' | 'directory', ReturnType<typeof both>> | null = null
  /** The next look needs a new one. */
  stale() {
    this.at = -Infinity
  }
  /** Zipped it is about a quarter as long. Gives it plain to whoever cannot read that, and when there is nothing to gain. */
  read(worlds: Iterable<Listable>, guests: number, extended: boolean, zipped: boolean) {
    const now = performance.now()
    if (!this.made || now - this.at >= 1000) {
      const { list, directory } = listing(worlds, guests)
      this.at = now
      this.made = { list: both(list), directory: both(directory) }
    }
    const { plain, zipped: small } = this.made[extended ? 'directory' : 'list']
    return { body: (zipped && small) || plain, zipped: zipped && !!small }
  }
}
