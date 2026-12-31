import type { Vector3 } from 'three'
import { TAP, type Battle, type BattleNews, type Fighter } from '../core/battle.ts'
import type { Character, Lead } from '../core/character.ts'
import { Clock, Track } from '../core/track.ts'
import { Bucket } from './budget.ts'
import { hearHands, sayFight, sayShot, sayTale, type Fight, type Tale } from './battle.ts'

/** Times a second that everybody is told how the battle stands. */
const RATE = 15
/** Meters a second that nobody goes faster than, but for a moment. */
const FASTEST = 34
/** Meters that somebody may be ahead of that: enough for what a stutter in the line brings all at once. */
const SPARE = 20
/** Seconds without a word until a hero stands still. */
const PATIENCE = 1.2

/** Plays a hero with the hands of somebody at another computer. */
class Player implements Lead {
  readonly id: number
  readonly clock = new Clock()
  private track = new Track<{ pos: Vector3; vel: Vector3; yaw: number; flags: number }>()
  private quiet = 0
  private presses: number[] | null = null
  leaping = false
  private heard = 0
  /** How far they have come lately, by our own clock: theirs can say anything. */
  private readonly gone = new Bucket(FASTEST)
  /** How many times the battle has put them somewhere else. What they say of before does not count. */
  moves = 0
  hero: Fighter | null = null
  private readonly say: (t: Tale) => void
  constructor(id: number, say: (t: Tale) => void) {
    this.id = id
    this.say = say
  }
  hear(b: Battle, v: unknown, now: number) {
    const h = hearHands(v),
      f = this.hero
    if (!h || !f || h.t <= this.heard) return
    const dt = Math.min(1, h.t - this.heard)
    this.heard = h.t
    this.clock.hear(h.t)
    this.quiet = 0
    const i = f.intent
    i.x = h.x
    i.z = h.z
    i.aim.copy(h.aim)
    i.attack = !!(h.flags & 2)
    i.alt = !!(h.flags & 4)
    i.help = !!(h.flags & 8)
    this.leaping = !!(h.flags & 32)
    const new_ = h.presses.map((n, k) => !!this.presses && n !== this.presses[k])
    this.presses = h.presses
    if (new_[0]) i.tap = TAP
    if (new_[1]) i.shield = true
    if (new_[2]) i.dodge = true
    for (const n of [0, 1, 2] as const) if (new_[3 + n]) i.skill[n] = true
    if (h.moves !== this.moves) return
    const last = this.track.last?.v.pos ?? f.body!.pos,
      [x, z] = b.spec.start,
      far = h.pos.distanceTo(last)
    // Too far for the time: they go back to where they were, unless it is where those who fall in the water are put.
    if (Math.hypot(h.pos.x - x, h.pos.z - z) > 4) {
      if (far > 3 + dt * FASTEST || this.gone.add(0, now) + far > SPARE) {
        f.body!.teleport(last.clone())
        return
      }
      this.gone.add(far, now)
    }
    this.track.add(h.t, { pos: h.pos, vel: h.vel, yaw: h.yaw, flags: h.flags })
  }
  step(c: Character, dt: number) {
    this.clock.step(dt)
    if ((this.quiet += dt) > PATIENCE && this.hero) {
      const i = this.hero.intent
      i.x = i.z = 0
      i.attack = i.alt = i.help = false
    }
    const got = this.track.at(this.clock.now)
    if (!got) return
    const [a, b, k] = got
    c.pos.lerpVectors(a.pos, b.pos, k)
    c.vel.lerpVectors(a.vel, b.vel, k)
    c.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * k
    const { flags } = k < 0.5 ? a : b
    c.grounded = !!(flags & 1)
    c.swimming = !!(flags & 16)
  }
  shove(x: number, y: number, z: number, secs: number) {
    this.say({ type: 'shove', player: this.id, v: [x, y, z, secs].map(n => Math.round(n * 100)) })
  }
  moved(c: Character) {
    this.moves = (this.moves + 1) % 1e6
    this.track = new Track()
    this.say(this.place(c))
  }
  place(c: Character): Tale {
    return {
      type: 'place',
      player: this.id,
      v: [this.moves, ...[c.pos.x, c.pos.y, c.pos.z, c.yaw].map(n => Math.round(n * 100))],
    }
  }
}

/** Lets others into a battle on this computer, and tells them how it goes. */
export class BattleHost {
  private readonly battle: Battle
  private readonly players = new Map<number, Player>()
  private tales: Tale[] = []
  private last: BattleNews | null = null
  private shot = 0
  private wait = 0
  private seldom = ''
  private fresh = 0
  constructor(battle: Battle) {
    this.battle = battle
    this.shot = battle.ids
  }
  join(id: number, name: string) {
    if (!this.players.has(id)) this.players.set(id, new Player(id, t => this.tales.push(t)))
    this.battle.join(id, name)
    this.seat()
  }
  leave(id: number) {
    const p = this.players.get(id)
    if (!p) return
    if (p.hero) p.hero.body!.lead = null
    this.players.delete(id)
    this.battle.leave(id)
  }
  /** `now` is the host's own time, in seconds. */
  hear(id: number, v: unknown, now: number) {
    this.players.get(id)?.hear(this.battle, v, now)
  }
  /** Sees to it that everybody has hold of the hero they chose. */
  private seat() {
    for (const p of this.players.values()) {
      const f = this.battle.of(p.id)
      if (f === p.hero) continue
      if (p.hero?.body!.lead === p) p.hero.body!.lead = null
      p.hero = f
      if (!f) continue
      f.body!.lead = p
      p.moved(f.body!)
    }
  }
  /** What somebody needs who has just come, or missed something. */
  start(id: number): { fight: Fight; place: Tale | null } {
    const p = this.players.get(id)
    return { fight: sayFight(this.battle, true), place: p?.hero ? p.place(p.hero.body!) : null }
  }
  /** Notes what has happened. Call after every advance, before anyone else takes the news. */
  watch() {
    this.seat()
    const { news, shots } = this.battle
    for (const n of news.slice(this.last ? news.lastIndexOf(this.last) + 1 : 0)) {
      const t = sayTale(this.battle, n)
      if (t && this.tales.length < 200) this.tales.push(t)
    }
    this.last = news.at(-1) ?? this.last
    for (const s of shots) if (s.id > this.shot && this.tales.length < 200) this.tales.push(sayShot(s))
    this.shot = this.battle.ids
  }
  /** What has happened since the last call. */
  take() {
    return this.tales.splice(0)
  }
  /** How the battle stands, if it is time to say so again. */
  tick(dt: number): Fight | null {
    if ((this.wait -= dt) > 0) return null
    this.wait = Math.max(0, this.wait + 1 / RATE)
    const s = sayFight(this.battle, true),
      sign = JSON.stringify([s.n, s.s?.map(v => [v[0], v[2] < 20]), s.l])
    // Said a few times, because any one of them may be lost.
    if (sign !== this.seldom) this.fresh = RATE
    this.seldom = sign
    if (this.fresh-- < 0 && Math.random() > 0.1) {
      delete s.n
      delete s.s
      delete s.l
    }
    return s
  }
}
