import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { BOLT, RAGE } from '../heroes.ts'
import { LEVELS } from '../levels.ts'
import type { Fighter, How, Shot, Zone } from './fighter.ts'
import { near, facing, flat, nearestSpot } from './space.ts'

// How much harm a blow does, and to whom.

/** The share of a hero's damage that a bot does, so that players decide battles. */
const BOTS = 0.6
/** What a foe's blow is worth at each level. */
export const HARD = [1, 1.35, 1.55]

/** What comes with a blow besides the harm: a knock, from where, and whether from afar. */
export interface Force {
  shove?: number
  heavy?: boolean
  from?: Vector3
  far?: boolean
  up?: number
}

/** One hit. Everything that does damage comes through here, whoever does it to whomever. */
export function hurt(b: Battle, o: Fighter, by: Fighter | null, amount: number, how: Force = {}) {
  if (!b.alive(o) || b.on(o, 'safe')) return 0
  if (b.copied) return amount // felt at once, but only the owner's computer decides what it did
  if (by?.hero && by.player === null && !b.contest) amount *= BOTS // between players everybody is equal
  const from = how.from ?? by?.pos ?? o.pos,
    at = new Vector3(o.pos.x, o.pos.y + o.tall * 0.6, o.pos.z),
    front = Math.abs(near(facing(o.pos, from) - o.yaw)) < 1.25
  let kind: How = 'hit',
    shove = how.shove ?? 0,
    hidden = false
  if (by?.hero?.id === 'rogue' && !how.far) {
    const behind = Math.abs(near(facing(by.pos, o.pos) - o.yaw)) < 1.05
    if (b.on(by, 'unseen')) {
      hidden = true
      amount *= 3
      kind = 'critical'
      by.until.unseen = 0
    } else if (behind) {
      amount *= 2
      kind = 'critical'
    }
  }
  if (b.on(o, 'weak')) amount *= 2
  // What each class is for: see horde.ts.
  if (o.ward && by?.hero?.id !== 'rogue') {
    amount *= 0.2
    kind = 'warded'
    shove *= 0.3
  }
  if (o.foe?.stone && !b.on(o, 'crack')) {
    if (how.heavy && by?.hero?.id === 'berserker' && ++o.chips >= (o.foe.id === 'giant' ? 4 : 2)) {
      o.chips = 0
      o.until.crack = b.time + 7
      o.until.stun = b.time + (o.foe.id === 'giant' ? 1.6 : 2.4)
      o.deed = null
      b.news.push({ type: 'crack', who: o })
    } else if (by?.hero?.id !== 'wizard') {
      amount *= o.foe.stone
      if (kind === 'hit') kind = 'stone'
    }
  }
  if (o.foe?.fly && how.far) amount *= by?.hero?.id === 'ranger' ? 1.7 : 0.5
  if (how.far && b.inside(o.pos, 'dome', o.side)) amount *= 0.3
  if (b.on(o, 'shield')) {
    // All round, and it never breaks; raised at the last moment it also throws a small foe off.
    if (b.time - o.raised < 0.2 && by && !how.far) {
      kind = 'parried'
      amount = 0
      if (!by.foe?.big) by.until.stun = b.time + 1.4
      by.deed = null
    } else {
      kind = 'blocked'
      amount *= 0.12
    }
    shove = 0
  } else if (o.blocking && front) {
    if (b.time - o.raised < 0.2 && by && !how.far) {
      kind = 'parried'
      amount = 0
      shove = 0
      if (!by.foe?.big) by.until.stun = b.time + 1.4
      by.deed = null
    } else {
      o.guard -= amount * (how.heavy ? 1.6 : 1)
      kind = 'blocked'
      amount *= 0.12
      shove *= 0.4
      if (o.guard <= 0) {
        kind = 'broke'
        o.guard = 0
        o.blocking = false
        o.until.stun = b.time + 1.1
      }
    }
  } else if (
    o.foe?.shield &&
    front &&
    !hidden &&
    !how.heavy &&
    !b.on(o, 'bare') &&
    !b.on(o, 'floor') &&
    !b.on(o, 'hold')
  ) {
    amount *= o.foe.shield
    kind = 'blocked'
    shove = 0
  }
  if (o.hero) amount *= o.hero.skin * (b.on(o, 'cry') ? 0.5 : 1)
  if (how.heavy && o.foe?.shield && !b.on(o, 'bare')) {
    o.until.bare = 1e9
    o.until.stun = b.time + 1.1
    b.news.push({ type: 'crack', who: o })
  } // the shield is gone for good
  if (by && by.side !== o.side && amount > 0.5 && (o.foe || b.foes.some(e => e.foe!.big))) b.struck = b.time
  o.health -= amount
  o.until.hurt = b.time + 0.18
  // Only a hit that stops a foe puts it off its next blow, or a big one under fire would never strike.
  if (!o.foe || amount >= o.foe.poise) o.since = Math.min(o.since, 0)
  if (by?.hero && by !== o) {
    by.charge = Math.min(1, by.charge + amount / 420)
    if (b.on(by, 'rage')) {
      by.fed = Math.max(by.fed, b.time - 1)
      const heal = Math.min(amount * RAGE.share, (b.time - by.fed) * RAGE.most)
      by.fed += heal / RAGE.most
      by.health = Math.min(by.max, by.health + heal)
    }
  }
  if (o.hero) o.charge = Math.min(1, o.charge + amount / 260)
  if (shove && !o.thing && !b.on(o, 'rage')) pushAway(o, from, shove, how.up ?? 0)
  if (o.foe && amount >= o.foe.poise && o.foe.poise < 1e6) {
    o.deed = null
    o.until.stun = Math.max(o.until.stun, b.time + (amount >= o.foe.poise * 3 ? 0.6 : 0.32))
  }
  if (o.foe && how.heavy && o.foe.poise < 100) o.until.floor = b.time + 1.3
  b.news.push({ type: 'hit', who: o, by, at, amount, how: kind })
  if (o.health <= 0) fallTo(b, o, by)
  return amount
}

