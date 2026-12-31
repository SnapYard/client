import { Vector3 } from 'three'
import type { HeroId } from './heroes.ts'
import { DEFENSES } from './defenses.ts'
import type { Battle, Fighter, Site } from './battle.ts'
import { facing } from './battle/space.ts'

const flat = (a: Fighter, b: Fighter) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
/** How far out of its way, in meters, a hero goes for a foe that is theirs to deal with. */
function suits(id: HeroId, o: Fighter, b: Battle) {
  const e = o.foe
  if (!e) return 0
  if (o.ward && id !== 'rogue') return -7
  if (id === 'rogue') return e.ward ? 26 : e.range ? 6 : e.stone || e.shield ? -4 : 0
  if (id === 'berserker') return e.stone ? 12 : e.shield && !b.on(o, 'bare') ? 9 : e.big ? 6 : e.id === 'runt' ? -2 : 0
  if (id === 'ranger') return e.fly ? 16 : e.range ? 9 : e.stone && !b.on(o, 'crack') ? -12 : 0
  return e.stone ? 7 : e.id === 'runt' ? 5 : e.fly ? -6 : 0
}
/** Where each stands when nobody is near: meters along x, z and up from the foot of the gate. */
export const POSTS: Record<HeroId, [number, number, number]> = {
  rogue: [-3, 6, 0],
  berserker: [2, 5, 0],
  ranger: [-11, 0.2, 6.72],
  wizard: [11, 0.2, 6.72],
}
const moving = new WeakMap<Fighter, { x: number; z: number; t: number; aside: number; until: number }>()
/** The way to a fallen friend, for the bot that is going to help them: nothing else it wants may turn it aside. */
const rescues = new WeakMap<Fighter, [number, number]>()
const _to = new Vector3(),
  _post = new Vector3(),
  wishes = new WeakMap<Fighter, { site: Site; round: number } | { site: null; round: number }>()
