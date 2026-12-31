import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { DEFENSES } from '../defenses.ts'
import { LEVELS } from '../levels.ts'
import { HARD, hurt, explode, sweep, addZone, shoot } from './blows.ts'
import type { Deed, Fighter } from './fighter.ts'
import { near, facing, flat, nearestSpot, groundAt, wallAhead, clamp } from './space.ts'

// One foe's step: whom it is after, how it gets there, and how it strikes.

/** How many may crowd around one hero with their weapons out. The rest circle and wait. */
const CROWD = 3
const FALL = 24
const _aimed = new Vector3(),
  _at = new Vector3()

function pickTarget(b: Battle, f: Fighter) {
  // In smoke the small are lost. A big one still lashes out at whoever is right in front of it.
  const blind = !!b.inside(f.pos, 'smoke', 1 - f.side)
  if (blind && !f.foe!.big) {
    f.target = null
    f.mind = 0.3
    return
  }
  let best: Fighter | null = null,
    least = Infinity
  const foe = f.foe!,
    out = b.outside(f.pos)
  for (const o of b.against(f)) {
    if (
      b.beacon &&
      (o.thing ||
        flat(o.pos, f.pos) > foe.sight ||
        (!foe.range &&
          !foe.fly &&
          (Math.abs(o.pos.y - f.pos.y) > 3 || (b.gate && !b.gate.down && b.outside(o.pos) !== out))))
    )
      continue
    if (b.on(o, 'unseen')) continue
    if (
      (blind || b.inside(o.pos, 'smoke', o.side)) &&
      !(foe.big && !o.thing && flat(o.pos, f.pos) - o.radius - f.radius < foe.reach * 0.78)
    )
      continue
    const d =
      flat(o.pos, f.pos) * (o === f.target ? 0.75 : 1) * (o.player === null ? 1 : 0.8) /* rather people than bots */
    if (d < least) {
      least = d
      best = o
    }
  }
  // Nobody in the way, so whatever they came for.
  if (!best && !blind && b.beacon && !foe.fly) {
    const t = b.gate && !b.gate.down && out && f.ladder < 0 ? b.gate : b.beacon
    if (
      !t.down &&
      flat(nearestSpot(t, f.pos), f.pos) < (foe.range ? 14 : foe.reach + f.radius + 2.5) &&
      Math.abs(t.pos.y - f.pos.y) < 3.5
    )
      best = t
  }
  f.target = best
  f.mind = 0.45 + Math.random() * 0.3
}

/** Whether a foe can walk to this hero: at a castle not while the gate is between them, nor up onto a wall. */
function reachable(b: Battle, f: Fighter, o: Fighter) {
  if (b.entrances) return true
  if (!b.home || o.thing || Math.abs(o.pos.y - f.pos.y) > 3) return false
  return !b.gate || b.gate.down || b.outside(o.pos) === b.outside(f.pos)
}

