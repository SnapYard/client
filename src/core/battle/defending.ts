import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { DEFENSES, costOf } from '../defenses.ts'
import { hurt, addZone, shoot } from './blows.ts'
import type { Fighter, Site } from './fighter.ts'
import { facing, flat, sees } from './space.ts'

// What the heroes can put up between waves: what it costs, buying it, and what it does.

const _at = new Vector3()

/** Coins it takes to put up, better or mend what is here, or null when there is nothing to do. */
export function priceOf(b: Battle, s: Site) {
  if (s.kind === 'gate' || s.kind === 'beacon') {
    const t = s.kind === 'gate' ? b.gate : b.beacon
    return !t || t.health >= t.max * 0.995
      ? null
      : Math.max(5, Math.ceil(((1 - t.health / t.max) * DEFENSES[s.kind].cost) / 5) * 5)
  }
  return s.level >= DEFENSES[s.kind].levels ? null : costOf(s.kind, s.level)
}

/** The nearest place for a defense, if one is in reach. The cauldron is worked from under it. */
export function siteNear(b: Battle, f: Fighter) {
  let best: Site | null = null,
    least = 2.8
  for (const s of b.sites) {
    const d = flat(s.pos, f.pos) - (s.kind === 'cauldron' ? 2.5 : 0)
    if (d < least && (s.kind === 'cauldron' || Math.abs(s.pos.y - f.pos.y) < 2)) {
      least = d
      best = s
    }
  }
  return best
}

/** Spends a hero's own coins, from wherever they are. Says why not, or null. */
export function buy(b: Battle, f: Fighter, s: Site): string | null {
  if (b.phase !== 'rest') return 'Defenses go up between waves'
  if (f.down) return 'You’re down'
  const cost = priceOf(b, s)
  if (cost === null) return s.level ? 'This is as good as it gets' : 'Nothing to mend'
  if (f.coins < cost) return `That takes ${cost} coins`
  f.coins -= cost
  const t = s.kind === 'gate' ? b.gate : s.kind === 'beacon' ? b.beacon : null
  if (t) {
    b.heal(t)
    b.shut()
  } else s.level++
  s.used = b.time
  b.news.push({ type: 'built', who: f, site: s })
  return null
}

/** What the machines that have been bought do. */
export function workSite(b: Battle, s: Site, dt: number) {
  const d = DEFENSES[s.kind],
    more = 1 + (s.level - 1) * 0.6
  s.wait -= dt
  if (!s.level || b.phase !== 'wave') return
  if (s.kind === 'font') {
    for (const h of b.heroes)
      if (b.alive(h) && flat(h.pos, s.pos) < d.reach && Math.abs(h.pos.y - s.pos.y) < 2) {
        h.health = Math.min(h.max, h.health + d.power * more * dt)
        s.used = b.time
      }
    return
  }
  if (s.kind === 'ballista') {
    let best: Fighter | null = null,
      most = -1e9
    if ((b.sim.steps + Math.round(s.pos.x)) % 24 === 0) {
      const me = b.maker
      me.pos.copy(s.pos)
      for (const o of b.foes) {
        const far = flat(o.pos, s.pos),
          v = Math.min(300, o.health) * 0.16 - far
        if (far < d.reach && far > 4 && !o.foe!.fly && v > most && sees(b, me, o)) {
          most = v
          best = o
        }
      }
      if (best) s.yaw = facing(s.pos, best.pos)
      if (best && s.wait <= 0) {
        s.wait = d.every / (1 + (s.level - 1) * 0.35)
        s.used = b.time
        const lead = flat(best.pos, s.pos) / 60
        shoot(
          b,
          me,
          'lance',
          new Vector3(s.pos.x - Math.sin(s.yaw) * 1.2, s.pos.y + 1.35, s.pos.z - Math.cos(s.yaw) * 1.2),
          new Vector3(best.pos.x + best.vel.x * lead, best.pos.y + best.tall * 0.5, best.pos.z + best.vel.z * lead),
          60,
          d.power * more,
          4,
          true,
        )
        b.news.push({ type: 'shoot', who: me })
      }
    }
    return
  }
  if (s.wait > 0) return
  const floor = _at.set(s.pos.x, s.kind === 'cauldron' ? b.gate!.pos.y : s.pos.y, s.pos.z).clone(),
    got = b.foes.filter(
      o => !o.foe!.fly && flat(o.pos, floor) < d.reach + o.radius && Math.abs(o.pos.y - floor.y) < 2.5,
    )
  if (s.kind === 'stakes') {
    s.wait = d.every
    for (const o of got) {
      hurt(b, o, b.maker, d.power * more, { far: true })
      s.used = b.time
    }
    return
  }
  if (got.length > 3 || got.some(o => o.foe!.big)) {
    s.wait = d.every / (1 + (s.level - 1) * 0.3)
    s.used = b.time
    addZone(b, 'fire', b.maker, floor, d.reach, 4.5)
    for (const o of got) hurt(b, o, b.maker, d.power * more, { far: true, from: floor })
    b.news.push({ type: 'boom', at: floor, r: d.reach })
  }
}
