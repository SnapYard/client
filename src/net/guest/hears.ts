import { forKind } from '../checked.ts'
import { accept } from '../football.ts'
import type { Guest } from '../guest.ts'
import { hearMatch } from '../match.ts'
import { readEmotes, type Down, type NowWire } from '../messages.ts'
import { reason } from './knock.ts'
import { begin } from './start.ts'

type Words = Exclude<Down, NowWire>
type Kind = Words['k']
type Handlers = { [K in Kind]: (guest: Guest, m: Extract<Words, { k: K }>) => void }

/**
 * What a host can say, and what is done about it. A new kind of message goes in `Down` in `messages.ts` and has a function here: `tsc`
 * finds it if it has none. The host may be a stranger's page, so each function checks what it uses. The two kinds that come before we
 * are in are for `knock.ts`, and where things are, which has no kind, is for `moving.ts`.
 */
const HEARS: Omit<Handlers, 'no' | 'welcome'> = {
  start: begin,
  gate: ({ side }, m) => side.temple?.follow(m.turn),
  temple: ({ side }, m) => side.temple?.fromOwner(m),
  world: (guest, m) => guest.changes.hear(m),
  people: (guest, m) => guest.meet(m.list),
  done: (guest, m) => guest.answered(m.n, reason(m.why)),
  out: guest => guest.side.out(),
  emotes({ sim }, m) {
    const incoming = readEmotes(m.list)
    if (!incoming) return
    const current = sim.emotes.playing
    current.clear()
    for (const [id, p] of incoming) current.set(id, p)
  },
  fight(guest, m) {
    if (m.s && Number.isFinite(m.s.t)) guest.clock.hear(m.s.t)
    guest.battle?.hear(m.s)
  },
  tales: ({ battle }, m) => battle?.told(m.t, m.list),
  match({ sim }, m) {
    if (sim.match) hearMatch(sim, m.s)
  },
  football({ sim, id }, m) {
    if (sim.football) accept(sim.football, id, m.s)
  },
  dispatch({ sim }, m) {
    sim.engineering?.freight.receive(m.freight)
  },
  workshop({ sim }, m) {
    sim.engineering?.receive(m.s)
  },
}

export function hear(guest: Guest, m: Words) {
  const table = HEARS as Record<string, (guest: Guest, m: Words) => void>
  forKind(table, m.k)?.(guest, m)
}
