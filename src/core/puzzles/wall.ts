/** What every puzzle on a wall has: where the wall is, which way it faces and how big it is. A board may also lie on the floor. */
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Pose } from '../build.ts'
import { COLORS, type PartDef } from '../catalog.ts'
import { num, one, row, said, text, type Check } from '../check.ts'
import { PLATE, STUD } from '../units.ts'

export interface Wall {
  /** Permanent: a saved world remembers by it that the puzzle is solved. */
  id: string
  /** The lower left corner of the back of the wall as seen from the room, x and z, in meters. Of a floor, its south-west corner. */
  at: [number, number]
  /** The height of its bottom edge, or of the underside of a floor. */
  plates: number
  /** The way its studs face, out into the room. `up` is a floor: across runs east, and up the board runs north. */
  faces: 'north' | 'south' | 'east' | 'west' | 'up'
  /** Studs across and up. */
  size: [number, number]
}
/** A piece of a wall, where it goes. */
export type Laid = { def: PartDef; color: number; pose: Pose }
/** A stud to cover: the middle of its top, and the color it needs. */
export type Cell = { pos: Vector3; color: number }

const OUT = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as const,
  UP = new Vector3(0, 1, 0)
/** A piece turned so many quarters on the wall, against the clock as seen from the room. */
export const quarters = (n: number) => new Quaternion().setFromAxisAngle(UP, (n * Math.PI) / 2)

/** Where the wall is, given where the middle of its destination is. A rail that faces a room has the same ways out and across. */
export function wallOf(p: Pick<Wall, 'at' | 'plates' | 'faces'>, x = 0, z = 0) {
  const out = p.faces === 'up' ? UP.clone() : new Vector3(OUT[p.faces][0], 0, OUT[p.faces][1]),
    // Up the board: to the sky on a wall, and to the north on a floor.
    rise = p.faces === 'up' ? new Vector3(0, 0, -1) : UP.clone(),
    right = rise.clone().cross(out),
    corner = new Vector3(x + p.at[0], p.plates * PLATE, z + p.at[1])
  return {
    out,
    right,
    up: rise,
    /** Turns a piece so that its top faces the room, its width runs across and its depth runs up. */
    quat: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, out, rise.clone().negate())),
    /** A place on the wall: studs across, studs up, and meters out from its back. */
    spot: (across: number, up: number, off = 0) =>
      corner
        .clone()
        .addScaledVector(right, across * STUD)
        .addScaledVector(rise, up * STUD)
        .addScaledVector(out, off),
  }
}

// ---------------------------------------------------------------- checking
/** One letter or sign, as a name. */
export const LETTER = /^[!-~]$/
export const color: Check = (v, at, say) => {
  if (typeof v !== 'string' || !COLORS.some(c => c.name === v)) say(`${at}: there is no color called ${said(v)}`)
}
export const whole =
  (lo: number, hi: number): Check =>
  (v, at, say) => {
    if (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi)
      say(`${at} should be a whole number from ${lo} to ${hi}`)
  }
/** What the file of every wall says. */
export const WALL = {
  id: text(20, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  at: row(num(-104, 104), num(-104, 104)),
  plates: whole(-20, 1000),
  faces: one(Object.keys(OUT)),
  size: row(whole(4, 48), whole(4, 24)),
}
/** The same for a kind that may lie on the floor. A wall is still at most 24 studs high: `tooHigh` says so. */
export const LYING = { ...WALL, faces: one([...Object.keys(OUT), 'up']), size: row(whole(4, 48), whole(4, 48)) }
/** How high a wall may be, in studs. Nobody reaches higher. A floor is walked on, so it may be as deep as it is wide. */
export const HIGH = 24
export const tooHigh = (p: Wall) => p.faces !== 'up' && p.size[1] > HIGH
/** What its file calls the thing it is built on. */
export const called = (p: Wall) => (p.faces === 'up' ? 'floor' : 'wall')
