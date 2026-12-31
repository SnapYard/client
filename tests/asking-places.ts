// Where a guest can be, and what they could soundly ask for there.
import { Vector3 } from 'three'
import { consolePoint } from '../src/core/engineering/freight.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { arrive, building, kits, near, type Place, some } from './asking.ts'
import { type Dice, pick } from './fuzz.ts'
import RAPIER from './physics.ts'
import { alone, hoist, placing, SHUTTER } from './rigs.ts'
import { type Seat, seatOf, start } from './worlds.ts'

export const PLACES: Record<string, (r: Dice) => Place> = {
  'on foot among builds'() {
    const sim = new Sim(RAPIER, new Terrain('island'))
    start({ sim } as Seat)
    const who = arrive(sim, new Vector3(3, sim.terrain.heightAt(3, 4), 4))
    return { sim, who, asks: r => building(sim, who, r, kits) }
  },
  'at the wheel'() {
    const sim = new Sim(RAPIER, new Terrain('island'))
    start({ sim } as Seat)
    const seat = seatOf(sim, true)
    sim.build.release(seat.links[0])
    sim.build.release(seatOf(sim).links[0])
    const who = arrive(sim, sim.build.worldPose(seat.links[0]).pos)
    who.seat = seat
    return {
      sim,
      who,
      asks: r => {
        // As the host does it, whose guest is in a seat or not.
        who.seat = sim.build.parts.get(seat.id) ?? null
        const m = who.seat && sim.vehicles.machineOf(who.seat)
        if (m) {
          who.pos.copy(sim.build.worldPose(who.seat!.links[0]).pos)
          m.occupied = true
        }
        return building(sim, who, r, kits)
      },
    }
  },
  'at a hoist'() {
    const sim = alone(),
      { rig } = hoist(sim, SHUTTER),
      who = arrive(sim, rig.lever)
    return {
      sim,
      who,
      asks: r => [
        ...Array.from({ length: 4 }, () =>
          placing(sim, SHUTTER, [pick(r, ['balloon', 'windhover-core-small']), 1.5 + Math.floor(r() * 7)]),
        ),
        ...rig.on.map(o => ({ do: 'remove', id: o.part.id })),
        ...rig.on.map(o => ({ do: 'move', id: o.part.id, by: [0.35, 0, 0] })),
        { do: 'pull', rig: SHUTTER },
        { do: 'pull', rig: SHUTTER },
        ...building(sim, who, r, kits),
      ],
    }
  },
  'on the sand'() {
    const sim = new Sim(RAPIER, new Terrain('desert')),
      who = arrive(sim, new Vector3(3, sim.terrain.heightAt(3, 4), 4))
    return { sim, who, asks: r => building(sim, who, r, kits) }
  },
  'in a match'() {
    const sim = new Sim(RAPIER, new Terrain('siege-isles')),
      m = sim.match!
    m.join(1, 'Bo')
    m.ready(0)
    m.ready(1)
    const who = arrive(sim, m.of(1)!.at)
    return {
      sim,
      who,
      asks: r => {
        const { at } = m.of(1)!,
          pos = [at.x + Math.floor(near(r, 12)) * 0.35, at.y, at.z + Math.floor(near(r, 12)) * 0.35],
          mine = [...sim.build.parts.values()].filter(p => p.by === 1),
          // Of somebody else's as often as not.
          id = r() < 0.5 && mine.length ? pick(r, mine).id : some(r, sim)
        if (r() < 0.01) m.ready(0)
        return [
          ...['brick-2x4', 'golden-frog', 'brick-2x4', 'boulder'].map(def => ({
            do: 'place',
            def,
            color: 1,
            pos,
            quat: [0, 0, 0, 1],
            group: 0,
            clip: null,
          })),
          { do: 'move', id, by: [0.35, 0, 0] },
          { do: 'remove', id },
          { do: 'fire', yaw: near(r, 4), pitch: near(r, 1), power: r() },
          ...building(sim, who, r, kits),
        ]
      },
    }
  },
  'in a castle'() {
    const sim = new Sim(RAPIER, new Terrain('beacon-keep')),
      b = sim.battle!
    b.join(1, 'Bo')
    b.start()
    for (const h of b.heroes) h.coins = 5000
    const who = arrive(sim, b.of(1)!.pos)
    return {
      sim,
      who,
      asks: r => [
        ...Array.from({ length: 6 }, () => ({ do: 'buy', site: Math.floor(r() * b.sites.length) })),
        ...building(sim, who, r, kits),
      ],
    }
  },
  'in the workshops'() {
    const sim = new Sim(RAPIER, new Terrain('rivet-works')),
      lab = sim.engineering!,
      who = arrive(sim, new Vector3(consolePoint.x, consolePoint.y, consolePoint.z))
    lab.ask(1, { do: 'workshop', job: 'delivery', action: 'join' })
    return {
      sim,
      who,
      asks: r => {
        const job = pick(r, ['delivery', 'delivery', 'jump', 'bridge', 'egg'] as const),
          { version } = lab.at(job),
          piece = [Math.floor(r() * 5), Math.floor(near(r, 4)), 1, Math.floor(near(r, 10)), Math.floor(r() * 4)],
          arm = lab.freight.arms[0],
          pose = { pos: [near(r, 1), 0.14, near(r, 2)].map(v => Math.round(v / 0.175) * 0.175), quat: [0, 0, 0, 1] }
        return [
          { do: 'workshop', job, action: 'join' },
          { do: 'workshop', job, action: 'place', piece, version },
          { do: 'workshop', job, action: 'remove', index: 0, version },
          { do: 'workshop', job, action: 'fit', socket: Math.floor(r() * 6), choice: Math.floor(r() * 4), version },
          {
            do: 'workshop',
            job,
            action: pick(r, ['clear', 'undo', 'redo', 'recall', 'test', 'abort', 'leave']),
            version,
          },
          { do: 'dispatch', crane: 0, stop: arm.stop, bay: Math.floor(r() * 3), version: arm.version },
          {
            do: 'place',
            benchVersion: lab.at('delivery').version,
            def: 'brick-2x4',
            color: 1,
            ...pose,
            group: 0,
            clip: null,
          },
          { do: 'remove', benchVersion: lab.at('delivery').version, id: 0 },
          ...building(sim, who, r, kits),
        ]
      },
    }
  },
  'at the football'() {
    const sim = new Sim(RAPIER, new Terrain('blitz-bay')),
      game = sim.football!
    game.join(0)
    game.join(1)
    game.ask(0, { do: 'kickoff' })
    const who = arrive(sim, new Vector3())
    return {
      sim,
      who,
      asks: r => {
        const { snap } = game.field,
          n = () => Math.floor(r() * 6)
        if (r() < 0.05) game.ask(0, { do: 'huddle', snap })
        return [
          { do: 'position', seat: n() },
          { do: 'role', snap, unit: 'attack', role: n() },
          { do: 'difficulty', level: 'hard' },
          { do: 'format', seconds: 180 },
          { do: 'team', snap, unit: 'punt' },
          { do: 'return', snap, lane: n() },
          { do: 'aim', snap, by: 1 },
          { do: 'kick', snap, phase: 'power', elapsed: r() },
          { do: pick(r, ['timeout', 'hurry', 'lock', 'switch', 'huddle']), snap },
          { do: 'call', snap, play: n(), flip: true },
          { do: 'adjust', snap, choice: n() },
          { do: 'steer', snap, x: near(r, 1), y: near(r, 1) },
          { do: 'action', snap, button: pick(r, ['main', 'burst', 'skill']) },
          { do: 'pass', snap, target: n() },
        ].map(request => ({ do: 'football', request }))
      },
    }
  },
}
