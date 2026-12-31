// What a guest could soundly ask for on any island, for the tests that spoil it.
import type { Vector3 } from 'three'
import type { Actor } from '../src/core/act.ts'
import { boatKit } from '../src/core/boatyard.ts'
import { PARTS } from '../src/core/catalog.ts'
import { Other } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { type Dice, pick } from './fuzz.ts'
import RAPIER from './physics.ts'
import { SHUTTER } from './rigs.ts'
import { drop, type Seat, seatOf, start } from './worlds.ts'

export const SEED = Number(process.env.FUZZ_SEED ?? 1),
  ROUNDS = Number(process.env.FUZZ_ROUNDS ?? 1)

/** A world with somebody from another computer in it, and what they could soundly ask for now. */
export interface Place {
  sim: Sim
  who: Actor
  asks(r: Dice): unknown[]
}
export const arrive = (sim: Sim, at: Vector3, id = 1): Actor => {
  const o = new Other(sim.build, id)
  o.pos.copy(at)
  sim.others.set(id, o)
  return { id, pos: o.pos, seat: null }
}
export const some = (r: Dice, sim: Sim) => pick(r, [...sim.build.parts.keys(), -1, 1e9]) ?? 1
export const near = (r: Dice, by = 9) => (r() - 0.5) * 2 * by

/** What can be asked for on any island. */
export function building(sim: Sim, who: Actor, r: Dice, kits: readonly unknown[]): unknown[] {
  const id = some(r, sim),
    seat = who.seat?.id ?? id,
    at = [id, 0],
    x = who.pos.x + near(r),
    z = who.pos.z + near(r),
    spot = [Math.round(x / 0.35) * 0.35, sim.terrain.heightAt(x, z), Math.round(z / 0.35) * 0.35]
  let put: unknown = {
    do: 'place',
    def: 'brick-2x4',
    color: 1,
    pos: spot,
    quat: [0, 0, 0, 1],
    group: 0,
    clip: 'ground',
  }
  try {
    if (r() < 0.5) put = drop(sim, pick(r, ['brick-2x4', 'plate-2x4', 'seat', 'jack', 'balloon']), x, z)
  } catch {
    // Nothing goes there. The other will be refused.
  }
  return [
    put,
    { do: 'place', def: pick(r, PARTS).id, color: 1, pos: spot, quat: [0, 0, 0, 1], group: 0, clip: at },
    {
      do: 'place',
      def: 'brick-2x4',
      color: 1,
      pos: [0, 1, 0],
      quat: [0, 1, 0, 0],
      group: sim.build.parts.get(id)?.links[0].group.id ?? 1,
      clip: at,
    },
    { do: 'remove', id },
    { do: 'chip', building: Math.floor(r() * 12), piece: Math.floor(r() * 40) },
    { do: 'raze', building: Math.floor(r() * 12) },
    {
      do: 'move',
      id,
      by: pick(r, [
        [0.35, 0, 0],
        [0, 0.14, 0],
        [2, 2, 2],
        [0, 0, -0.35],
      ]),
    },
    { do: 'stamp', kit: pick(r, kits), turns: Math.floor(r() * 4), at: spot },
    { do: pick(r, ['release', 'unground']), at },
    { do: 'service', seat, bench: id, action: pick(r, ['repair', 'lower', 'paint']) },
    { do: 'launch', boat: pick(r, ['raft', 'launch', 'volcano-island/emberkeel']), port: r() < 0.5 },
    { do: pick(r, ['take', 'want']), find: 'volcano-island/emberkeel', on: r() < 0.5 },
    { do: 'assemble', bench: id, car: pick(r, ['roadster', 'buggy']) },
    { do: 'lift', at, color: 2 },
    { do: 'pull', rig: SHUTTER },
    { do: pick(r, ['undo', 'redo']) },
    { do: 'home' },
    { do: 'channel', id, n: 1 + Math.floor(r() * 9) },
    { do: 'key', id: seat, key: pick(r, ['w', 'a', 's', 'd']), channels: [1, 5] },
    { do: 'press', seat, n: pick(r, [1, 2, 7, null]) },
    { do: 'reverse', seat, n: 3 },
    { do: 'flip', seat },
    { do: 'emote', move: pick(r, ['wave', 'dance', null]), yaw: near(r, 3), pitch: near(r, 1) },
    { do: 'hero', id: pick(r, ['ranger', 'wizard', 'raider']) },
    { do: 'buy', site: Math.floor(r() * 9) },
    { do: pick(r, ['ready', 'scrap']) },
    { do: 'fire', yaw: near(r, 4), pitch: near(r, 1), power: r() },
    { do: 'dispatch', crane: 0, stop: 1, bay: 1, version: 0 },
    { do: 'workshop', job: 'jump', action: 'join' },
    { do: 'football', request: { do: 'kickoff' } },
    { do: pick(r, ['explode', '__proto__', 'constructor']) },
  ]
}
/** Builds that somebody might have saved: a car, a boat, and two pieces on a jack. */
export const kits = (() => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  start({ sim } as Seat)
  return JSON.parse(
    JSON.stringify([
      sim.build.pack(seatOf(sim).links[0]),
      sim.build.pack(seatOf(sim, true).links[0]),
      boatKit(sim, 'raft'),
      {
        parts: [
          { def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
          { def: 'seat', color: 0, pos: [0, 0.42, 0], quat: [0, 0, 0, 1], keys: { w: [2] }, channel: 3, up: true },
        ],
        edges: [[0, 0, 1, 0, 4, 'stud']],
      },
    ]),
  ) as unknown[]
})()