/** Somebody has no health left: a hero is down, what is defended is lost, and a foe is gone. */
function fallTo(b: Battle, o: Fighter, by: Fighter | null) {
  o.health = 0
  if (by) by.beaten++
  b.news.push({ type: 'fall', who: o })
  if (o.hero) {
    o.down = true
    o.help = 0
    o.deed = null
    o.blocking = false
    o.until.unseen = 0
    b.contest?.fell(o)
  } else if (o.thing) {
    o.down = true
    if (o === b.gate) b.shut()
    else b.go('lost')
  } else {
    const n = b.foes.indexOf(o)
    if (n >= 0) b.foes.splice(n, 1)
    for (const h of b.heroes) h.coins += o.foe!.coins
    if (o.foe!.bomb && by?.side === 0) explode(b, o, by)
  }
}

/** A bomb goes off, and hurts the other side of whoever set it off. */
export function explode(b: Battle, f: Fighter, by: Fighter) {
  const at = f.pos.clone()
  addZone(b, 'slam', f, at, 3.8, 0.7)
  b.news.push({ type: 'boom', at, r: 5.2 })
  if (by.side === 0) {
    blast(b, by, at, 3.8, 85, 11, 7)
    return
  }
  const hard = HARD[LEVELS.indexOf(b.level)]
  blast(b, f, at, 3.8, f.foe!.damage * hard, 12, 6)
  for (const t of b.things)
    if (b.alive(t) && flat(nearestSpot(t, at), at) - t.radius < 3.6) hurt(b, t, f, f.foe!.bomb! * hard)
}

function pushAway(o: Fighter, from: Vector3, v: number, up: number) {
  const d = Math.max(0.01, flat(o.pos, from)),
    x = ((o.pos.x - from.x) / d) * v,
    z = ((o.pos.z - from.z) / d) * v
  if (o.body) {
    if (v > 5 || up) o.body.shove(x, up || 3, z, 0.25)
    return
  }
  const k = o.foe!.big ? 0.06 : o.foe!.id === 'brute' ? 0.6 : 1
  o.vel.x += x * k
  o.vel.z += z * k
  if (up * k > 1) {
    o.vel.y = up * k
    o.air = true
  }
}

