import { besideMountain, onTop, quay, summitGate, type Point, type Sanctuary, type Way } from '../core/sanctuary.ts'

/** How far from its middle somebody in the air is shown the gate on top, in meters. */
const OVER = 170
/** And how far below that gate they may be: whoever skims the water is not on the way up there. */
const LOW = 12

/** Whether somebody is as near as that. */
export const inSight = ({ at: [x, z] }: Sanctuary, p: Point) => Math.hypot(p.x - x, p.z - z) < OVER

/** Somebody near the mountain, as far as it matters to whether they are shown the way in. */
export interface Comer {
  at: Point
  /** On their own feet or swimming, in a machine that has come to rest, flying, or in a boat. */
  how: 'foot' | 'parked' | 'flying' | 'boat'
  /** Whether the marker of the mountain is on. */
  tracking: boolean
  /** Whether they have been through it all, or have just come out and are on their way. Then only the marker shows them anything. */
  through: boolean
}
/**
 * Which way in to point at, or none. Whoever is on the mountain, or swims beside it, gets the nearest that they can reach: the gate
 * on top if they are up there, and the pier from anywhere lower. Whoever only flies by is shown one if they follow the marker, and
 * a boat is led to the pier as it always was.
 */
export function wayIn(site: Sanctuary, { at, how, tracking, through }: Comer): Way | null {
  if (how === 'boat' || (through && !tracking)) return null
  if (how === 'flying') return tracking && inSight(site, at) && at.y > summitGate(site).y - LOW ? 'summit' : null
  if (onTop(site, at)) return 'summit'
  return how === 'foot' && besideMountain(site, at) ? 'pier' : null
}

/** Meters from the middle of the mountain to where one swims clear of its rocks: around its back corners, and around those beside the pier. */
const BACK = { along: 66, across: 54 },
  FRONT = { along: 84, across: 70 }
/** From where on the pier is straight ahead. */
const AHEAD = 76
/**
 * Where to swim next for the pier, and how far it is in all. It is at one end of the mountain, and the straight way there from the
 * others would be through the rock.
 */
export function roundTo(site: Sanctuary, { x, z }: Point) {
  const q = quay(site),
    [X, Z] = site.at,
    far = (path: [number, number][]) => path.reduce((sum, [a, b], i) => sum + gap(a, b, path[i - 1] ?? [x, z]), 0),
    gap = (a: number, b: number, [c, d]: [number, number]) => Math.hypot(a - c, b - d),
    pier: [number, number] = [q.x, q.z]
  let best = [pier]
  if (x > X - AHEAD) {
    const behind = x > X + BACK.along - 2,
      by = (s: number) => {
        const path: [number, number][] = [[X - FRONT.along, Z + s * FRONT.across], pier]
        if (behind && s * (z - Z) < BACK.across - 2) path.unshift([X + BACK.along, Z + s * BACK.across])
        return path
      },
      // Whoever is at a side is not sent through to the other.
      sides = behind ? [by(1), by(-1)] : [by(z > Z ? 1 : -1)]
    best = sides.sort((a, b) => far(a) - far(b))[0]
  }
  return { x: best[0][0], z: best[0][1], far: far(best) }
}
