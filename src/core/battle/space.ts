import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import type { Fighter } from './fighter.ts'

// Where things are to each other: angles, distances, what is underfoot and what is in the way.

export const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const facing = (from: Vector3, to: Vector3) => Math.atan2(from.x - to.x, from.z - to.z)
export const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)

const _spot = new Vector3()
/** Made by the first battle, once the physics has loaded. */
export let _ray!: InstanceType<(typeof import('@dimforge/rapier3d-compat'))['Ray']>
export function readyRay(rapier: Pick<typeof import('@dimforge/rapier3d-compat'), 'Ray'>) {
  _ray ??= new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
}

/** The part of somebody that is nearest: a gate can be struck anywhere along it. */
export function nearestSpot(o: Fighter, p: Vector3) {
  return o.wide ? _spot.set(clamp(p.x, o.pos.x - o.wide, o.pos.x + o.wide), o.pos.y, o.pos.z) : o.pos
}

/** Whether nothing solid is between a hero's eyes and somebody. */
export function sees(b: Battle, f: Fighter, o: Fighter) {
  if (!b.nav && !b.entrances) return true
  const x = o.pos.x - f.pos.x,
    y = o.pos.y + o.tall * 0.6 - f.pos.y - 1.25,
    z = o.pos.z - f.pos.z,
    l = Math.hypot(x, y, z) || 1
  _ray.origin.x = f.pos.x
  _ray.origin.y = f.pos.y + 1.25
  _ray.origin.z = f.pos.z
  _ray.dir.x = x / l
  _ray.dir.y = y / l
  _ray.dir.z = z / l
  return !b.sim.physics.castRay(
    _ray,
    Math.max(0.1, l - o.radius),
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    c => c.handle !== b.door?.handle && b.sim.terrain.solid.has(c.handle),
  )
}

/** Whether the view stops short of this. The gate counts, although heroes slip between its bars: they would hide whoever is outside it. */
export const hides = (b: Battle | null | undefined, c: { handle: number; isSensor(): boolean }) =>
  !c.isSensor() || c.handle === b?.door?.handle

/** The top of whatever is underneath, bricks included. What there is to stand on, or null for somebody inside a wall or a rock. */
export function groundAt(b: Battle, p: Vector3) {
  const land = Math.max(b.sim.terrain.heightAt(p.x, p.z), -1),
    { physics, byCollider } = b.sim.build
  _ray.origin.x = p.x
  _ray.origin.y = p.y + 0.9
  _ray.origin.z = p.z
  _ray.dir.x = _ray.dir.z = 0
  _ray.dir.y = -1
  const hit = physics.castRay(
    _ray,
    6,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    c => byCollider.has(c.handle) || b.sim.terrain.solid.has(c.handle),
  )
  if (hit && hit.timeOfImpact < 1e-3) return null
  return hit ? Math.max(land, p.y + 0.9 - hit.timeOfImpact) : land
}

/** Whether something solid stands in the way of a level step, and which way it faces. */
export function wallAhead(b: Battle, f: Fighter, x: number, z: number) {
  const { physics, byCollider } = b.sim.build
  _ray.origin.x = f.pos.x
  _ray.origin.y = f.pos.y + Math.max(0.65, f.tall * 0.3)
  _ray.origin.z = f.pos.z
  _ray.dir.x = x
  _ray.dir.y = 0
  _ray.dir.z = z
  return (
    physics.castRayAndGetNormal(
      _ray,
      f.radius + 0.5,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      c => byCollider.has(c.handle) || b.sim.terrain.solid.has(c.handle),
    )?.normal ?? null
  )
}
