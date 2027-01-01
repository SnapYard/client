import type { Character } from './character.ts'
import type { Group } from './build.ts'

// What everybody who walks about has in common, whether they are played here or at another computer.

export interface MoveInput {
  x: number
  /** Climb, only used while flying. */ y: number
  z: number
  jump: boolean
  run: boolean
  /** Left and right, forward and back as pressed, for gliding and riding. */ steer?: number
  pitch?: number
}

/** What a figure can stand on or ride that is no build, each a field of `Character`: a worm, an eagle. A new one goes in this list. */
const MOUNTS = ['perch', 'roost', 'saddle'] as const
type Mount = (typeof MOUNTS)[number]

/** What it takes to draw somebody and let the world notice them, whether they are playing here or elsewhere. */
export type Person = Pick<
  Character,
  | 'pos'
  | 'prev'
  | 'vel'
  | 'yaw'
  | 'grounded'
  | 'swimming'
  | 'flying'
  | 'gliding'
  | 'bank'
  | 'nose'
  | 'normal'
  | 'landed'
  | 'seat'
  | Mount
>

/** Whether a creature has them on its back, riding it or just standing there. */
export function carried(c: Pick<Person, Mount>) {
  for (const m of MOUNTS) if (c[m]) return true
  return false
}
/** Whether they are steering the creature that carries them. */
export function reins(c: Pick<Person, Mount>) {
  for (const m of MOUNTS) if (c[m]?.riding) return true
  return false
}

/** Moves a figure in place of its own legs, when somebody at another computer plays it. */
export interface Lead {
  /** Whether its player struck from the air, which they know before we see it jump. */
  readonly leaping: boolean
  step(c: Character, dt: number): void
  /** Something has knocked it, which only its player's computer can act out. */
  shove(x: number, y: number, z: number, secs: number): void
  /** It has been put somewhere else. */
  moved(c: Character): void
}

/** Leans on something with all a person has: a car rolls, but its tires hold it when pushed from the side. */
export function pushOn(group: Group, at: { x: number; y: number; z: number }, dx: number, dz: number, fastest: number) {
  if (!group.body.isDynamic()) return
  const v = group.body.velocityAtPoint(at)
  if (v.x * dx + v.z * dz < fastest) group.body.addForceAtPoint({ x: dx * 620, y: 0, z: dz * 620 }, at, true)
}
