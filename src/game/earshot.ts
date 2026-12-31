import type { Vector3 } from 'three'

/** Meters beyond which what happens to a build is seen and not heard, and within which a knock is at its loudest. */
export const EARSHOT = 45,
  CLOSE = 15

type Heard = { type: string; by?: number; pos?: Vector3 }
const damage = (e: Heard) => e.type === 'break' || e.type === 'pop' || e.type === 'impact'

/**
 * Whether something that happened to the builds is heard here. What a player does is heard by that player wherever it is,
 * by others only nearby, and by nobody else in a match, where everybody builds at once. Damage is nobody's doing. In a match
 * it is for everybody near it and for the island's owner. Anywhere else it is heard only by whoever is near, the owner like
 * anybody: a boat left knocking on its pier with every wave was heard across the whole sea.
 */
export function heard(e: Heard, me: number, eye: Vector3, match: boolean) {
  const far = !!e.pos && e.pos.distanceTo(eye) > EARSHOT,
    mine = (e.by ?? 0) === me
  if (damage(e) && !match) return !far
  return mine || !(far || (match && !damage(e)))
}

/** How much of a knock is left at this distance: all of it close by, and less and less out to where nothing is heard. */
export function nearness(e: Heard, eye: Vector3, match: boolean) {
  if (match || !e.pos) return 1
  return Math.max(0, Math.min(1, (EARSHOT - e.pos.distanceTo(eye)) / (EARSHOT - CLOSE)))
}
