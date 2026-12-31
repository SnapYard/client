import { Vector3 } from 'three'
import { TAP, type Battle, type Fighter } from '../core/battle.ts'
import { moveHero } from '../core/battle/hero-moves.ts'
import { flyShot } from '../core/battle/in-flight.ts'
import type { Sim } from '../core/sim.ts'
import {
  foesOf,
  hearFight,
  hearShot,
  hearTale,
  isFight,
  PRESSES,
  sayHands,
  type Fight,
  type Hands,
  type Tale,
} from './battle.ts'

/** Seconds after we begin something before we take the owner's word for how it stands. */
const TRUST = 0.6
/** News that waits for its time before the first of it is told early. */
const WAITING = 2000

/** Follows a battle on another computer, and plays our own hero in it. */
export class BattleGuest {
  private readonly battle: Battle
  private readonly sim: Sim
  /** The last we have reached, and what is still to come. */
  private now: Fight | null = null
  private queue: Fight[] = []
  private tales: { t: number; list: Tale[] }[] = []
  /** Foes that have gone, for news of them that comes after. */
  private readonly gone = new Map<number, Fighter>()
  private moves = 0
  private readonly presses = Array.from({ length: PRESSES }, () => 0)
  private down: boolean[] = []
  private began = -9
  constructor(sim: Sim, id: number) {
    this.sim = sim
    const b = (this.battle = sim.battle!),
      mine = b.of(b.me)!
    b.copied = true
    b.me = id
    mine.player = id
  }
  private readonly find = (id: number): Fighter | undefined => {
    const b = this.battle
    return (
      b.heroes.find(f => f.id === id) ??
      b.foes.find(f => f.id === id) ??
      [b.gate, b.beacon, b.maker].find(f => f?.id === id) ??
      this.gone.get(id)
    )
  }
  /** How it all stands, for somebody who has just come or missed something. */
  start(fight: unknown, place: unknown) {
    if (!isFight(fight)) return
    this.queue = []
    this.tales = []
    this.battle.shots.length = 0
    this.began = -9
    this.battle.time = fight.t
    this.reach(fight)
    if (place && typeof place === 'object') this.apply(place as Tale)
  }
  hear(fight: unknown) {
    if (isFight(fight) && this.now && fight.t > (this.queue.at(-1) ?? this.now).t && this.queue.length < 60)
      this.queue.push(fight)
  }
  told(t: number, list: unknown) {
    if (!Number.isFinite(t) || !Array.isArray(list)) return
    this.tales.push({ t, list: list.slice(0, 300) as Tale[] })
    // More than ever wait for their time: the first are told now, and none are kept without end.
    if (this.tales.length > WAITING) for (const n of this.tales.shift()!.list) this.apply(n)
  }
  private apply(n: Tale) {
    const b = this.battle,
      v = n?.v as number[]
    if (n?.type === 'shot') hearShot(b, n, this.find)
    else if (n?.type === 'shove' || n?.type === 'place') {
      if (
        n.player !== b.me ||
        !Array.isArray(v) ||
        v.length < 4 ||
        !v.every(x => typeof x === 'number' && Math.abs(x) <= 1e6)
      )
        return
      const c = this.sim.character
      if (n.type === 'shove') {
        c.launch(v[0] / 100, v[1] / 100, v[2] / 100, v[3] / 100)
        return
      }
      this.moves = v[0]
      c.teleport(new Vector3(v[1] / 100, v[2] / 100, v[3] / 100))
      c.yaw = (v[4] ?? 0) / 100
    } else {
      const e = hearTale(b, n, this.find)
      if (!e) return
      if (e.type === 'hit') e.who.until.hurt = b.time + 0.18
      b.news.push(e)
    }
  }
  private reach(s: Fight) {
    const b = this.battle
    for (const f of b.foes) this.gone.set(f.id, f)
    hearFight(b, s, b.time - this.began < TRUST, this.find)
    for (const f of b.foes) this.gone.delete(f.id)
    if (this.gone.size > 200) for (const id of [...this.gone.keys()].slice(0, 100)) this.gone.delete(id)
    this.now = s
  }
  /** Puts everybody but us where they are at this moment, between the last word and the next. */
  private walk(dt: number) {
    const { battle: b, now } = this,
      next = this.queue[0] ?? now!
    if (!now) return
    const k = next === now ? 1 : Math.max(0, Math.min(1, (b.time - now.t) / (next.t - now.t)))
    b.heroes.forEach((f, i) => {
      const p = now.h[i],
        q = next.h[i]
      if (f.player === b.me || !p || !q) return
      const c = f.body!
      this.between(f, p, q, 0, 6, k)
      c.prev.copy(f.prev)
      c.pos.copy(f.pos)
      c.vel.set(p[3], p[4], p[5]).multiplyScalar(0.01)
      f.vel.copy(c.vel)
      c.yaw = f.yaw
      c.grounded = !!(p[7] & 4)
      c.swimming = !!(p[7] & 8)
      c.place()
    })
    const from = this.rows(now),
      to = this.rows(next)
    for (const f of b.foes) {
      const p = from.get(f.id)
      if (!p) continue
      this.between(f, p, to.get(f.id) ?? p, 2, 5, k)
      f.vel.subVectors(f.pos, f.prev).divideScalar(dt)
    }
  }
  private between(f: Fighter, p: number[], q: number[], at: number, yaw: number, k: number) {
    f.prev.copy(f.pos)
    f.pos
      .set(p[at], p[at + 1], p[at + 2])
      .lerp(_p.set(q[at], q[at + 1], q[at + 2]), k)
      .multiplyScalar(0.01)
    if (f.pos.distanceToSquared(f.prev) > 9) f.prev.copy(f.pos)
    const a = p[yaw] / 100,
      by = q[yaw] / 100 - a
    f.yaw = a + Math.atan2(Math.sin(by), Math.cos(by)) * k
  }
  private readonly known = new WeakMap<Fight, Map<number, number[]>>()
  private rows(s: Fight) {
    let m = this.known.get(s)
    if (!m) this.known.set(s, (m = new Map(foesOf(s).map(row => [row[0], row]))))
    return m
  }

