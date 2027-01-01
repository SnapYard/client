import type { Part, Told } from '../core/build.ts'
import type { Look } from '../core/look.ts'
import type { Stance } from '../core/other.ts'
import type { Sim } from '../core/sim.ts'
import { BattleHost } from './battle-host.ts'
import { Bucket, NOES } from './budget.ts'
import { Efforts } from './effort.ts'
import { Arrivals } from './host/door.ts'
import { dress, hear } from './host/hears.ts'
import { Line } from './host/line.ts'
import { Moving } from './host/moving.ts'
import { steer } from './host/seats.ts'
import { Reports } from './host/tells.ts'
import type { Visitor } from './host/visitor.ts'
import { MatchHost } from './match.ts'
import { RATE, type MeWire, type Someone, type Up } from './messages.ts'
import type { Door } from './wire.ts'

import type { Temple } from './temple.ts'

export interface HostSide {
  temple?: Temple
  /** Our own figure, name and clothes, and the seat we are in. */
  me(): { name: string; look: Look; stance: Stance; seat: Part | null }
  joined(who: Someone): void
  left(who: Someone): void
  dressed(who: Someone): void
  outdated?(): void // somebody has come with a newer game than ours
}

/**
 * Shares this world with the players who call. The only real simulation is here; they are sent what changes and where things are.
 * Each job has a file in `host/`: `door.ts` for who comes and goes, `hears.ts` for what a guest can say, `tells.ts` for what they are
 * told and `moving.ts` for where everything is. What they all share is here, and the order in which things happen.
 */
export class Host {
  readonly sim: Sim
  readonly side: HostSide
  readonly door: Door
  /** By their number. Those who are still loading are here too, and not yet `ready`. */
  readonly guests = new Map<number, Visitor>()
  readonly battle: BattleHost | null
  readonly match: MatchHost | null
  readonly line = new Line(this)
  readonly arrivals = new Arrivals(this)
  readonly reports = new Reports(this)
  readonly moving = new Moving()
  /** What each guest costs us. */
  readonly efforts = new Efforts()
  /** How often all of them together have been told no lately. */
  readonly noes = new Bucket(NOES.rate)
  /** Seconds that have really gone by. */
  clock = 0
  private wait = 0
  private readonly listener = (e: Told) => this.reports.note(e)

  constructor(sim: Sim, door: Door, side: HostSide) {
    this.sim = sim
    this.side = side
    this.door = door
    this.battle = sim.battle && new BattleHost(sim.battle)
    this.match = sim.match && new MatchHost(sim)
    door.answer = w => this.arrivals.answer(w)
    sim.build.listeners.push(this.listener)
  }
  close() {
    this.door.close()
    this.arrivals.close()
    for (const g of [...this.guests.values()]) this.arrivals.drop(g)
    const l = this.sim.build.listeners
    l.splice(l.indexOf(this.listener), 1)
  }

  /** Whether they are still here. Somebody else may have their number by now. */
  has(g: Visitor) {
    return this.guests.get(g.who.id) === g
  }
  /** Sends somebody away, and keeps them from coming back. */
  remove(id: number) {
    const g = this.guests.get(id)
    if (!g) return
    g.wire.bar?.()
    this.arrivals.drop(g)
  }
  /** Everyone's name and clothes, to everyone. */
  people() {
    const { name, look } = this.side.me(),
      list: Someone[] = [{ id: 0, name, look }]
    for (const g of this.guests.values()) if (g.ready) list.push(g.who)
    this.line.all({ k: 'people', list })
  }
  /** Characters sent to each guest so far. */
  get sent() {
    return this.line.sent
  }
  /** Somebody who has been let in says something. */
  hear(g: Visitor, m: Exclude<Up, MeWire>) {
    hear(this, g, m)
  }

  /** Call before every advance of the simulation. */
  steer() {
    steer(this)
  }
  /** Call after it, with the time that has really gone by. The order matters: a guest has to know of a thing before hearing where it is. */
  tick(dt: number) {
    const { arrivals, reports, line } = this
    this.clock += dt
    // These take note of what is news for one frame only.
    this.battle?.watch()
    this.match?.watch()
    if ((this.wait -= dt) > 0) return
    this.wait = Math.max(0, this.wait + 1 / RATE)

    arrivals.overdue()
    arrivals.letIn()
    for (const g of this.guests.values()) if (g.dressed) dress(this, g)
    if (![...this.guests.values()].some(g => g.ready)) {
      reports.forget()
      return
    }
    if (this.side.temple?.inside) return
    reports.workshop()
    if (this.sim.football) {
      reports.football() // the players and the ball are all that moves there
      return
    }
    if (!line.full) reports.world()
    reports.emotes()
    reports.match()
    reports.battle()
    if (!line.busy) this.moving.tell(this)
  }
}
