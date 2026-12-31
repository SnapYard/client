// The wall in the temple and the door it opens, for the tests about them. Pieces go in as a player’s clicks put them there.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import type { SaveData } from '../src/core/build.ts'
import { colorIndex, def } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Orientation } from '../src/core/orientation.ts'
import { stock } from '../src/core/pit.ts'
import { type PairsSpec, piecesOf, wallOf } from '../src/core/puzzles.ts'
import { runsThrough } from '../src/core/puzzles/groove.ts'
import { fittedOf, middleOf } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'

export const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!,
  spec = temple.puzzles![0] as PairsSpec,
  KEY = 'sunstone-temple/sun-wall',
  [X, Z] = temple.at,
  wall = wallOf(spec, X, Z),
  ROOM = new Vector3(X + 9.8, 16.4, Z + 18.5),
  KEPT = 'That belongs to the puzzle',
  PIECES = piecesOf(spec).back.length + piecesOf(spec).picture.length,
  STUDS = 224
export const fresh = (put = true) => {
  const sim = new Sim(RAPIER, new Terrain('desert'))
  sim.terrain.ensure(X + 4, Z + 20, 16)
  if (put) stock(sim)
  sim.step()
  return sim
}
export const visitor = { id: 1, pos: ROOM, seat: null }

/**
 * What a click on the wall asks for, with the crosshair so many studs across and up. With the `ways` that a path goes
 * through the cell, the piece is turned as a builder turns it, a step at a time, until its groove runs both ways.
 */
export function click(sim: Sim, id: string, color: string, across: number, up: number, ways?: number[]): Act {
  const eye = new Vector3(ROOM.x, ROOM.y + 1.5, ROOM.z),
    dir = wall.spot(across, up, 0.14).sub(eye).normalize(),
    turned = (steps: number) => {
      const how = new Orientation()
      how.turn(steps)
      return sim.snapper.solve(def(id), how, sim.snapper.aim(eye, dir, 30), eye, dir, 30)
    },
    s = ways
      ? [0, 1, 2, 3, 4, 5, 6, 7]
          .map(turned)
          .find(t => t?.valid && runsThrough({ def: def(id), quat: t.pose.quat }, wall, ways))
      : turned(0)
  assert.ok(s?.valid, `${id} at ${across}, ${up}: ${s?.reason ?? 'no turn makes its groove run through'}`)
  return {
    do: 'place',
    def: id,
    color: colorIndex(color),
    pos: s.pose.pos.toArray(),
    quat: s.pose.quat.toArray() as [number, number, number, number],
    group: 0,
    clip: s.clip === 'ground' ? 'ground' : s.clip ? [s.clip.part.id, s.clip.index] : null,
  }
}
/** Every piece that is missing: over each cell that has no stone, the tile whose groove follows its path. The last of each is the ways the path goes through. */
export type Missing = [id: string, color: string, across: number, up: number, studs: number, ways: number[]]
export function missing() {
  const stones = spec.stones.join(''),
    fitted = fittedOf(spec)
  return [...spec.solution.join('')].flatMap((c, n): Missing[] =>
    stones[n] === '.' ? [[fitted.get(n)!.id, spec.key[c], ...middleOf(spec, n), 4, fitted.get(n)!.ways]] : [],
  )
}
export function fill(sim: Sim, list = missing()) {
  for (const [id, color, across, up, , ways] of list) {
    assert.equal(act(sim, visitor, click(sim, id, color, across, up, ways)).why, '')
    sim.step()
  }
}
/** Meters to the first solid thing on the way from the hall into the vault. */
export const way = (sim: Sim) =>
  sim.physics.castRay(new RAPIER.Ray({ x: X - 2.1, y: 18, z: Z + 21 }, { x: 0, y: 0, z: 1 }), 4, true)?.timeOfImpact ??
  Infinity
export const copy = (s: SaveData) => JSON.parse(JSON.stringify(s)) as SaveData

/** A world with the door open, and the figure standing so far south of it. */
export function opened(south: number) {
  const sim = fresh(),
    c = sim.character
  sim.terrain.solve([KEY], true)
  c.teleport(new Vector3(X - 2.1, 16.3, Z + 23.3 + south))
  run(sim, 0.5)
  return { sim, c, door: sim.terrain.doors[0] }
}
/** Starts the island over, as its host does. */
export const again = (sim: Sim) => {
  sim.build.clear()
  stock(sim)
}
