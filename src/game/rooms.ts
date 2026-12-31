import { ISLANDS } from '../core/island.ts'
import { MOST, tidyPerson, VERSION } from '../net/messages.ts'
import type { Listed } from '../net/wire.ts'
import type { OpenWorld } from '../ui/games.ts'

/** All that a game says of how it stands: see `announce` in together.ts. The words come from a stranger, so no others are shown. */
const STATES =
  /^(Picking teams|Between games|Between rounds|Playing|About to start|Building|Wave \d{1,3} of \d{1,3}|Building, round \d{1,3}|Round \d{1,3})$/

/** A person can be playing without a single open seat. Count a host too, but never offer their own room back to them. */
export function publicGames(
  list: Listed[],
  more: Map<string, number>,
  own: string | undefined,
  friend: (code: string) => boolean,
) {
  const rooms: OpenWorld[] = [],
    counts = new Map<string, number>(),
    seen = new Set<string>()
  for (const i of ISLANDS) counts.set(i.id, more.get(i.id) ?? 0)
  for (const w of list) {
    if (
      !/^[a-z0-9]{4,20}$/.test(w.code) ||
      seen.has(w.code) ||
      !Number.isInteger(w.free) ||
      w.free < 0 ||
      w.free >= MOST
    )
      continue
    let about: Partial<Record<'i' | 'n' | 'h' | 's' | 'v', unknown>> | null
    try {
      about = JSON.parse(w.text)
    } catch {
      continue
    }
    if (!about || typeof about !== 'object' || Array.isArray(about)) continue
    seen.add(w.code)
    const known = ISLANDS.find(x => x.id === about.i)
    if (known) {
      const max = MOST - w.free,
        n = w.players && Number.isInteger(w.players) && w.players > 0 && w.players <= max ? w.players : max
      counts.set(known.id, counts.get(known.id)! + n)
    }
    if (!w.free || w.code === own) continue
    // Pages of two versions turn each other away. One that says none is from before they said it.
    if (about.v !== VERSION) continue
    rooms.push({
      code: w.code,
      id: known?.id ?? null,
      island: known?.name ?? 'An island',
      host: tidyPerson(about.h),
      state: typeof about.s === 'string' && STATES.test(about.s) ? about.s : 'Open',
      waiting: about.s === 'About to start',
      free: w.free,
      friend: friend(w.code),
    })
  }
  return { rooms, counts }
}
