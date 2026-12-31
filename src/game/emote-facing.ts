import { type PerspectiveCamera, Ray, Vector3 } from 'three'
import { EMOTE_RANGE, type Emote } from '../core/emotes.ts'
import type { Sim } from '../core/sim.ts'

const CONE = Math.cos((8 * Math.PI) / 180)
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/**
 * Pick once from the camera's view. Turn from the feet, since the camera is over one shoulder.
 * Alone, a figure turns around to its player, the only one watching. In company it turns to the friend under the
 * crosshair and otherwise stays as it stands (`stood`): the others cannot see the camera it would be turning to.
 */
export function emoteYaw(sim: Sim, camera: PerspectiveCamera, move: Emote, yaw: number, stood = sim.character.yaw) {
  if (move === 'point') return wrap(yaw)
  const { battle, character, others } = sim
  const company = battle ? battle.heroes.some(f => f.player !== null && f.player !== battle.me) : others.size > 0
  if (!company) return wrap(yaw + Math.PI)
  let facing = wrap(stood)

  const eye = camera.position,
    sight = new Ray(eye, camera.getWorldDirection(new Vector3())),
    feet = character.pos,
    low = new Vector3(),
    high = new Vector3(),
    to = new Vector3()
  let best = CONE,
    nearest = Infinity
  function consider(pos: Vector3) {
    const distance = feet.distanceToSquared(pos)
    if (distance >= EMOTE_RANGE ** 2 || (feet.x === pos.x && feet.z === pos.z)) return
    // Aiming at a friend's face should work just as well as aiming at their jacket.
    low.copy(pos).y += 0.45
    high.copy(pos).y += 1.6
    sight.distanceSqToSegment(low, high, undefined, to)
    const length = to.sub(eye).length()
    const alignment = to.normalize().dot(sight.direction)
    if (alignment < CONE || alignment < best - 1e-8 || (Math.abs(alignment - best) <= 1e-8 && distance >= nearest))
      return
    const ray = new sim.build.rapier.Ray(eye, to)
    if (
      sim.physics.castRay(
        ray,
        length,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        c => !c.isSensor() && !sim.isPerson(c),
      )
    )
      return
    best = alignment
    nearest = distance
    facing = Math.atan2(feet.x - pos.x, feet.z - pos.z)
  }

  if (battle) {
    for (const f of battle.heroes) {
      if (f.player !== null && f.player !== battle.me && !f.down && !battle.on(f, 'unseen')) consider(f.pos)
    }
  } else for (const other of others.values()) consider(other.pos)
  return facing
}
