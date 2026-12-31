import { Quaternion, Vector3 } from 'three'
import type { Act } from './act.ts'
import type { Part } from './build.ts'
import { raise, standing, type Standing } from './build/restore.ts'
import { boundsOf, def, PART_BY_ID, type PartDef } from './catalog.ts'
import type { Level } from './levels.ts'
import { fort, type Design } from './forts.ts'
import { price } from './price.ts'
import type { Sim } from './sim.ts'
import { Siege } from './siege.ts'
import { STUD } from './units.ts'

/** A game that an island is made for: everyone builds on a plot of their own with the same money, and then the forts, or whatever it is, meet. */
export interface MatchSpec {
  game: 'siege'
  /** The middle of each player's plot, on a stud line. */
  plots: [number, number][]
  /** Studs from the middle of a plot to its sides, and how high it may be built, in meters. */
  half: number
  tall: number
  money: number
  /** Seconds to build in, and to play for. */
  build: number
  play: number
}
export type Phase = 'lobby' | 'build' | 'play' | 'over'
/** One of the places in a match, and whoever has it. `id` is who they are to `act`. */
export interface Place {
  id: number
  n: number
  bot: boolean
  name: string
  /** The middle of their plot, on the ground, and the way to the middle of everything. */
  at: Vector3
  facing: number
  ready: boolean
  points: number
  wins: number
  /** When they were knocked out, or null. */
  out: number | null
  plan: { list: Design; next: number; wait: number } | null
}
/** What the rules of one game decide. */
export interface Rules {
  /** What may be bought. */
  sells(d: PartDef): boolean
  /** Building is about to start: put down what everyone begins with. */
  open(): void
  /** Building is over. */
  play(): void
  step(dt: number): void
  /** Whether the game has been decided before its time is up. */
  readonly settled: boolean
  /** Those still in, best first, then those who are out, latest first. */
  ranking(): Place[]
  /** Uses what a player has to attack with, if it is ready. */
  fire(p: Place, yaw: number, pitch: number, power: number): boolean
  /** Somebody has put their special piece somewhere new. */
  moved(p: Place, part: Part): void
  close(): void
}
/** Rounds to win. */
const WINS = 2
/** Bots have numbers that no player gets. */
export const BOT = 100
const NO = 'That can’t be done from here',
  row = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const NAMES = ['Biscuit', 'Turnip', 'Gadget', 'Pickle', 'Waffle', 'Rivet', 'Mortar', 'Crumbs']

export class Match {
  readonly spec: MatchSpec
  readonly places: Place[]
  readonly rules: Rules
  phase: Phase = 'lobby'
  /** The number of whoever plays at this computer: 0, unless this is a copy of somebody else's match. */
  me = 0
  /** Seconds left of this part. */
  left = 0
  level: Level = 'medium'
  round = 0
  /** Things to tell the players, for whoever draws the game to take. */
  readonly news: { type: 'phase' | 'fire' | 'out' | 'hurt'; place?: Place; by?: Place | null; at?: Vector3 }[] = []
  private readonly sim: Sim
  private readonly bots: string[]
  /** Where each place's player must stay while forts are built and fought over: short of halfway to the nearest other plot. */
  private readonly homes: { x: number; z: number; r: number }[]

  constructor(sim: Sim, spec: MatchSpec) {
    this.sim = sim
    this.spec = spec
    const names = NAMES.slice().sort(() => Math.random() - 0.5)
    this.bots = names
    this.places = spec.plots.map(([x, z], n) => ({
      id: n ? BOT + n : 0,
      n,
      bot: n > 0,
      name: n ? names[n] : 'You',
      at: new Vector3(x, sim.terrain.heightAt(x, z), z),
      facing: Math.atan2(x, z),
      ready: n > 0,
      points: 0,
      wins: 0,
      out: null,
      plan: null,
    }))
    const gaps = spec.plots.flatMap(([x, z], i) => spec.plots.slice(i + 1).map(([a, b]) => Math.hypot(a - x, b - z)))
    this.homes = spec.plots.map(([x, z]) => ({ x, z, r: Math.min(...gaps) / 2 - 3 }))
    this.rules = new Siege(sim, this)
  }
  /** Where whoever plays here must stay. Nowhere before the match and after it, and nowhere for somebody only watching. */
  get home() {
    const p = this.of(this.me)
    return p && (this.phase === 'build' || this.phase === 'play') ? this.homes[p.n] : null
  }
  of(id: number) {
    return this.places.find(p => p.id === id)
  }
  /** Everything somebody has built and not lost. */
  spent(p: Place) {
    let n = 0
    for (const x of this.sim.build.parts.values()) if (x.by === p.id && x.loose === undefined) n += price(x.def)
    return n
  }
  /** Whether a place on the ground is on their plot. */
  within(p: Place, x: number, z: number, more = 0) {
    const r = this.spec.half * STUD + more
    return Math.abs(x - p.at.x) <= r && Math.abs(z - p.at.z) <= r
  }

