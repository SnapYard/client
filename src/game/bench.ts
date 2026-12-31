import { Quaternion, Vector3 } from 'three'
import type { Part } from '../core/build.ts'
import type { Game } from './game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'sim' | 'voyage'>>

// The workbench that building with fingers goes on, on an island of your own: its measurements, and which build it is for.

/** On an island of your own: half of the workbench at least and at most, in meters, and how far in front of you a new one is. */
export const BENCH = { least: 2.8, plain: 3.6, most: 7, ahead: 4.6 }
/** Meters from the middle of the bench to a build that it is for. */
const CLOSE = 7

const _q = new Quaternion(),
  _v = new Vector3()

/** What is being built on: where, how large, how tall, and which way is its front. */
export interface Bench {
  at: Vector3
  half: number
  high: number
  facing: number
  /** A large model from My builds can need more room than an ordinary bench. */
  reach?: number
}

/** Which build is meant: the one you point at or stand by, on its jack or off it. */
export function nearby(g: Needs): Part | null {
  const { build, garage } = g.sim,
    me = g.sim.character.pos,
    bay = garage.at(me),
    seat = bay && garage.parked(bay)
  if (seat) return seat
  const boat = g.voyage.berthed()?.seat
  if (boat && build.jacksOf(boat.links[0]).length) return boat
  let best: Part | null = null,
    least = CLOSE
  for (const p of build.parts.values()) {
    if (!(p.def.jack || p.def.seat) || p.loose !== undefined) continue
    const d = build.worldPose(p.links[0], { pos: _v, quat: _q }).pos.distanceTo(me)
    if (d < least) {
      least = d
      best = p
    }
  }
  return best
}
