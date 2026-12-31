import type { Offshore } from '../core/terrain/offshore.ts'
import { HALF, type Terrain, type Trail } from '../core/terrain.ts'
import type { Machine } from '../core/vehicle.ts'
import type { Sailing } from '../ui/sailing.ts'
import type { Game } from './game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'sim' | 'toolbox' | 'yaw'>>

type Point = { x: number; z: number }
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** Inside the island's own square. */
export const ashore = (p: Point) => Math.max(Math.abs(p.x), Math.abs(p.z)) < HALF

/** A leap from a worm at full speed ends between so many meters further along. */
const ENDS = [7, 9]
/** The key for the side a landing is on, if a rider heading this way is passing one, near enough to leap onto it. */
export function beside(t: Terrain, p: Point, yaw: number) {
  const by = t.landings.find(l => {
    const out = (p.x - l.x) * l.out
    // Where the leap would end, a little way in from the edge.
    const lands = (ahead: number) => Math.abs(t.heightAt(l.x - l.out * 2, p.z - Math.cos(yaw) * ahead) - l.y) < 0.2
    return out > 0 && out < 11 && ENDS.every(lands)
  })
  return by && (by.out * Math.cos(yaw) < 0 ? 'D' : 'A')
}

/** The way over the open sand of a dry world, as the compass gives it: out along the trail, and home again. */
export class Trek {
  private readonly g: Needs
  /** Somebody who has been about on a destination is on the way home. */
  private home = false
  constructor(game: Needs) {
    this.g = game
  }
  guide(compass: Sailing, land: Offshore | undefined, m: Machine | null) {
    const g = this.g,
      t = g.sim.terrain,
      c = g.sim.character,
      here = c.pos,
      inside = ashore(here),
      worm = !!c.perch?.riding
    if (inside) this.home = false
    if (land && !worm) {
      this.home = true
      return
    }
    // On the island only a worm is on its way somewhere, or whoever flies toward the edge.
    if (inside && !worm && !((m?.aloft || c.roost?.riding) && Math.hypot(here.x, here.z) > 178)) return
    if (g.toolbox.held || g.toolbox.kit) return
    const way = t.trails.reduce<Trail | undefined>(
      (a, b) => (!a || range(here, b.to) < range(here, a.to) ? b : a),
      undefined,
    )
    if (!way) return
    const { landing, from, to } = way
    // From the island the trail begins at its edge, so go there first.
    const first = inside && range(here, from) > 30,
      goal = this.home || first ? from : to,
      meters = range(here, goal) + (first ? range(from, to) : 0),
      name = this.home ? t.island.name : meters < 90 ? landing.name : landing.land.spec.name
    compass.set(name, meters, Math.atan2(goal.x - here.x, here.z - goal.z) + g.yaw)
  }
}
