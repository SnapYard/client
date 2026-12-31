// The wall of pairs in the temple, for the tests about it: its file, a world with it, and what a player’s click puts there.
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import type { Act } from '../src/core/act.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { stock } from '../src/core/pit.ts'
import { type PairsSpec, wallOf } from '../src/core/puzzles.ts'
import { fitFor, waysThrough } from '../src/core/puzzles/groove.ts'
import { middleOf, pairsOf, tilesOf } from '../src/core/puzzles/pairs.ts'
import { beside, wayBetween } from '../src/core/puzzles/paths.ts'
import { quarters } from '../src/core/puzzles/wall.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import RAPIER from './physics.ts'

export const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!,
  spec = temple.puzzles![0] as PairsSpec,
  [X, Z] = temple.at,
  wall = wallOf(spec, X, Z),
  path = spec.solution.join(''),
  stones = spec.stones.join(''),
  letters = Object.keys(spec.key),
  cellsOf = (letter: string) => [...path].flatMap((c, n) => (c === letter && stones[n] === '.' ? [n] : []))

/** The cells of a path of the solution, from one of its stones to the other. */
export const wayOf = (letter: string) =>
  wayBetween(beside(10, 7), ...pairsOf(spec)[letters.indexOf(letter)].ends, n => path[n] === letter)!
/** The piece of the wall whose groove runs through a cell of a way, and how it is turned: the solution's way, unless another is given. */
export const fit = (n: number, way = wayOf(path[n])) =>
  fitFor(tilesOf(spec), wall.quat, wall, waysThrough(way, 10)[way.indexOf(n)])!

/**
 * What a player's click asks for: a flat piece on one cell. It is the piece that the path of the solution needs there,
 * turned as it needs it, unless a piece is named: that one lies as the wall does.
 */
export const lay = (n: number, color: string, id?: string, way?: number[], turned = 0): Act => {
  const [i, j] = middleOf(spec, n),
    piece = id ? { id, turn: 0 } : fit(n, way)
  return {
    do: 'place',
    def: piece.id,
    color: colorIndex(color),
    pos: wall.spot(i, j, 0.14).toArray(),
    quat: wall.quat
      .clone()
      .multiply(quarters(piece.turn + turned))
      .toArray() as [number, number, number, number],
    group: 0,
    clip: null,
  }
}
export function put(sim: Sim, n: number, color: string, id?: string, way?: number[], turned = 0) {
  const a = lay(n, color, id, way, turned) as Extract<Act, { do: 'place' }>,
    part = sim.build.place(a.def, a.color, { pos: new Vector3(...a.pos), quat: new Quaternion(...a.quat) }, null)
  assert.ok(part, `${color} on ${n}`)
  sim.step()
  return part
}
/** A fresh temple, and everything that is said to happen on its wall. */
export function fresh(fill?: (sim: Sim) => void) {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    told: string[] = []
  sim.puzzles.listeners.push(e => told.push(e.type === 'solved' ? e.type : `${e.type} ${letters[e.pair.n]}`))
  stock(sim)
  fill?.(sim)
  sim.step()
  return { sim, told, wall: sim.puzzles.list[0] }
}
export const linked = (sim: Sim) => sim.puzzles.list[0].pairs.flatMap(p => (p.way ? [letters[p.n]] : [])).join('')
