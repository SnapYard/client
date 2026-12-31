// The casting floor of the Cinder Forge, for the tests about it: its file, and an island with it on.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { colorIndex } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { stock } from '../src/core/pit.ts'
import { type MoldsSpec, wallOf } from '../src/core/puzzles.ts'
import { boardTop, middleOf } from '../src/core/puzzles/board.ts'
import type { Pot } from '../src/core/puzzles/rects.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import RAPIER from './physics.ts'

export const volcano = DESTINATIONS.find(d => d.id === 'volcano-island')!,
  spec = volcano.puzzles!.find(p => p.id === 'casting-floor') as MoldsSpec,
  path = spec.solution.join(''),
  stones = spec.stones.join(''),
  letters = Object.keys(spec.key),
  /** The cell in a row and a column, both from 0 at the top left. */
  at = (row: number, column: number) => row * 7 + column,
  /** The floor's own height: the quay around it, in meters. */
  QUAY = 1.54
export const close = (a: Vector3, b: readonly number[], what = '') =>
  assert.ok(a.distanceTo(new Vector3(...b)) < 1e-6, `${what} ${a.toArray()} is not ${b}`)

/** The island with its forge, and everything that is said to happen on the casting floor. */
export function fresh() {
  const sim = new Sim(RAPIER, new Terrain('island')),
    told: string[] = []
  sim.puzzles.listeners.push(e => told.push(e.type === 'solved' ? e.type : `${e.type} ${letters[e.pair.n]}`))
  stock(sim)
  sim.step()
  const land = sim.terrain.offshore.find(o => o.spec === volcano)!,
    wall = wallOf(spec, land.x, land.z),
    floor = sim.puzzles.list.find(p => p.spec === spec)!
  /** What a player's click does: a flat piece on one cell. */
  const put = (n: number, color: string, id = spec.tile!) => {
    const [i, j] = middleOf(spec, n),
      pose = { pos: wall.spot(i, j, boardTop(spec) * PLATE), quat: wall.quat.clone() },
      part = sim.build.place(id, colorIndex(color), pose, null)
    assert.ok(part, `${color} on ${n}`)
    sim.step()
    return part
  }
  const poured = () => floor.pairs.flatMap(p => (p.way ? [letters[p.n]] : [])).join('')
  return { sim, told, land, wall, floor, put, poured }
}

/** A grid cut into rectangles at random, with a pot somewhere in each. */
export function cut(w: number, h: number, any: (n: number) => number): Pot[] {
  const pots: Pot[] = []
  const go = (x: number, y: number, wide: number, tall: number) => {
    const cells = wide * tall
    if (cells <= 9 && (cells <= 3 || !any(3))) {
      pots.push({ cell: (y + any(tall)) * w + x + any(wide), cells })
      return
    }
    if (wide > 1 && (tall === 1 || any(2))) {
      const k = 1 + any(wide - 1)
      go(x, y, k, tall)
      go(x + k, y, wide - k, tall)
    } else {
      const k = 1 + any(tall - 1)
      go(x, y, wide, k)
      go(x, y + k, wide, tall - k)
    }
  }
  go(0, 0, w, h)
  return pots
}
