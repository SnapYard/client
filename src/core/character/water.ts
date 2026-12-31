import type { BuildWorld } from '../build.ts'
import { NO_ROOFS } from '../calm.ts'
import type { Character } from '../character.ts'
import type { MoveInput } from '../person.ts'
import { PLATE } from '../units.ts'
import { waterHeight } from '../water.ts'
import { RADIUS } from './shape.ts'

/** How high the water is somewhere: that of a pool, or the sea with its waves. */
export function waterAt({ terrain }: BuildWorld, x: number, z: number, t: number) {
  const pond = terrain?.pool
  if (pond && (x - pond.x) ** 2 + (z - pond.z) ** 2 <= pond.radius ** 2) return pond.level
  return waterHeight(x, z, t, terrain?.roofs ?? NO_ROOFS)
}
/** Follow the same traveling wave as the water mesh. Move the feet through
 * the controller (including at banks and under boats), never teleport the head.
 * A fall sheds its vertical speed on entry, even after bailing out of a plane. Gives whether they kicked off. */
export function surface(
  c: Character,
  build: BuildWorld,
  level: number,
  depth: number,
  dt: number,
  time: number,
  kick: boolean,
) {
  const { x, z } = c.pos,
    v = c.vel
  const stroke = Math.min(1, Math.hypot(v.x, v.z) / 3.35)
  const ahead = waterAt(build, x + v.x * dt, z + v.z * dt, time + dt)
  const target = 1.01 - 0.21 * stroke
  v.y = Math.max(-3, Math.min(8, (ahead - level) / dt + (depth - target) * 10))
  // Holding jump strokes faster in open water and helps climb a steep bank.
  if (
    kick &&
    c.pace &&
    (c.grounded ||
      (build.terrain?.heightAt(x - 0.7 * Math.sin(c.yaw), z - 0.7 * Math.cos(c.yaw)) ?? -10) > level - 0.55)
  ) {
    v.y = 7
    return true
  }
  return false
}

/** Take the last step out of knee-deep water. Only reach for low ground
 * ahead, never for a boat, a floating build or the face of a cliff. */
export function wade(c: Character, build: BuildWorld, input: MoveInput, depth: number) {
  if (c.pos.y >= 0.025 || depth >= 1.44 || !c.pace || c.flying || c.gliding) return
  const terrain = build.terrain
  if (!terrain || !(input.x || input.z)) return
  const reach = (RADIUS + 0.24) / Math.hypot(input.x, input.z)
  const bank = terrain.heightAt(c.pos.x + reach * input.x, c.pos.z + reach * input.z)
  const rise = bank - c.pos.y
  if (rise > 0.5 * PLATE && rise < 1.56) c.vel.y = Math.max(c.vel.y, Math.min(5.1, 1.9 + rise * 3))
}