export function moveFoe(b: Battle, f: Fighter, n: number, dt: number) {
  const foe = f.foe!,
    t = b.time
  f.prev.copy(f.pos)
  f.since += dt
  if ((b.sim.steps + n) % 12 === 0)
    f.ward = b.foes.some(e => e.foe!.ward && !b.on(e, 'stun') && flat(e.pos, f.pos) < e.foe!.ward)
  if (foe.fly) {
    if ((f.mind -= dt) < 0 || (f.target && !b.alive(f.target))) pickTarget(b, f)
    flyFoe(b, f, dt)
    return
  }
  if (f.climbs) {
    climbLadder(b, f, dt)
    return
  }
  const floored = b.on(f, 'floor') || f.air,
    stunned = floored || b.on(f, 'stun')
  if (b.inside(f.pos, 'smoke', 0)) f.until.weak = t + 0.2
  if ((f.mind -= dt) < 0 || (f.target && !b.alive(f.target))) pickTarget(b, f)
  let x = 0,
    z = 0
  const o = f.target,
    op = o ? _aimed.copy(nearestSpot(o, f.pos)) : null,
    d = op ? flat(op, f.pos) : 0,
    gap = o ? d - o.radius - f.radius : 0
  if (stunned) f.deed = null
  else if (f.deed) strikeBlow(b, f, f.deed, dt)
  else if (o && op) {
    const yaw = facing(f.pos, op)
    const walks = reachable(b, f, o)
    if (!walks) f.course[0] = 0
    else if ((b.sim.steps + n) % 6 === 0 || !f.course[0]) {
      f.course = b.after(f, o)
      f.sight = !b.entrances || !foe.range || b.sees(f, o)
    }
    const [cx, cz] = f.course,
      lost = !f.sight,
      round = walks && (lost || gap > 3.4)
    f.yaw += near((round ? Math.atan2(-cx, -cz) : yaw) - f.yaw) * (1 - Math.exp(-(foe.big ? 3 : 8) * dt))
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw)
    if (foe.range) {
      // Archers keep their distance. Backing off is slower than walking, and the last few stand and fight, so none can be chased for ever.
      const go = lost || d > foe.range ? 1 : d < 6.5 && b.enemies > 3 ? -0.55 : 0
      x = (go > 0 && round ? cx : fx) * go
      z = (go > 0 && round ? cz : fz) * go
      if (!go) {
        x = fz * f.turn * 0.35
        z = -fx * f.turn * 0.35
      }
      if (!lost && d < foe.range + 2 && d > 3 && f.since > foe.rest) f.deed = { do: 'draw', t: 0, end: foe.wind }
    } else {
      const crowd =
          !foe.big &&
          !foe.bomb &&
          !o.thing &&
          !f.near &&
          b.foes.filter(e => e.near && e.target === o && !e.foe!.big).length >= (foe.id === 'runt' ? CROWD + 4 : CROWD),
        hold = crowd ? 3.4 : foe.reach * 0.62
      f.near = !crowd && gap < 3.4
      if (gap > hold) {
        x = round ? cx : fx
        z = round ? cz : fz
        if (o.thing) {
          const w = b.nav?.way(b.home!, f.pos.x, f.pos.z, f.pos.y)
          if (w) [x, z] = w
        } /* around the towers, not into them */
      } else if (crowd) {
        x = fz * f.turn * 0.45 - (gap < 2.6 ? fx * 0.5 : 0)
        z = -fx * f.turn * 0.45 - (gap < 2.6 ? fz * 0.5 : 0)
      }
      if (
        !crowd &&
        gap < foe.reach * 0.78 &&
        f.since > foe.rest &&
        Math.abs(near(yaw - f.yaw)) < 0.5 &&
        Math.abs(o.pos.y - f.pos.y) < 2.4
      )
        f.deed = { do: 'swing', t: 0, end: foe.wind + 0.35 }
    }
  } else if (b.home && b.nav && b.phase === 'wave') {
    const l = f.ladder >= 0 && b.outside(f.pos) ? b.ladders[f.ladder] : null
    if (l) {
      const lx = l.foot.x - f.pos.x,
        lz = l.foot.z - f.pos.z,
        far = Math.hypot(lx, lz)
      if (far < 0.9) {
        if (l.up >= 1 && !b.foes.some(e => e.climbs && e.ladder === f.ladder && e.pos.y - l.foot.y < e.tall + 0.5)) {
          f.climbs = true
          f.near = false
          return
        }
      } else {
        x = lx / far
        z = lz / far
      }
    } else {
      const w = b.nav.way(b.home!, f.pos.x, f.pos.z, f.pos.y)
      if (w) [x, z] = w
      else {
        const lx = b.beacon!.pos.x - f.pos.x,
          lz = b.beacon!.pos.z - f.pos.z,
          far = Math.hypot(lx, lz) || 1
        x = lx / far
        z = lz / far
      }
    }
    if (x || z) f.yaw += near(Math.atan2(-x, -z) - f.yaw) * (1 - Math.exp(-(foe.big ? 3 : 7) * dt))
  } else {
    x = Math.sin(t * 0.7 + f.id) * 0.3
    z = Math.cos(t * 0.9 + f.id * 2) * 0.3
    if (x || z) f.yaw += near(Math.atan2(-x, -z) - f.yaw) * dt * 2
  }
  if (!o) f.near = false
  walk(b, f, n, x, z, stunned, dt)
}

