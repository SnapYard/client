import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { hurt, blast, splash, addZone } from './blows.ts'
import type { Shot, Zone } from './fighter.ts'
import { flat, _ray, clamp } from './space.ts'

// Shots on their way, and places where something goes on for a while.

const _at = new Vector3(),
  _want = new Vector3()
/** How quickly a player's shot bends after whom it was meant for. */
const BEND = 9

function follow(b: Battle, s: Shot, dt: number) {
  const { who, x, y, z } = s.mark!
  _want.set(who.pos.x + x, who.pos.y + y, who.pos.z + z).sub(s.pos)
  // Never back to somebody it has passed.
  if (!b.alive(who) || s.hit.has(who) || _want.dot(s.vel) <= 0) {
    s.mark = null
    return
  }
  const d = _want.length()
  if (d < 0.3) return
  const v = s.vel.length()
  _want.multiplyScalar(v / d)
  _want.y += (s.fall * d) / v / 2
  s.vel.lerp(_want, 1 - Math.exp(-BEND * dt))
}

/** The next moment of a shot. False when it is over. */
export function flyShot(b: Battle, s: Shot, dt: number) {
  s.prev.copy(s.pos)
  if (s.mark) follow(b, s, dt)
  s.vel.y -= s.fall * dt
  s.pos.addScaledVector(s.vel, dt)
  s.left -= dt
  if (s.left < 0) return false
  const end = (at: Vector3) => {
    if (s.kind === 'bolt') {
      splash(b, s, at)
      if (!b.copied) b.news.push({ type: 'boom', at: at.clone(), r: 0.8 })
    }
    return s.kind !== 'bolt' && s.through
  }
  for (const z of b.zones)
    if (
      z.kind === 'dome' &&
      z.by.side !== s.by.side &&
      s.prev.distanceTo(z.at) > z.r &&
      s.pos.distanceTo(z.at) <= z.r
    ) {
      if (!b.copied) b.news.push({ type: 'boom', at: s.pos.clone(), r: 0.4 })
      return false
    }
  for (const o of b.against(s.by)) {
    if (s.hit.has(o) || o.thing) continue
    const wide = o.radius + (s.kind === 'bolt' ? 0.4 : s.kind === 'arrow' ? 0.18 : s.kind === 'lance' ? 0.3 : 0.02)
    // The nearest the path comes to the middle line of the body.
    const dx = s.pos.x - s.prev.x,
      dz = s.pos.z - s.prev.z,
      l = dx * dx + dz * dz || 1e-9,
      k = clamp(((o.pos.x - s.prev.x) * dx + (o.pos.z - s.prev.z) * dz) / l, 0, 1),
      y = s.prev.y + (s.pos.y - s.prev.y) * k - o.pos.y
    if (Math.hypot(s.prev.x + dx * k - o.pos.x, s.prev.z + dz * k - o.pos.z) > wide || y < -0.1 || y > o.tall + 0.15)
      continue
    s.hit.add(o)
    _at.lerpVectors(s.prev, s.pos, k)
    const head = s.kind === 'arrow' && y > o.tall * 0.74
    hurt(b, o, s.by, s.damage * (head ? 1.5 : 1), {
      shove: s.kind === 'lance' ? 9 : s.kind === 'arrow' ? 3 : 1.5,
      heavy: s.kind === 'lance',
      from: s.prev,
      far: true,
    })
    if (!end(_at)) return false
  }
  if (s.pos.y < b.sim.terrain.heightAt(s.pos.x, s.pos.z)) {
    end(s.pos)
    return false
  }
  const l = s.vel.length() * dt,
    { physics, byCollider } = b.sim.build
  _ray.origin.x = s.prev.x
  _ray.origin.y = s.prev.y
  _ray.origin.z = s.prev.z
  _ray.dir.x = (s.vel.x * dt) / l
  _ray.dir.y = (s.vel.y * dt) / l
  _ray.dir.z = (s.vel.z * dt) / l
  if (
    physics.castRay(
      _ray,
      l,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      c =>
        (s.by.side !== 0 || c.handle !== b.door?.handle) &&
        (byCollider.has(c.handle) || b.sim.terrain.solid.has(c.handle)),
    )
  ) {
    end(s.pos)
    return false
  }
  return true
}

/** The next moment of a zone. False when it is over. */
export function tendZone(b: Battle, z: Zone, dt: number) {
  const t = b.time
  if (z.kind === 'volley' && t >= z.next && t < z.until - 0.2) {
    z.next += 0.16
    for (const o of [...b.against(z.by)])
      if (flat(o.pos, z.at) < z.r + o.radius) hurt(b, o, z.by, 8.5, { far: true, from: z.at })
  }
  if (z.kind === 'fire' && t >= z.next) {
    z.next = t + 0.5
    for (const o of [...b.against(z.by)])
      if (flat(o.pos, z.at) < z.r + o.radius && Math.abs(o.pos.y - z.at.y) < 2) hurt(b, o, z.by, 9, { far: true })
  }
  if (z.kind === 'dome')
    for (const h of b.heroes)
      if (h.side === z.by.side && b.alive(h) && flat(h.pos, z.at) < z.r) h.health = Math.min(h.max, h.health + 6 * dt)
  if (z.kind === 'snare' && !z.used && t > z.born + 0.4) {
    // It waits for those who cannot be hurt yet, and for nobody on a wall above it.
    const near = [...b.against(z.by)].filter(o => !b.on(o, 'safe') && Math.abs(o.pos.y - z.at.y) < 1.5)
    if (near.some(o => flat(o.pos, z.at) < z.r * 0.6 + o.radius)) {
      z.used = true
      z.until = t + 5
      for (const o of near)
        if (flat(o.pos, z.at) < z.r + o.radius) {
          o.until.hold = t + (o.hero ? 1.8 : o.foe?.big ? 2.5 : 5)
          hurt(b, o, z.by, 12, { far: true, from: z.at })
        }
      b.news.push({ type: 'boom', at: z.at.clone(), r: 1 })
    }
  }
  if (z.kind === 'meteor' && t >= z.until && !z.used) {
    z.used = true
    const was = z.by.charge
    blast(b, z.by, z.at, z.r, 165, 14, 8)
    z.by.charge = was
    /* one must not pay for the next */ addZone(b, 'slam', z.by, z.at, z.r, 0.9)
    b.news.push({ type: 'boom', at: z.at.clone(), r: z.r })
  }
  return t < z.until
}
