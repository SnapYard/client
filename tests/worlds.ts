// Worlds with several players in them, for the tests about playing together.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import type { Act } from '../src/core/act.ts'
import type { Part, Told } from '../src/core/build.ts'
import { def } from '../src/core/catalog.ts'
import type { Island } from '../src/core/island.ts'
import { startLook } from '../src/core/look.ts'
import { Orientation } from '../src/core/orientation.ts'
import { stanceOf } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { IDLE, type Controls } from '../src/core/vehicle.ts'
import { Guest, knock } from '../src/net/guest.ts'
import { Host } from '../src/net/host.ts'
import { pair, type Door } from '../src/net/wire.ts'
import { DOWN } from './help.ts'
import RAPIER from './physics.ts'

/** A player at a computer of their own. */
export class Seat {
  sim: Sim
  seat: Part | null = null
  controls: Controls = { ...IDLE }
  steer = 0
  news: string[] = []
  events: Told[] = []
  constructor(island: Island | string) {
    this.sim = new Sim(RAPIER, new Terrain(island))
    this.sim.build.listeners.push(e => this.events.push(e))
  }
  get stance() {
    return stanceOf(this.sim.character, this, this.sim.worms, this.sim.eagles)
  }
}
/** A world with a host and some guests, who all live 1/60 s at a time. Messages take `lag` of those to arrive. */
export async function world(guests = 1, island: Island | string = 'island', lag = 3, ready?: (host: Seat) => void) {
  const h = new Seat(island),
    door: Door = { answer: () => {}, close: () => {} },
    carriers: (() => void)[] = [],
    cuts: ((on: boolean) => void)[] = []
  ready?.(h)
  const host = new Host(h.sim, door, {
    me: () => ({ name: 'Ann', look: startLook(), stance: h.stance, seat: h.seat }),
    joined: w => h.news.push(`+${w.name}`),
    left: w => h.news.push(`-${w.name}`),
    dressed: () => {},
  })
  const players: (Seat & { net: Guest })[] = [],
    beat = () => {
      for (const c of carriers) c()
    }
  const frame = () => {
    host.steer()
    if (h.seat) {
      const m = h.sim.vehicles.machineOf(h.seat)
      if (m) {
        m.occupied = true
        m.controls = h.controls
      }
    }
    h.sim.advance(1 / 60)
    host.tick(1 / 60)
    beat()
    for (const p of players) {
      p.sim.advance(1 / 60)
      p.net.tick(1 / 60)
    }
  }
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      each?.()
      frame()
    }
  }
  const join = async (name: string) => {
    const line = pair(lag)
    carriers.push(line.carry)
    cuts.push(line.cut)
    door.answer(line.a)
    const met = knock(line.b, name, startLook()),
      wait = async (p: Promise<unknown>) => {
        let done = false
        void p
          .finally(() => {
            done = true
          })
          .catch(() => {})
        for (let i = 0; i < 400 && !done; i++) {
          frame()
          await null
        }
      }
    await wait(met)
    const from = await met,
      p = new Seat(from.island)
    const net = new Guest(from, p.sim, {
      me: () => ({ stance: p.stance, seat: p.seat }),
      joined: w => p.news.push(`+${w.name}`),
      left: w => p.news.push(`-${w.name}`),
      dressed: () => {},
      out: () => {
        p.news.push('out')
        p.seat = null
        p.sim.character.stand()
      },
      over: () => p.news.push('over'),
    })
    const at = net.enter()
    await wait(at)
    const spot = await at
    if (!p.sim.battle) p.sim.character.teleport(spot) // in a battle they already stand where their hero does
    const player = Object.assign(p, { net })
    players.push(player)
    run(0.5)
    return player
  }
  const all: (Seat & { net: Guest })[] = []
  for (let i = 0; i < guests; i++) all.push(await join(['Bo', 'Cy', 'Di', 'Ed'][i]))
  /** Asks, and lets the answer come back. */
  const ask = async (p: Seat & { net: Guest }, a: Act) => {
    let why: string | null = null
    void p.net.ask(a).then(w => {
      why = w
    })
    for (let i = 0; i < 60 && why === null; i++) {
      frame()
      await null
    }
    run(0.3)
    return why
  }
  return { h, host, players: all, run, join, ask, cuts }
}
/** What stands where, for comparing two copies of a world. */
export const facts = (s: Sim) =>
  [...s.build.parts.values()]
    .sort((a, b) => a.id - b.id)
    .map(p => [
      p.id,
      p.def.id,
      p.color,
      p.ground,
      p.mounted,
      p.up,
      p.channel,
      p.links.map(l => [l.group.id, l.group.fixed, l.colliders.length]),
      p.edges.map(e => [e.a.part.id, e.b.part.id].sort((a, b) => a - b).join()).sort(),
      !!p.loose,
    ])
export const apart = (a: Sim, b: Sim) =>
  Math.max(
    0,
    ...[...a.build.parts.values()].map(p => {
      const q = b.build.parts.get(p.id)
      return q ? a.build.worldPose(p.links[0]).pos.distanceTo(b.build.worldPose(q.links[0]).pos) : 99
    }),
  )
export const same = (a: Sim, b: Sim, within = 0.02) => {
  assert.deepEqual(facts(b), facts(a))
  assert.ok(apart(a, b) < within, `pieces are ${apart(a, b).toFixed(3)} m apart`)
}
/** Where a piece would snap from above, as the game asks for it. */
export function drop(sim: Sim, id: string, x: number, z: number): Act {
  const from = new Vector3(x, sim.terrain.heightAt(x, z) + 6, z),
    s = sim.snapper.solve(def(id), new Orientation(), sim.snapper.aim(from, DOWN, 20), from, DOWN, 20)!
  assert.ok(s.valid, s.reason)
  return {
    do: 'place',
    def: id,
    color: 1,
    pos: s.pose.pos.toArray(),
    quat: s.pose.quat.toArray() as [number, number, number, number],
    group: s.group?.id ?? 0,
    clip: s.clip === 'ground' ? 'ground' : s.clip ? [s.clip.part.id, s.clip.index] : null,
  }
}
export const start = (h: Seat) => {
  const kit = startersOf(h.sim.terrain.island)
  kit.car(h.sim, 0, 0)
  kit.flyer(h.sim, 9.1, 0)
}
export const seatOf = (s: Sim, flyer = false) =>
  s.vehicles.machines.find(m => m.seat && !!m.balloons.length === flyer)!.seat!
