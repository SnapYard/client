import { line } from './relay.ts'
import type { Ending } from './wire.ts'

/** What the relay says of our party: our number and the leader's, where they are, and the code of the leader's world once it is open. */
export interface PartyState {
  me: number
  lead: number
  island: string
  code: string | null
  /** Which party of its link this is. The first is 0. */
  nth: number
}
export interface PartyLine {
  readonly state: PartyState
  /** Opens our place in it, and gets it back when the page loads again. */
  readonly key: string
  hear: (s: PartyState) => void
  over: (why: string, how: Ending) => void
  /** Takes everybody to another island. Only the leader can. */
  move(island: string): void
  /** Says that the page is going, perhaps only to load again. */
  going(): void
  /** Leaves it for good. */
  leave(): void
}
function read(text: string): PartyState | null {
  try {
    const s = JSON.parse(text) as Partial<PartyState>,
      fine =
        [s.me, s.lead, s.nth].every(Number.isInteger) &&
        typeof s.island === 'string' &&
        (s.code === null || typeof s.code === 'string')
    return fine ? (s as PartyState) : null
  } catch {
    return null
  }
}
/** Joins a party by its link, or begins it on `island`. `key` is from before, if we were in it. */
export function joinParty(url: string, party: string, island: string, who: string, key?: string): Promise<PartyLine> {
  return new Promise((yes, no) => {
    let state: PartyState | null = null,
      mine = ''
    const p: PartyLine = {
        get state() {
          return state!
        },
        get key() {
          return mine
        },
        hear: () => {},
        over: () => {},
        move: to => l.send(`t${to}`),
        going: () => l.send('z'),
        leave: () => l.quit(),
      },
      l = line(
        url,
        { does: 'party', party, island, who, key },
        (kind, rest) => {
          if (kind === 'w') mine = (JSON.parse(rest) as { key: string }).key
          if (kind !== 'P') return
          const s = read(rest),
            first = !state
          if (!s) return
          state = s
          if (first) yes(p)
          else p.hear(s)
        },
        (why, how) => {
          if (state) p.over(why, how)
          else no(new Error(why))
        },
        () => {},
      )
  })
}