/** Goes that way, but not through walls, other foes or heroes, and falls if there is nothing underfoot. */
function walk(b: Battle, f: Fighter, n: number, x: number, z: number, stunned: boolean, dt: number) {
  const foe = f.foe!
  const speed = foe.speed * (b.on(f, 'hold') ? 0 : f.climbs ? 0 : inStakes(b, f) ? 0.45 : 1)
  x *= speed
  z *= speed
  // Nobody stands inside anybody else, and heroes are not walked through.
  for (const e of b.foes)
    if (e !== f && !e.foe!.fly) {
      const a = f.pos.x - e.pos.x,
        c = f.pos.z - e.pos.z,
        r = f.radius + e.radius + 0.12,
        q = a * a + c * c
      if (q < r * r && Math.abs(e.pos.y - f.pos.y) < 1.5) {
        const l = Math.sqrt(q) || 0.01,
          k = (r - l) * 9 * (e.radius > f.radius ? 1.6 : e.radius < f.radius ? 0.1 : 0.6)
        x += (a / l) * k
        z += (c / l) * k
      }
    }
  for (const e of b.heroes)
    if (!e.down) {
      const a = f.pos.x - e.pos.x,
        c = f.pos.z - e.pos.z,
        r = f.radius + e.radius,
        q = a * a + c * c
      if (q < r * r && Math.abs(e.pos.y - f.pos.y) < 1.5) {
        const l = Math.sqrt(q) || 0.01
        x += (a / l) * (r - l) * 16
        z += (c / l) * (r - l) * 16
      }
    }
  const k = 1 - Math.exp(-(stunned ? (f.air ? 0.3 : 5) : 9) * dt)
  f.vel.x += ((stunned ? 0 : x) - f.vel.x) * k
  f.vel.z += ((stunned ? 0 : z) - f.vel.z) * k
  const v = Math.hypot(f.vel.x, f.vel.z)
  if (v > 0.2 && (b.sim.steps + n) % 4 === 0) {
    const w = wallAhead(b, f, f.vel.x / v, f.vel.z / v)
    if (w) {
      const into = f.vel.x * w.x + f.vel.z * w.z
      if (into < 0) {
        f.vel.x -= into * w.x
        f.vel.z -= into * w.z
        f.vel.x += -w.z * f.turn * 1.6
        f.vel.z += w.x * f.turn * 1.6
      }
    }
  }
  f.pos.x += f.vel.x * dt
  f.pos.z += f.vel.z * dt
  if ((b.sim.steps + n) % 5 === 0) {
    // Whoever has been pushed into stone goes back to where they last stood clear of it.
    const y = groundAt(b, f.pos)
    if (y !== null) {
      f.floor = y
      ;(f.clear ??= new Vector3()).copy(f.pos)
    } else if (f.clear) {
      f.pos.x = f.clear.x
      f.pos.z = f.clear.z
      f.vel.x = f.vel.z = 0
      f.turn = -f.turn
    }
  }
  if (f.air) {
    f.vel.y -= FALL * dt
    f.pos.y += f.vel.y * dt
    if (f.pos.y <= f.floor) {
      f.pos.y = f.floor
      f.air = false
      f.vel.y = 0
    }
  } else if (f.floor < f.pos.y - 0.9) {
    f.air = true
    f.vel.y = 0
  } else f.pos.y += (f.floor - f.pos.y) * (1 - Math.exp(-14 * dt))
  if (f.pos.y < -0.9) {
    f.health = 0
    b.foes.splice(b.foes.indexOf(f), 1)
    b.news.push({ type: 'fall', who: f })
  }
}

/** Whether it is in among sharpened stakes. */
function inStakes(b: Battle, f: Fighter) {
  for (const s of b.sites)
    if (
      s.kind === 'stakes' &&
      s.level &&
      flat(s.pos, f.pos) < DEFENSES.stakes.reach + f.radius * 0.5 &&
      Math.abs(s.pos.y - f.pos.y) < 2
    )
      return true
  return false
}

/** Up a ladder, one after another. A good knock sends them off it. */
function climbLadder(b: Battle, f: Fighter, dt: number) {
  const l = b.ladders[f.ladder],
    high = l.top.y - l.foot.y
  if (b.on(f, 'stun') || b.on(f, 'floor') || f.air || !l.on) {
    f.climbs = false
    f.air = true
    f.pos.z = l.foot.z - 0.6
    f.vel.set((Math.random() - 0.5) * 2, 0, -3)
    f.floor = l.foot.y
    return
  }
  f.vel.set(0, 2.3 * (b.on(f, 'hold') ? 0 : 1), 0)
  f.pos.y += f.vel.y * dt
  const k = clamp((f.pos.y - l.foot.y) / high, 0, 1),
    over = clamp((k - 0.93) / 0.07, 0, 1)
  f.yaw += near(facing(l.foot, l.top) - f.yaw) * 0.2
  f.pos.x += (l.foot.x - f.pos.x) * 0.1
  f.pos.z = l.foot.z + (l.top.z - l.foot.z) * (k * 0.14 + over * 0.86)
  if (k >= 1) {
    f.climbs = false
    f.ladder = -1
    f.pos.copy(l.top)
    f.floor = l.top.y
    f.vel.set(0, 0, 0)
  }
}