  /** One step of the copy. Our own hero does what we want of it at once, and whom it hurts we hear from the owner. */
  step(dt: number) {
    const b = this.battle
    // Only a frame that is drawn takes the news away, and a hidden tab draws none.
    if (b.news.length > 400) b.news.splice(0, 200)
    b.time = this.sim.time
    if (!this.now) return
    while (this.tales.length && this.tales[0].t <= b.time) {
      // Whoever it is about must have come by then.
      while (this.queue.length && this.queue[0].t <= this.tales[0].t) this.reach(this.queue.shift()!)
      for (const n of this.tales.shift()!.list) this.apply(n)
    }
    while (this.queue.length && this.queue[0].t <= b.time) this.reach(this.queue.shift()!)
    this.walk(dt)
    for (const f of [...b.heroes, ...b.foes]) if (f.deed && f.player !== b.me) f.deed.t += dt
    const me = b.of(b.me)
    if (me) {
      this.count(me)
      const was = me.deed
      moveHero(b, me, dt)
      if (me.deed && me.deed !== was && me.deed.do !== 'swing') this.began = b.time
      if (b.on(me, 'shield') && me.raised === b.time) this.began = b.time
      this.down = this.held(me)
    }
    for (let i = b.shots.length - 1; i >= 0; i--) if (!flyShot(b, b.shots[i], dt)) b.shots.splice(i, 1)
    if (b.phase === 'rest' || b.phase === 'play' || b.phase === 'lobby') b.left = Math.max(0, b.left - dt)
  }
  private held(f: Fighter) {
    const i = f.intent
    return [i.tap > 0, i.shield, i.dodge, ...i.skill]
  }
  /** Counts what has been pressed since the last step. */
  private count(f: Fighter) {
    this.held(f).forEach((on, n) => {
      if (on && (!this.down[n] || (n === 0 && f.intent.tap === TAP))) this.presses[n] = (this.presses[n] + 1) % 1000
    })
  }
  /** What to tell the owner, or null while we have no hero. */
  hands(t: number): Hands | null {
    const me = this.battle.of(this.battle.me)
    return me && this.now ? sayHands(this.battle, me, this.moves, this.presses, t) : null
  }
}
const _p = new Vector3()