/** Everybody against `by` within a slice of a circle. */
export function sweep(b: Battle, by: Fighter, reach: number, arc: number, yaw = by.yaw) {
  return [...b.against(by)].filter(o => {
    const s = nearestSpot(o, by.pos),
      d = flat(s, by.pos)
    return (
      d - o.radius < reach &&
      o.pos.y - by.pos.y < Math.max(2.2, by.tall * 0.7) &&
      by.pos.y - o.pos.y < Math.max(2.2, o.tall * 0.7) &&
      (d < o.radius + 0.5 || Math.abs(near(facing(by.pos, s) - yaw)) < arc + Math.asin(Math.min(1, o.radius / d)))
    )
  })
}

export function blast(
  b: Battle,
  by: Fighter,
  at: Vector3,
  r: number,
  damage: number,
  shove: number,
  up: number,
  heavy = true,
) {
  for (const o of [...b.against(by)]) {
    const d = Math.max(0, flat(nearestSpot(o, at), at) - o.radius)
    if (!(o.thing && by.foe?.bomb) && d < r && Math.abs(o.pos.y - at.y) < r * 0.8)
      hurt(b, o, by, damage * (1 - (d / r) * 0.45), { shove, heavy, from: at, up })
  }
}

export function splash(b: Battle, s: Shot, at: Vector3) {
  for (const o of [...b.against(s.by)])
    if (
      !s.hit.has(o) &&
      flat(o.pos, at) - o.radius < BOLT.splash * (o.foe?.id === 'runt' ? 1.5 : 1) &&
      Math.abs(o.pos.y + 0.8 - at.y) < 2
    )
      hurt(b, o, s.by, BOLT.damage * 0.5, { shove: 2, far: true, from: at })
}

export function addZone(b: Battle, kind: Zone['kind'], by: Fighter, at: Vector3, r: number, lasts: number) {
  const z: Zone = {
    id: b.ids++,
    by,
    kind,
    at: at.clone(),
    r,
    born: b.time,
    until: b.time + lasts,
    next: b.time,
    used: false,
  }
  if (!b.copied) b.zones.push(z)
  return z
}

/** Whom a player means who aims at this place, and nobody if it is empty ground. */
function meant(b: Battle, by: Fighter, to: Vector3) {
  let best: Fighter | null = null,
    least = Infinity
  for (const o of b.against(by)) {
    const d = flat(o.pos, to) - o.radius,
      y = to.y - o.pos.y
    if (o.thing || d > 0.45 || d > least || y < -0.4 || y > o.tall + 0.4) continue
    best = o
    least = d
  }
  return best
}

export function shoot(
  b: Battle,
  by: Fighter,
  kind: Shot['kind'],
  from: Vector3,
  to: Vector3,
  speed: number,
  damage: number,
  fall: number,
  through = false,
) {
  const who = by.hero && by.player !== null ? meant(b, by, to) : null,
    mark = who && { who, x: to.x - who.pos.x, y: to.y - who.pos.y, z: to.z - who.pos.z }
  // Ahead of somebody who is walking, so that it meets them.
  if (who) to = to.clone().addScaledVector(who.vel, Math.min(1.2, from.distanceTo(to) / speed))
  const vel = new Vector3().subVectors(to, from),
    d = vel.length() || 1
  vel.multiplyScalar(speed / d)
  vel.y += (fall * d) / speed / 2 // raised so that it comes down on the mark
  b.shots.push({
    id: b.copied ? -b.ids++ : b.ids++, // the owner's computer gives out the real numbers
    by,
    kind,
    pos: from.clone(),
    prev: from.clone(),
    vel,
    damage,
    fall,
    through,
    hit: new Set(),
    left: 2.6,
    mark,
  })
}
