import type { Patch } from '../../core/build.ts'
import { tooBig } from '../ceiling.ts'
import type { Guest } from '../guest.ts'
import { isPatch, type Down, type Happening } from '../messages.ts'
import { told } from './happened.ts'

interface Change {
  t: number
  patch: Patch | null
  seen: Happening[]
}

/** Changes to the world, some of which wait until everything here has caught up with them. */
export class Waiting {
  private readonly guest: Guest
  queue: Change[] = []
  constructor(guest: Guest) {
    this.guest = guest
  }
  clear() {
    this.queue = []
  }
  hear(m: Extract<Down, { k: 'world' }>) {
    if (tooBig(m.patch)) return this.guest.quit('huge') // before it is read, as in `start.ts`
    // Going on without it would leave us in a world that is not theirs.
    if ((m.patch && !isPatch(m.patch)) || !Number.isFinite(m.t)) return this.guest.quit('versions')
    const seen: Happening[] = Array.isArray(m.seen) ? m.seen.slice(0, 200).filter(h => h && typeof h === 'object') : [],
      next = { t: m.t, patch: m.patch, seen }
    // Building on the ground shows at once, unless something before it waits: what comes in order is done in order.
    if (!this.queue.length && (!next.patch || this.calm(next.patch))) this.apply(next)
    else {
      this.queue.push(next)
      // More than ever wait for their time: the first are done now, and none are kept without end.
      if (this.queue.length > 2000) this.apply(this.queue.shift()!)
    }
  }
  /** Whether a change is only about what stands on the ground. */
  private calm(p: Patch) {
    const { parts } = this.guest.sim.build
    return (
      p.groups.every(g => g.fixed) &&
      [...p.gone, ...p.parts.map(s => s.id)].every(id => parts.get(id)?.links.every(l => l.group.fixed) ?? true)
    )
  }
  /** Does those whose time has come. */
  step(now: number) {
    while (this.queue.length && this.queue[0].t <= now) this.apply(this.queue.shift()!)
  }
  private apply({ patch, seen }: Change) {
    const { build } = this.guest.sim,
      before = new Map(seen.map(h => [h.id, h.id === undefined ? undefined : build.parts.get(h.id)]))
    if (patch && tooBig(patch, build)) return this.guest.quit('huge')
    if (patch) build.patch(patch)
    for (const h of seen) {
      // What was put up and has gone again is not looked for: only what was taken away itself is told of afterwards.
      const e = told(h, id => build.parts.get(id) ?? (h.type === 'stamp' ? undefined : before.get(id)))
      if (e) build.tell(e)
    }
  }
}