/** Bats circle overhead, then swoop. */
function flyFoe(b: Battle, f: Fighter, dt: number) {
  const foe = f.foe!,
    t = b.time,
    o = f.target,
    stunned = b.on(f, 'stun') || b.on(f, 'floor') || b.on(f, 'hold'),
    d = f.deed
  const floor = Math.max(b.sim.terrain.heightAt(f.pos.x, f.pos.z), b.nav?.at(f.pos.x, f.pos.z) ?? -9)
  let to = _at.set(Math.sin(t * 0.5 + f.id) * 12, floor + foe.fly!, Math.cos(t * 0.5 + f.id) * 12),
    pace = foe.speed
  if (o) {
    if (d) {
      d.t += dt
      const down = d.t >= foe.wind
      to = _at.set(o.pos.x, o.pos.y + (down ? 0.7 : foe.fly!), o.pos.z)
      pace = down ? 15 : 2
      if (down && !d.struck && f.pos.distanceTo(o.pos) < foe.reach) {
        d.struck = true
        b.news.push({ type: 'swing', who: f })
        hurt(b, o, f, foe.damage * HARD[LEVELS.indexOf(b.level)], { shove: foe.shove })
      }
      if (d.struck || d.t > d.end) {
        f.deed = null
        f.since = -Math.random() * 1.5
      }
    } else {
      const a = t * 0.8 * f.turn + f.id
      to = _at.set(
        o.pos.x + Math.sin(a) * 6.5,
        Math.max(floor, o.pos.y) + foe.fly! + Math.sin(t * 2 + f.id) * 0.6,
        o.pos.z + Math.cos(a) * 6.5,
      )
      if (f.since > foe.rest && flat(f.pos, o.pos) < 9) f.deed = { do: 'swing', t: 0, end: foe.wind + 1 }
    }
  }
  if (stunned) {
    f.deed = null
    f.vel.x *= 1 - dt * 3
    f.vel.z *= 1 - dt * 3
    f.vel.y -= FALL * 0.5 * dt
  } else {
    const x = to.x - f.pos.x,
      y = to.y - f.pos.y,
      z = to.z - f.pos.z,
      l = Math.hypot(x, y, z) || 1,
      v = Math.min(pace, l * 3),
      k = 1 - Math.exp(-4.5 * dt)
    f.vel.x += ((x / l) * v - f.vel.x) * k
    f.vel.y += ((y / l) * v - f.vel.y) * k
    f.vel.z += ((z / l) * v - f.vel.z) * k
  }
  f.pos.addScaledVector(f.vel, dt)
  if (f.pos.y < floor + 0.15) {
    f.pos.y = floor + 0.15
    f.vel.y = 0
  }
  const look = o && d ? facing(f.pos, o.pos) : Math.atan2(-f.vel.x, -f.vel.z)
  f.yaw += near(look - f.yaw) * (1 - Math.exp(-6 * dt))
}

/** Foes show a blow coming, then land it on whoever is still there. */
function strikeBlow(b: Battle, f: Fighter, d: Deed, dt: number) {
  const foe = f.foe!,
    o = f.target,
    hard = HARD[LEVELS.indexOf(b.level)]
  d.t += dt
  if (o && d.t < foe.wind * 0.75) f.yaw += near(facing(f.pos, nearestSpot(o, f.pos)) - f.yaw) * (1 - Math.exp(-5 * dt))
  if (!d.struck && d.t >= foe.wind) {
    d.struck = true
    if (foe.bomb) {
      f.health = 0
      const n = b.foes.indexOf(f)
      if (n >= 0) b.foes.splice(n, 1)
      b.news.push({ type: 'fall', who: f })
      explode(b, f, f)
      return
    }
    b.news.push({ type: d.do === 'draw' ? 'shoot' : 'swing', who: f })
    if (d.do === 'draw') {
      if (o) {
        const from = new Vector3(f.pos.x - Math.sin(f.yaw) * 0.5, f.pos.y + 1, f.pos.z - Math.cos(f.yaw) * 0.5),
          far = flat(o.pos, f.pos),
          lead = (far / 21) * 0.7,
          miss = far * 0.035
        shoot(
          b,
          f,
          foe.ward ? 'hex' : 'dart',
          from,
          new Vector3(
            o.pos.x + o.vel.x * lead + (Math.random() - 0.5) * miss,
            o.pos.y + 0.9,
            o.pos.z + o.vel.z * lead + (Math.random() - 0.5) * miss,
          ),
          foe.ward ? 14 : 21,
          foe.damage * hard,
          foe.ward ? 0 : 9,
        )
      }
    } else {
      const big = !!foe.big
      for (const e of sweep(b, f, foe.reach, foe.arc))
        hurt(b, e, f, foe.damage * hard, { shove: foe.shove, heavy: big, up: big ? 5 : 0 })
      if (big) {
        const at = new Vector3(
            f.pos.x - Math.sin(f.yaw) * foe.reach * 0.6,
            f.pos.y,
            f.pos.z - Math.cos(f.yaw) * foe.reach * 0.6,
          ),
          r = foe.reach * 0.65
        addZone(b, 'slam', f, at, r, 0.7)
        b.news.push({ type: 'boom', at, r })
      }
    }
  }
  if (d.t >= d.end) {
    f.deed = null
    f.since = -Math.random() * foe.rest
    f.near = false
  }
}
