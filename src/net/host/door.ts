import { tidy } from '../../core/look.ts'
import { read, shallow } from '../checked.ts'
import type { Host } from '../host.ts'
import {
  MOST,
  tidyPerson,
  unpackStance,
  VERSION,
  VERSIONS_MISMATCH,
  WORKS_MISMATCH,
  WORKS_RULES,
  type Down,
  type Up,
} from '../messages.ts'
import type { Wire } from '../wire.ts'
import { TEMPLE_RULES } from '../temple.ts'
import { sit, stand } from './seats.ts'
import { wholeWorld } from './start.ts'
import { visitor, type Visitor } from './visitor.ts'

/** Seconds that a line has to say hello, and that somebody has who is loading the game, which can take a while the first time. */
const HELLO = 15,
  LOADING = 120

/** Who may come in, when they count as being here, and what is undone when they go. */
export class Arrivals {
  private readonly host: Host
  /** Wires that connected but have not finished joining yet, with the time they must finish by. */
  private get time() {
    return this.host.side.temple ? this.host.clock : this.host.sim.time
  }
  private readonly pending = new Map<Wire, number>()
  /** Those that were told why they cannot come in. The rest who never arrive took a place for nothing: see `Wire.late`. */
  private readonly turned = new WeakSet<Wire>()
  /** The name that whoever last had each number asked for. */
  private readonly held = new Map<number, string>()
  /** Whoever has to be sent the whole world, once there is room on the line. */
  private readonly late = new Set<Visitor>()

  constructor(host: Host) {
    this.host = host
  }
  close() {
    for (const w of [...this.pending.keys()]) w.close()
    this.pending.clear()
  }

  /** Somebody has called. All that comes down their line goes through here. */
  answer(wire: Wire) {
    const { host } = this
    let guest: Visitor | null = null
    this.pending.set(wire, this.time + HELLO)
    wire.closed = () => {
      this.pending.delete(wire)
      if (guest) this.drop(guest)
    }
    wire.gap = () => {
      if (guest?.ready && host.has(guest)) this.begin(guest)
    } // what they missed cannot be told, so they get it all again
    wire.hear = text => {
      if (guest && !host.has(guest)) return // sent away, and still talking
      const m = read<Up>(text)
      if (!m || !shallow(m)) return
      if (Array.isArray(m)) {
        if (
          host.side.temple?.inside ||
          !guest?.ready ||
          typeof m[0] !== 'number' ||
          !Number.isFinite(m[0]) ||
          m.length < 2
        )
          return
        const s = unpackStance(m, 1)
        if (s) stand(host, guest, m[0] / 1e4, s)
      } else if (guest) host.hear(guest, m)
      else if (m.k === 'hi' && !this.turned.has(wire)) {
        guest = this.admit(wire, m)
        if (!guest) this.turned.add(wire)
        this.pending.set(wire, this.time + (guest ? LOADING : 1))
      }
    }
  }
  private admit(wire: Wire, m: Extract<Up, { k: 'hi' }>): Visitor | null {
    const { host } = this,
      { sim, guests } = host
    const no = (why: string) => {
      wire.send(JSON.stringify({ k: 'no', why } satisfies Down))
      return null
    }
    if (Number.isInteger(m.version) && m.version > VERSION) host.side.outdated?.()
    if (m.version !== VERSION) return no(VERSIONS_MISMATCH)
    if (host.side.temple && m.heart !== TEMPLE_RULES) return no(VERSIONS_MISMATCH)
    if (sim.engineering && m.works !== WORKS_RULES) return no(WORKS_MISMATCH)
    let id = 1
    while (guests.has(id)) id++
    if (id >= MOST) return no(`This world is full: ${MOST} players is the most`)
    // A number is used again, and undo goes by number: only the same person coming back keeps what they may take back.
    const asked = tidyPerson(m.name)
    if (!asked || this.held.get(id) !== asked) sim.build.disown(id)
    this.held.set(id, asked)
    const g = visitor(host, wire, id, this.free(asked || `Player ${id + 1}`), tidy(m.look))
    guests.set(id, g)
    this.greet(g)
    return g
  }
  greet(g: Visitor) {
    const { sim, line } = this.host
    line.tell(g, {
      k: 'welcome',
      heart: sim.terrain.island.sanctuary ? TEMPLE_RULES : undefined,
      works: sim.engineering ? WORKS_RULES : undefined,
      id: g.who.id,
      name: g.who.name,
      island: sim.terrain.island,
    })
  }
  /** No two people here are called the same. */
  private free(name: string) {
    const { side, guests } = this.host,
      taken = new Set([side.me().name, ...[...guests.values()].map(g => g.who.name)].map(n => n.toLowerCase()))
    let out = name
    for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${name.slice(0, 13)} ${n}`
    return out
  }

  /** They have built the island and want the world. Once is enough, however often they say so. */
  want(g: Visitor) {
    if (!this.late.has(g)) this.begin(g)
  }
  /** Sends the whole world to somebody who has come, or who missed something. From then on they are here. */
  private begin(g: Visitor) {
    const { host } = this,
      { sim, line, reports, efforts, clock } = host,
      { id, name } = g.who
    if (!line.full) reports.world() // its size counts before the line is looked at again
    if (line.full || !efforts.due(id, clock)) {
      this.late.add(g)
      return
    }
    if (!g.ready) {
      host.battle?.join(id, name)
      sim.football?.join(id)
      sim.match?.join(id, name)
    }
    // Joining may have changed the world. Everyone else has to be level before this one gets it whole.
    reports.world()
    const { sent } = line
    line.tell(g, wholeWorld(host, g))
    efforts.sent(id, line.sent - sent, clock)
    if (sim.emotes.playing.size) line.tell(g, { k: 'emotes', list: [...sim.emotes.playing] })
    host.moving.again()
    if (g.ready) {
      host.people()
      return
    }
    this.pending.delete(g.wire)
    g.ready = true
    if (!host.battle && !sim.football) sim.others.set(id, g.other) // in a battle they are their hero
    host.side.joined(g.who)
    host.people()
  }
  /** Sends the world to those who wait for it, as long as there is room on the line. */
  letIn() {
    for (const g of [...this.late]) {
      if (this.host.line.full) break
      this.late.delete(g)
      this.begin(g)
    }
  }
  /** Ends the lines of those who have taken too long to arrive. */
  overdue() {
    const { guests } = this.host
    for (const [w, by] of [...this.pending])
      if (this.time >= by) {
        this.pending.delete(w)
        const g = [...guests.values()].find(x => x.wire === w)
        if (g || !this.turned.has(w)) w.late?.()
        if (g) this.drop(g)
        else w.close()
      }
  }
  /** Somebody is gone: out of the list first, so that whatever follows from it finds them here no more. */
  drop(g: Visitor) {
    const { host } = this,
      { sim } = host,
      { id } = g.who
    if (!host.has(g)) return
    host.guests.delete(id)
    this.late.delete(g)
    host.moving.forget(id)
    sit(host, g, null)
    sim.emotes.stop(id)
    sim.others.delete(id)
    g.other.leave()
    host.battle?.leave(id)
    sim.football?.leave(id)
    sim.engineering?.leave(id)
    if (g.ready) sim.match?.leave(id)
    g.wire.close()
    if (g.ready) {
      host.side.temple?.left(id)
      host.side.left(g.who)
      host.people()
    }
  }
}
