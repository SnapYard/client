// One end of a shared game, with the test itself at the other: what is said, to whom, in what order, and what is done about it.
// Two whole games that play together are in worlds.ts. Here nothing moves and no time goes by unless the test says so.
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { startLook } from '../src/core/look.ts'
import type { Stance } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { Guest } from '../src/net/guest.ts'
import { Host } from '../src/net/host.ts'
import { RATE, VERSION, WORKS_RULES, type Down, type Up } from '../src/net/messages.ts'
import type { Door, Wire } from '../src/net/wire.ts'
import RAPIER from './physics.ts'

/** Where somebody stands who does nothing. */
export const still = (x = 0, y = 5, z = 0): Stance => ({ p: [x, y, z], v: [0, 0, 0], yaw: 0, grounded: true })
/** Puts a brick high up in the air, as the owner of a world does. It stands there, unless it is loose. */
export function brick(sim: Sim, x = 3, loose = false) {
  const p = sim.build.place('brick-2x4', 1, { pos: new Vector3(x, 30, 0), quat: new Quaternion() }, null, 'ground')!
  if (loose) sim.build.unground(p.links[0])
  return p
}
/** What kind of thing was said. Where everything is has no name of its own. */
export const kindOf = (m: Down | Up) => (Array.isArray(m) ? 'now' : m.k)
type Kind = Exclude<Down, unknown[]>['k']
type Of<K extends Kind> = Extract<Down, { k: K }>

/** Something a host sent: to which lines, and whether the relay may leave it out for somebody who is behind. */
export interface Sent {
  to: number[]
  m: Down
  drop: boolean
}
/** Somebody who has called a host, and says only what the test says. */
export interface Caller {
  /** Which line, counted from 1. Their number in the world is for the host to give. */
  n: number
  wire: Wire
  say(m: unknown): void
  raw(text: string): void
}

/** A world that is open to others. `log` has all that happened in one row: `start>1` was sent on line 1, `+Bo` told to the game. */
export function hosting(island = 'island', ready?: (sim: Sim) => void) {
  const sim = new Sim(RAPIER, new Terrain(island))
  ready?.(sim)
  const log: string[] = [],
    sent: Sent[] = [],
    wires: Wire[] = [],
    me = { name: 'Ann', look: startLook(), stance: still(), seat: null as Part | null },
    note = (to: number[], text: string, drop = false) => {
      const m = JSON.parse(text) as Down
      sent.push({ to, m, drop })
      log.push(`${kindOf(m)}>${to.join()}`)
    }
  const door: Door = {
    answer: () => {},
    close: () => log.push('door closed'),
    all: (to, text, drop) =>
      note(
        to.map(w => wires.indexOf(w) + 1),
        text,
        drop,
      ),
  }
  const host = new Host(sim, door, {
    me: () => me,
    joined: w => log.push(`+${w.name}`),
    left: w => log.push(`-${w.name}`),
    dressed: w => log.push(`dressed ${w.name}`),
  })
  const call = (): Caller => {
    const n = wires.length + 1
    const wire: Wire = {
      send: (text, drop) => note([n], text, drop),
      hear: () => {},
      closed: () => {},
      gap: () => {},
      close: () => log.push(`closed ${n}`),
      bar: () => log.push(`barred ${n}`),
      late: () => log.push(`late ${n}`),
    }
    wires.push(wire)
    door.answer(wire)
    return { n, wire, raw: text => wire.hear(text), say: m => wire.hear(JSON.stringify(m)) }
  }
  /** Says hello, as the game does. */
  const greet = (c: Caller, name: string, more: object = {}) =>
    c.say({ k: 'hi', version: VERSION, works: WORKS_RULES, name, look: startLook(), ...more })
  const join = (name: string) => {
    const c = call()
    greet(c, name)
    c.say({ k: 'ready' })
    return c
  }
  /** So many times that positions are due. The world's own clock goes on with it, and nothing in the world does. */
  const beat = (times = 1) => {
    for (let i = 0; i < times; i++) {
      sim.time += 1 / RATE
      host.tick(1 / RATE)
    }
  }
  /** What has been noted since the last time this was asked. */
  const lately = () => {
    sent.length = 0
    return log.splice(0)
  }
  /** The last thing of its kind that was sent. */
  const last = <K extends Kind>(kind: K) => sent.findLast(s => kindOf(s.m) === kind)?.m as Of<K> | undefined
  /** Every word about where things are, oldest first. */
  const nows = () =>
    sent.flatMap(s => (Array.isArray(s.m) ? [{ ...s, m: s.m as (number | number[] | number[][])[] }] : []))
  return { sim, host, door, me, log, sent, call, greet, join, beat, lately, last, nows }
}

/** What a host sends to somebody who arrives in a world like this one, to be changed and sent to a guest. */
export function startOf(island = 'island', ready?: (sim: Sim) => void) {
  const h = hosting(island, ready)
  h.join('Bo')
  return structuredClone(h.last('start')!)
}

/** Somebody who has come to a world whose host is the test. `tell` says something to them, `said` is what they have sent. */
export function visiting(island = 'island', id = 1) {
  const sim = new Sim(RAPIER, new Terrain(island)),
    log: string[] = [],
    said: { m: Up; drop: boolean }[] = [],
    me = { stance: still(), seat: null as Part | null }
  const wire: Wire = {
    send: (text, drop = false) => said.push({ m: JSON.parse(text) as Up, drop }),
    hear: () => {},
    closed: () => {},
    gap: () => {},
    close: () => log.push('closed'),
  }
  const net = new Guest({ wire, id, name: 'Bo', island: sim.terrain.island }, sim, {
    me: () => me,
    joined: (w, first) => log.push(`+${w.name}${first ? ' already' : ''}`),
    left: w => log.push(`-${w.name}`),
    dressed: w => log.push(`dressed ${w.name}`),
    renamed: w => log.push(`renamed ${w.name}`),
    out: () => log.push('out'),
    over: how => log.push(`over ${how}`),
  })
  const tell = (m: unknown) => wire.hear(JSON.stringify(m))
  /** Comes in, with this as the world. */
  const enter = async (start: Of<'start'>) => {
    let at: Vector3 | null = null
    const coming = net.enter().then(v => {
      at = v
    })
    tell(start)
    await Promise.race([coming, Promise.resolve()])
    await null
    return at as Vector3 | null
  }
  /** Seconds go by in the copy: its clock, what waits for its time, and what moves. */
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 120); i++) sim.step()
  }
  return { sim, net, me, wire, log, said, tell, enter, run }
}
