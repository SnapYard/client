import type { Vector3 } from 'three'
import type { Act } from '../core/act.ts'
import type { Part } from '../core/build.ts'
import type { Eagle } from '../core/eagle.ts'
import { tidy, type Look } from '../core/look.ts'
import { Other, type Stance } from '../core/other.ts'
import type { Mirror, Sim } from '../core/sim.ts'
import { Clock } from '../core/track.ts'
import type { Worm } from '../core/worms.ts'
import { BattleGuest } from './battle-guest.ts'
import { read } from './checked.ts'
import { Waiting } from './guest/changes.ts'
import { hear } from './guest/hears.ts'
import type { Welcome } from './guest/knock.ts'
import { Following } from './guest/moving.ts'
import { Saying } from './guest/says.ts'
import { runMatch } from './match.ts'
import { MOST, tidyPerson, type Down, type Someone, type Up } from './messages.ts'
import type { Ending, Wire } from './wire.ts'

export { knock, type Welcome } from './guest/knock.ts'

import type { Temple } from './temple.ts'

export interface GuestSide {
  temple?: Temple
  me(): { stance: Stance; seat: Part | null }
  joined(who: Someone, first: boolean): void
  left(who: Someone): void
  dressed(who: Someone): void
  /** They go by another name now. */
  renamed?(who: Someone): void
  /** Somebody else has the seat we thought we had. */
  out(): void
  /** The world has closed, or we have lost it. */
  over(how: Ending): void
}

/**
 * Follows a host's world. Only our own figure moves by itself here; everything else is where the host says.
 * Each job has a file in `guest/`: `knock.ts` for getting in, `hears.ts` for what a host can say, `start.ts` for the whole world,
 * `changes.ts` for what is new about it, `moving.ts` for where everything is and `says.ts` for what we tell of ourselves.
 */
export class Guest implements Mirror {
  readonly id: number
  /** The others, by their number. */
  readonly people = new Map<number, Someone>()
  readonly sim: Sim
  readonly side: GuestSide
  readonly clock = new Clock()
  readonly battle: BattleGuest | null
  readonly changes = new Waiting(this)
  readonly moving: Following
  /** Seconds that we have been here. */
  age = 0
  private readonly saying = new Saying(this)
  private readonly wire: Wire
  private look: Look | null = null
  /** What we have asked for and not been answered, by the number it went with. */
  private readonly asked = new Map<number, (why: string) => void>()
  private count = 0
  private started: ((at: Vector3) => void) | null = null
  private open = true

  constructor(from: Welcome, sim: Sim, side: GuestSide) {
    this.id = from.id
    this.wire = from.wire
    this.sim = sim
    this.side = side
    this.moving = new Following(sim)
    sim.build.actor = from.id
    sim.mirror = this
    this.battle = sim.battle && new BattleGuest(sim, from.id)
    if (sim.match) {
      sim.match.me = from.id
      sim.match.places[0].id = from.id // until we hear which is really ours
    }
    this.wire.closed = (how = 'closed') => {
      if (!this.open) return
      this.open = false
      side.over(how)
    }
    this.wire.gap = () => this.missed()
    this.wire.hear = text => {
      const m = read<Down>(text)
      if (m) this.hear(m)
    }
  }
  /** Something either of us said is lost. The host sends the whole world again by itself. */
  private missed() {
    this.saying.again()
    if (this.started) {
      this.say({ k: 'ready' })
      return
    }
    for (const f of this.asked.values()) f('The connection dropped. Try that again')
    this.asked.clear()
    if (this.look) this.wear(this.look)
  }

  // ---------------------------------------------------------------- coming and going
  /** Fetches the world. Gives the place to stand. */
  enter(): Promise<Vector3> {
    return new Promise(done => {
      this.started = done
      this.say({ k: 'ready' })
    })
  }
  /** Whether the world that we came for has still to come. */
  get entering() {
    return !!this.started
  }
  /** It has, and this is where to stand. */
  entered(at: Vector3) {
    this.started?.(at)
    this.started = null
  }
  leave() {
    this.open = false
    this.wire.close()
  }
  /** Goes, because of what the host has sent, and says why. */
  quit(how: Ending) {
    if (!this.open) return
    this.leave()
    this.side.over(how)
  }

  // ---------------------------------------------------------------- what we say
  say(m: Up, drop = false) {
    if (this.open) this.wire.send(JSON.stringify(m), drop)
  }
  wear(look: Look) {
    this.look = look
    this.say({ k: 'look', look })
  }
  /** Asks the host to do something. Gives the reason if it could not be done. */
  ask(a: Act): Promise<string> {
    const n = ++this.count
    this.say({ k: 'act', n, a })
    return new Promise(done => this.asked.set(n, done))
  }
  answered(n: number, why: string) {
    this.asked.get(n)?.(why)
    this.asked.delete(n)
  }

  // ---------------------------------------------------------------- what the host says
  private hear(m: Down) {
    if (!m || typeof m !== 'object') return
    if (Array.isArray(m)) this.moving.hear(this, m)
    else hear(this, m)
  }
  /** Everyone who is here now. */
  meet(list: Someone[]) {
    // A longer list is no list of ours: each of them would be given a figure and a body.
    if (!Array.isArray(list) || list.length > MOST) return
    const first = !this.people.size,
      here = new Set<number>()
    for (const p of list)
      if (p && Number.isInteger(p.id) && p.id >= 0 && p.id < MOST && p.id !== this.id) {
        const who = { id: p.id, name: tidyPerson(p.name) || `Player ${p.id + 1}`, look: tidy(p.look) },
          old = this.people.get(p.id)
        here.add(p.id)
        this.people.set(p.id, who)
        if (!old) {
          if (!this.battle && !this.sim.football) this.sim.others.set(p.id, new Other(this.sim.build, p.id, this.clock))
          this.side.joined(who, first)
        } else {
          if (old.name !== who.name) this.side.renamed?.(who)
          if (JSON.stringify(old.look) !== JSON.stringify(who.look)) this.side.dressed(who)
        }
      }
    for (const [id, who] of [...this.people])
      if (!here.has(id)) {
        this.people.delete(id)
        this.sim.others.get(id)?.leave()
        this.sim.others.delete(id)
        this.side.left(who)
      }
  }

  // ---------------------------------------------------------------- the copy of the world
  step(dt: number) {
    const { sim, clock } = this
    clock.step(dt)
    sim.engineering?.watch(dt)
    this.age += dt
    sim.time = clock.now
    this.battle?.step(dt)
    if (sim.match) runMatch(sim, dt)
    this.changes.step(clock.now)
    this.moving.step(dt, clock.now)
  }
  eagle(e: Eagle, n: number, dt: number) {
    this.moving.eagle(e, n, dt, this.clock.now)
  }
  worm(w: Worm, n: number) {
    return this.moving.worm(w, n, this.clock.now)
  }
  /** Call every frame, with the time that has gone by. */
  tick(dt: number) {
    if (!this.sim.football) this.saying.tick(dt)
  }
}
