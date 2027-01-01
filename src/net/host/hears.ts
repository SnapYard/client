import { act, type Actor } from '../../core/act.ts'
import { tidy } from '../../core/look.ts'
import { costOf, LOOKS, NOES, tooMany } from '../budget.ts'
import { forKind } from '../checked.ts'
import type { Host } from '../host.ts'
import type { MeWire, Up } from '../messages.ts'
import { allows, type Visitor } from './visitor.ts'

/**
 * What a guest can say, and what is done about it. A new kind of message goes in `Up` in `messages.ts`, and has a function in one of
 * the two tables here: `tsc` finds it if it has none. Whatever changes the world is no new kind but an `Act`, which `src/core/act.ts`
 * judges. All of it is written by a stranger, so each function checks what it uses.
 */
type Words = Exclude<Up, MeWire>
type Kind = Words['k']
type Handlers = { [K in Kind]: (host: Host, g: Visitor, m: Extract<Words, { k: K }>) => void }

/** While they are loading. Greeting them and sending the world are much for little, so neither is done again once they are in. */
const LOADING: Pick<Handlers, 'hi' | 'ready'> = {
  hi(host, g) {
    if (allows(host, g, 10)) host.arrivals.greet(g)
  },
  ready(host, g) {
    host.arrivals.want(g)
  },
}
/** Once they are in. */
const HERE: Omit<Handlers, keyof typeof LOADING> = {
  look(host, g, m) {
    g.who.look = tidy(m.look)
    g.dressed = true
    dress(host, g)
  },
  /** In a battle. */
  hands(host, g, m) {
    host.battle?.hear(g.who.id, m.v, host.clock)
  },
  temple(host, g, m) {
    host.side.temple?.fromGuest(g, m)
  },
  act: answer,
}

export function hear(host: Host, g: Visitor, m: Words) {
  const table = (g.ready ? HERE : LOADING) as Record<string, (host: Host, g: Visitor, m: Words) => void>
  forKind(table, m.k)?.(host, g, m)
}

/** Does what somebody asks for if they may, and tells them that it is done or why it is not. */
function answer(host: Host, g: Visitor, m: Extract<Words, { k: 'act' }>) {
  const { sim, clock, efforts, line, reports } = host,
    { id } = g.who,
    who: Actor = { id, pos: sim.battle?.of(id)?.pos ?? g.other.pos, seat: g.seat },
    cost = costOf(m.a, redo => sim.build.stepSize(id, redo)),
    heard = allows(host, g, cost) && efforts.rested(id, clock)
  let why = host.side.temple?.inside
    ? 'Your crew is inside the mountain'
    : heard
      ? tooMany(m.a, sim.build.parts.size)
      : 'That was too much at once. Try again'
  if (!host.has(g)) return
  try {
    why ||= efforts.spend(id, clock, () => act(sim, who, m.a).why)
  } catch (e) {
    console.warn('Could not do what a guest asked', e)
    why = 'That didn’t work'
  }
  // Whatever they thought they had changed, tell them how it really is.
  if (why) reports.sayAgain((m.a as { id?: number })?.id, g.seat?.id)
  // Whoever asks without end is not told no without end.
  if (heard || host.noes.add(1, clock) <= NOES.some)
    line.tell(g, { k: 'done', n: typeof m.n === 'number' ? m.n : 0, why })
}
/** Shows what they put on, unless that was done too often lately: then it waits. */
export function dress(host: Host, g: Visitor) {
  if (g.looks.add(0, host.clock) >= LOOKS.some) return
  g.looks.add(1, host.clock)
  g.dressed = false
  host.side.dressed(g.who)
  host.people()
}