  /** Why somebody may not do that now, or an empty string. */
  refuses(id: number, a: Act): string {
    const p = this.of(id),
      { build } = this.sim
    if (!p) return 'You are only watching'
    if (a.do === 'ready' || a.do === 'scrap' || a.do === 'fire') return ''
    if (this.phase === 'lobby') return 'Building starts when everyone is ready'
    if (this.phase !== 'build') return 'Building time is over'
    if (p.ready && !p.bot) return 'You said you were ready'
    // A whole fort is looked at piece by piece where it is put up.
    if (a.do === 'undo' || a.do === 'redo' || a.do === 'stamp') return ''
    if (a.do === 'place') {
      if (!PART_BY_ID.has(a.def) || !row(a.pos, 3) || !row(a.quat, 4)) return NO
      const d = def(a.def)
      if (!this.rules.sells(d)) return 'That piece isn’t for sale here'
      const on = a.group ? build.group(a.group) : null
      if (on && !build.onGrid(on)) return 'Build on your own plot'
      const why = this.fits(p, a.def, new Vector3(...a.pos), a.quat)
      if (why) return why
      const left = this.spec.money - this.spent(p),
        cost = price(d)
      return cost > left ? `That costs ${cost} and you have ${left}` : ''
    }
    if (a.do === 'remove' || a.do === 'move') {
      const x = build.parts.get(a.id)
      if (!x) return ''
      if (x.by !== p.id) return 'That isn’t yours'
      if (a.do === 'remove') return x.def.game ? 'You can’t play without that. Place it again to move it' : ''
      if (!row(a.by, 3)) return NO
      const l = x.links[0]
      return this.fits(
        p,
        x.def.id,
        build.worldPose(l).pos.add(new Vector3(...a.by)),
        l.quat.toArray() as [number, number, number, number],
      )
    }
    return 'You can’t do that during a match'
  }
  /** Why a piece may not be there on their plot, or an empty string. */
  fits(p: Place, id: string, pos: Vector3, quat: [number, number, number, number]) {
    const b = boundsOf(def(id), _q.set(...quat)),
      r = this.spec.half * STUD + 0.02
    if (
      pos.x + b.min.x < p.at.x - r ||
      pos.x + b.max.x > p.at.x + r ||
      pos.z + b.min.z < p.at.z - r ||
      pos.z + b.max.z > p.at.z + r
    )
      return 'That’s outside your plot'
    return pos.y + b.max.y > p.at.y + this.spec.tall + 0.02 ? 'That’s as high as you may build' : ''
  }