/** A new battle begins, so what a bot wanted in the last one no longer counts. */
export const forget = (f: Fighter) => wishes.delete(f)
/** Between waves a bot spends its own coins: on what is broken first, and then on whatever it fancies and can afford. */
function shop(b: Battle, f: Fighter, walk: (to: Vector3) => void): boolean {
  let w = wishes.get(f)
  if (!w || w.round !== b.round || (w.site && (b.price(w.site) ?? 1e9) > f.coins)) {
    const can = b.sites.filter(
        s =>
          (b.price(s) ?? 1e9) <= f.coins &&
          !b.heroes.some(h => h !== f && wishes.get(h)?.site === s && wishes.get(h)!.round === b.round),
      ),
      broken = can.find(s => !DEFENSES[s.kind].levels && b.price(s)! > DEFENSES[s.kind].cost * 0.25),
      plain = can.filter(s => DEFENSES[s.kind].levels && (s.kind !== 'stakes' || Math.random() < 0.5))
    wishes.set(f, (w = { site: broken ?? plain[Math.floor(Math.random() * plain.length)] ?? null, round: b.round }))
  }
  const s = w.site
  if (!s) return false
  if (b.siteBy(f) === s) {
    if (Math.random() < 0.06) {
      b.buy(f, s)
      wishes.delete(f)
    }
  } else walk(s.kind === 'cauldron' ? _post.set(s.pos.x, b.gate!.pos.y, s.pos.z) : s.pos)
  return true
}
/** What a bot does with its hero: the same wishes a player's keys make, so it can do nothing that a player could not. */
export function think(b: Battle, f: Fighter, dt: number) {
  if ((f.mind -= dt) > 0) return
  rescues.delete(f)
  decide(b, f)
  // Fighting on the way is welcome, but its feet go to the friend: not back to a post, and not away from a foe.
  const to = rescues.get(f)
  if (to && !f.intent.dodge) {
    f.intent.x = to[0]
    f.intent.z = to[1]
  }
  // Caught on a corner, wherever it was going: a step aside, one way and then the other.
  const i = f.intent,
    m = moving.get(f) ?? { x: f.pos.x, z: f.pos.z, t: b.time, aside: 0, until: 0 }
  moving.set(f, m)
  if (Math.hypot(i.x, i.z) < 0.4 || i.attack || i.dodge || Math.hypot(m.x - f.pos.x, m.z - f.pos.z) > 0.5) {
    m.x = f.pos.x
    m.z = f.pos.z
    m.t = b.time
  } else if (b.time - m.t > 0.9) {
    m.aside = m.aside === 1 ? -1 : 1
    m.until = b.time + 0.7
    m.t = b.time
  }
  if (b.time < m.until) {
    const { x, z } = i
    i.x = -z * m.aside - x * 0.4
    i.z = x * m.aside - z * 0.4
  }
}
/** Adds a direction to where its feet want to go, and finds the way to a place. */
type Go = (x: number, z: number, k?: number) => void
type Walk = (to: { x: number; y: number; z: number }) => void
/** Goes to a fallen friend and helps them up. Says whether that is all there is to do now. */
function tend(b: Battle, f: Fighter, hurt: Fighter, foes: Fighter[]): boolean {
  const helper =
      b.heroes.filter(h => !h.down && h.player === null).sort((p, q) => flat(p, hurt) - flat(q, hurt))[0] === f,
    round = foes.filter(o => flat(o, hurt) < 4)
  // Standing over a friend takes a while, and a crowd or anything big would only put this one down beside them.
  if (helper && round.length < 5 && !round.some(o => o.foe?.big)) {
    if (flat(hurt, f) > 1.7 || Math.abs(hurt.pos.y - f.pos.y) > 1.5) {
      const w = b.toward(f, _to.copy(hurt.pos))
      if (w) rescues.set(f, w)
      if (flat(hurt, f) > 5) return true
    } else {
      f.intent.help = true
      return true
    }
  }
  return false
}
/** With a blade: gets within reach, the rogue behind the back of a foe that is busy with somebody else, and strikes. */
function strike(b: Battle, f: Fighter, o: Fighter, d: number, dx: number, dz: number, go: Go, walk: Walk) {
  const i = f.intent,
    id = f.hero!.id
  const reach = f.hero!.blows[0].reach + o.radius - 0.4
  let tx = dx,
    tz = dz
  if (id === 'rogue' && d < 5 && !o.foe?.range) {
    const bx = o.pos.x + Math.sin(o.yaw) * 1.5 - f.pos.x,
      bz = o.pos.z + Math.cos(o.yaw) * 1.5 - f.pos.z,
      l = Math.hypot(bx, bz) || 1
    if (o.target !== f) {
      tx = bx / l
      tz = bz / l
    }
  }
  if (d > reach || (id === 'rogue' && o.target !== f && Math.abs(Math.sin((facing(f.pos, o.pos) - o.yaw) / 2)) > 0.5)) {
    if (b.nav && (d > 4 || Math.abs(o.pos.y - f.pos.y) > 1)) walk(o.pos)
    else go(tx, tz)
  }
  i.attack = d < reach + 0.7
}
/** Out of the way of what is coming, most of the time. `dx` and `dz` are the way to the foe it fights. */
function avoid(b: Battle, f: Fighter, close: Fighter[], dx: number, dz: number) {
  const i = f.intent,
    id = f.hero!.id
  const threat = close.find(
    e =>
      e.deed?.do === 'swing' &&
      !e.deed.struck &&
      e.target === f &&
      e.deed.t > e.foe!.wind * 0.55 &&
      flat(e, f) < e.foe!.reach + 1,
  )
  if (id === 'wizard' && f.recharge <= 0 && (threat || b.on(f, 'hurt'))) i.shield = true
  else if (threat && Math.random() < 0.28) {
    if (id === 'berserker' && !threat.foe!.big && f.guard > 30) {
      i.alt = true
      i.attack = false
      i.aim.copy(threat.pos).y += 1
    } else if (f.dodge <= 0) {
      const s = f.turn
      f.turn = -s
      i.x = -dz * s - dx * 0.6
      i.z = dx * s - dz * 0.6
      i.dodge = true
    }
  }
}
function decide(b: Battle, f: Fighter) {
  const i = f.intent,
    id = f.hero!.id as HeroId
  f.mind = 0.09 + Math.random() * 0.05
  i.x = i.z = 0
  i.attack = i.alt = i.help = false
  const leader = b.heroes.find(h => h.player !== null && !h.down) ?? null,
    go = (x: number, z: number, k = 1) => {
      const l = Math.hypot(x, z)
      if (l > 0.01) {
        i.x += (x / l) * k
        i.z += (z / l) * k
      }
    }
  const walk = (to: { x: number; y: number; z: number }) => {
    const w = b.toward(f, _to.set(to.x, to.y, to.z))
    if (w) go(w[0], w[1])
  }
  if (b.phase === 'rest' && b.sites.length && shop(b, f, walk)) return
  // Friends first, unless it is hopeless there.
  const hurt = b.heroes.filter(h => h.down).sort((p, q) => flat(p, f) - flat(q, f))[0],
    foes = [...b.against(f)]
  if (hurt && tend(b, f, hurt, foes)) return
  const ranged = id === 'ranger' || id === 'wizard',
    { gate, beacon } = b
  // With a castle to hold, everybody has a post, and nobody runs off down the valley.
  const post = beacon && gate ? POSTS[id] : null,
    in_ = (o: Fighter) => !gate || o.pos.z > gate.pos.z - 1.5
  // The last few are hunted down, wherever they are.
  const few = b.enemies < 7,
    by = (o: Fighter) => !!hurt && flat(o, hurt) < 6,
    mine = post
      ? foes.filter(o => by(o) || (ranged ? flat(o, f) < 46 || few : in_(o) || o.pos.z > gate!.pos.z - 13 || few))
      : foes
  const idle = () => {
    if (post) {
      _post.set(gate!.pos.x + post[0], gate!.pos.y + post[2], gate!.pos.z + post[1])
      if (Math.hypot(_post.x - f.pos.x, _post.z - f.pos.z) > 1.6) walk(_post)
      else if (gate) i.aim.set(gate.pos.x, gate.pos.y + 1, gate.pos.z - 40)
    } else if (!hurt && leader) {
      const d = flat(leader, f),
        n = b.heroes.indexOf(f)
      if (d > 4 + n) go(...b.after(f, leader), Math.min(1, (d - 3) / 4))
    }
  }
  if (!mine.length) {
    f.target = null
    idle()
    return
  }
  if (!f.target || !b.alive(f.target) || !mine.includes(f.target) || Math.random() < 0.12) {
    // Whoever is nearest the beacon matters most.
    const list = mine
      .map(o => ({
        o,
        d:
          flat(o, f) * (o === f.target ? 0.7 : 1) -
          suits(id, o, b) -
          // Whoever stands over a fallen friend goes first, so that somebody can get to them.
          (by(o) ? 18 : 0) -
          (beacon && in_(o) ? 14 + Math.max(0, 24 - flat(o, beacon)) : 0),
      }))
      .filter(p => ranged || !p.o.foe?.fly || p.o.pos.y - f.pos.y < 2 || foes.length < 3)
      .sort((p, q) => p.d - q.d)
    f.target =
      (ranged && b.nav
        ? (list.slice(0, 6).find(p => b.sees(f, p.o)) ?? (list[0] && (few || in_(list[0].o)) ? list[0] : null))
        : list[0]
      )?.o ?? (post ? null : foes[0])
  }
  if (!f.target) {
    idle()
    return
  }
  const o = f.target,
    d = flat(o, f),
    close = foes.filter(e => flat(e, f) < 5),
    dx = (o.pos.x - f.pos.x) / (d || 1),
    dz = (o.pos.z - f.pos.z) / (d || 1),
    lead = d / (id === 'ranger' ? 46 : 30)
  i.aim.set(o.pos.x + o.vel.x * lead, o.pos.y + o.tall * 0.6, o.pos.z + o.vel.z * lead)
  if (ranged) {
    // Back away from whoever is nearest, but not from the others.
    const n = foes.reduce((p, q) => (flat(q, f) < flat(p, f) ? q : p)),
      nd = flat(n, f)
    if (nd < 7) go(f.pos.x - n.pos.x, f.pos.z - n.pos.z, 1)
    else if (b.nav && (!b.sees(f, o) || (in_(o) && d > 17) || (few && d > 24))) walk(o.pos)
    else if (post && !in_(o) && !few) idle()
    else if (d > 19 && !post) go(dx, dz)
    if (!post && leader && flat(leader, f) > 15) go(...b.after(f, leader), 1.2)
    i.attack = id === 'wizard' ? d < 26 : !(f.deed?.do === 'draw' && f.deed.t > 0.7 + Math.random() * 0.2) && d < 34
    if (id === 'ranger' && nd < 2.3) {
      i.attack = false
      i.alt = true
      i.aim.copy(n.pos).y += 1
    }
  } else strike(b, f, o, d, dx, dz, go, walk)
  avoid(b, f, close, dx, dz)
  const l = Math.hypot(i.x, i.z)
  if (l > 1) {
    i.x /= l
    i.z /= l
  }
  skills(b, f, o, foes, close, d)
}
/** Skills, when they are worth it. */
function skills(b: Battle, f: Fighter, o: Fighter, foes: Fighter[], close: Fighter[], d: number) {
  const i = f.intent,
    id = f.hero!.id as HeroId
  const herd = foes.filter(e => flat(e, o) < 5).length,
    big = !!o.foe?.big,
    ready = (n: 0 | 1) => f.wait[n] <= 0,
    full = f.charge >= 1
  if (id === 'berserker') {
    i.skill[0] = ready(0) && close.length >= 3
    i.skill[1] = ready(1) && d > 4 && d < 11 && (herd >= 2 || big)
    i.skill[2] = full && (close.length >= 3 || (big && d < 6))
  }
  if (id === 'rogue') {
    i.skill[0] = ready(0) && (f.health < f.max * 0.45 || (big && d < 5) || (!!o.foe?.ward && d < 14))
    i.skill[1] = ready(1) && d > 11 && d < 26 && !!o.foe?.range
    i.skill[2] = full && d < 13 && (herd >= 4 || big)
  }
  if (id === 'ranger') {
    i.skill[0] = ready(0) && d < 32 && (herd >= 3 || big)
    i.skill[1] = ready(1) && d < 11 && (close.length >= 2 || big)
    i.skill[2] = full && (foes.length >= 6 || big)
  }
  if (id === 'wizard') {
    i.skill[0] = ready(0) && (close.length >= 3 || close.some(e => flat(e, f) < 2.5))
    i.skill[1] = ready(1) && b.heroes.some(h => !h.down && flat(h, f) < 5 && h.health < h.max * 0.6)
    i.skill[2] = full && d < 34 && (herd >= 4 || big)
  }
  if (i.skill[2] || (i.skill[0] && id === 'ranger')) {
    i.aim.copy(o.pos)
  }
}