  /** Somebody is ready, for whichever part comes next. */
  ready(id: number) {
    const p = this.of(id)
    if (!p || this.phase === 'play') return
    if (this.phase === 'over') {
      if (id) return // only the owner goes on to the next round
      this.go(this.champion ? 'lobby' : 'build')
      return
    }
    p.ready = true
    this.begin()
  }
  /** Goes on to the next part once nobody is left to wait for. */
  private begin() {
    if (this.places.every(x => x.ready)) this.go(this.phase === 'lobby' ? 'build' : 'play')
  }
  fire(id: number, yaw: number, pitch: number, power: number) {
    const p = this.of(id)
    return !!p && this.rules.fire(p, yaw, pitch, power)
  }
  /** Lets a player in, in place of a bot: one still in the game, if there is one. What the bot has built is theirs. */
  join(id: number, name: string) {
    if (this.of(id)) return true
    const bots = this.places.filter(p => p.bot),
      p = bots.find(p => p.out === null) ?? bots[0]
    if (!p) return false
    this.hand(p, id)
    p.name = name
    p.bot = false
    p.plan = null
    p.ready = this.phase === 'play' || this.phase === 'over'
    return true
  }
  /** A player has gone, and a bot takes over their place as it is. */
  leave(id: number) {
    const p = this.of(id)
    if (!p || !id) return
    this.kept.delete(id)
    this.hand(p, BOT + p.n)
    p.name = this.bots[p.n]
    p.bot = p.ready = true
    // The others may have been waiting only for them.
    if (this.phase === 'lobby' || this.phase === 'build') this.begin()
  }
  /** Changes whose a place is, with all that stands on it. */
  private hand(p: Place, id: number) {
    const { build } = this.sim
    for (const x of build.parts.values()) if (x.by === p.id) x.by = id
    build.revision++
    p.id = id
  }
  /** A player's own special piece has been put somewhere new. */
  moved(id: number, part: Part) {
    const p = this.of(id)
    if (p) this.rules.moved(p, part)
  }
  /** Stops the match, whatever it is up to, and goes back to the lobby. Your fort is kept. */
  end() {
    if (this.phase === 'lobby') return
    if (this.phase === 'build') this.keep()
    this.go('lobby')
  }
  private keep() {
    for (const p of this.places) if (!p.bot) this.kept.set(p.id, standing(this.pieces(p)))
  }
  private go(to: Phase) {
    const { spec, rules, places } = this
    this.phase = to
    if (to === 'lobby') {
      rules.close()
      this.round = 0
      for (const p of places) {
        p.ready = p.bot
        p.wins = p.points = 0
        p.out = null
        p.plan = null
      }
    }
    if (to === 'build') {
      rules.close()
      this.left = spec.build
      this.round++
      rules.open()
      this.forts++
      for (const p of places) {
        p.ready = false
        p.points = 0
        p.out = null
        this.restore(p)
        if (p.bot) p.plan = { list: fort(this.forts * 3 + p.n, spec.money, p.facing), next: 0, wait: 1 + p.n * 0.4 }
      }
    }
    if (to === 'play') {
      this.keep()
      for (const p of places) if (p.plan) while (p.plan.next < p.plan.list.length) this.lay(p)
      this.left = spec.play
      rules.play()
    }
    if (to === 'over') rules.ranking()[0].wins++
    this.news.push({ type: 'phase' })
  }
  /** Whoever has won enough rounds to win the match. */
  get champion() {
    return this.phase === 'over' ? (this.places.find(p => p.wins >= WINS) ?? null) : null
  }
  private readonly kept = new Map<number, Standing>()
  /** How many times bots have built, so that they do not always build the same. */
  private forts = Math.floor(Math.random() * 7)
  /** Everything somebody has standing, lowest first. */
  pieces(p: Place) {
    return [...this.sim.build.parts.values()]
      .filter(x => x.by === p.id && x.loose === undefined)
      .sort((a, b) => a.links[0].pos.y - b.links[0].pos.y)
  }
  /** Puts somebody's last fort back up. */
  private restore(p: Place) {
    const { build } = this.sim,
      kept = this.kept.get(p.id),
      was = build.actor
    if (!kept) return
    build.actor = p.id
    for (const part of raise(build, kept)) if (part.def.game) this.moved(p.id, part)
    build.actor = was
  }
  /** Takes down everything somebody has built this time. */
  scrap(id: number) {
    const p = this.of(id)
    if (!p || this.phase !== 'build' || p.ready) return
    const { build } = this.sim,
      was = build.actor
    build.actor = id
    for (const x of this.pieces(p).reverse()) if (!x.def.game && build.parts.has(x.id)) build.remove(x)
    build.actor = was
  }
  /** A bot's next piece. */
  private lay(p: Place) {
    const { list } = p.plan!,
      [id, x, y, z, heading, color] = list[p.plan!.next++]
    const pos = new Vector3(p.at.x + x * STUD, p.at.y + y * 0.14, p.at.z + z * STUD),
      quat = _q.setFromAxisAngle(_up, (heading * Math.PI) / 4).toArray() as [number, number, number, number]
    return this.act(
      { id: p.id, pos: p.at, seat: null },
      { do: 'place', def: id, color, pos: [pos.x, pos.y, pos.z], quat, group: 0, clip: null },
    )
  }
  /** Set by the simulation, which is the only one that may change the world. */
  act: (who: { id: number; pos: Vector3; seat: Part | null }, a: Act) => { why: string } = () => ({ why: '' })

  step(dt: number) {
    if (this.phase === 'lobby' || this.phase === 'over') {
      if (this.phase === 'over') this.rules.step(dt)
      return
    }
    this.left = Math.max(0, this.left - dt)
    if (this.phase === 'build') {
      for (const p of this.places)
        if (p.plan && !p.ready) {
          if ((p.plan.wait -= dt) <= 0) {
            p.plan.wait += 0.22
            this.lay(p)
          }
          if (p.plan.next >= p.plan.list.length) p.ready = true
        }
      if (!this.left || this.places.every(p => p.ready)) this.go('play')
      return
    }
    this.rules.step(dt)
    if (this.rules.settled || !this.left) {
      this.go('over')
    }
  }
}
const _q = new Quaternion(),
  _up = new Vector3(0, 1, 0)
