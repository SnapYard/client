import { Vector3 } from 'three'
import type { Battle, Fighter } from './battle.ts'

/** Everyone for themselves over one flag, which stands in the middle until somebody takes it home. */
export interface ContestSpec {
  /** Where the flag stands. */
  flag: [number, number]
  /** Where each player has to bring it: ours first. */
  homes: [number, number][]
  /** Where each player begins, and comes back after a fall. */
  camps: [number, number][]
  /** How long it lasts, in seconds. */
  time: number
}
export const FLAG_EVENTS = ['fresh', 'taken', 'dropped', 'returned', 'scored'] as const
export type FlagEvent = (typeof FLAG_EVENTS)[number]
/** Seconds: until a fallen player is back at their fort, that nobody can hurt them there, that a dropped flag lies, and until there is a new one. */
export const BACK = 4,
  FRESH = 2,
  LIES = 12,
  NEXT = 5
/** How near you have to be to the flag, and how fast you are with it, as a share. */
export const REACH = 1.7,
  LADEN = 0.8
/** How sharp a bot is. They hit exactly as hard as anybody else: `slow` is seconds more between thoughts, `wits` how often they see a blow coming, `breath` seconds from the last of three blows until the next. */
export const WITS = {
  easy: { slow: 0.3, wits: 0.08, breath: 1.9 },
  medium: { slow: 0.1, wits: 0.3, breath: 1.2 },
  hard: { slow: 0, wits: 0.6, breath: 0.7 },
}
/** What nobody can use with the flag on their back. A shield that is up comes down. */
const LIGHT = new Set(['grapple', 'shield'])

/** The rules of capture the flag: where the flag is, the score, the clock, and coming back. The fighting is all in battle.ts. */
export class Contest {
  readonly spec: ContestSpec
  readonly middle: Vector3
  readonly homes: Vector3[]
  readonly pos: Vector3
  /** Whoever has the flag. */
  by: Fighter | null = null
  /** Lying somewhere, and seconds until it goes back to the middle. */
  lost = false
  lies = 0
  /** Seconds until there is a flag in the middle. */
  next = 0
  left = 0
  /** Time is up and the best are level: it goes on until one of them leads. */
  sudden = false
  winner: Fighter | null = null
  private readonly battle: Battle
  constructor(battle: Battle, spec: ContestSpec) {
    this.battle = battle
    this.spec = spec
    const on = ([x, z]: [number, number]) =>
      new Vector3(x, battle.nav!.at(x, z) ?? battle.sim.terrain.heightAt(x, z), z)
    this.middle = on(spec.flag)
    this.homes = spec.homes.map(on)
    this.pos = this.middle.clone()
  }
  /** Why a player cannot use this skill now, or null. */
  bars(f: Fighter, skill: string) {
    return LIGHT.has(skill) && this.by === f ? 'Not with the flag on your back' : null
  }
  /** Whether it can be picked up. */
  get free() {
    return !this.by && this.next <= 0
  }
  reset() {
    this.left = this.spec.time
    this.sudden = false
    this.winner = null
    this.renew(0)
  }
  private renew(wait: number) {
    this.pos.copy(this.middle)
    this.by = null
    this.lost = false
    this.lies = 0
    this.next = wait
  }
  private tell(what: FlagEvent, who: Fighter | null) {
    this.battle.news.push({ type: 'flag', what, who, at: this.pos.clone() })
  }
  /** Somebody has fallen. In water the flag would be out of reach, so it goes back to the middle. */
  fell(f: Fighter, wet = false) {
    f.back = BACK
    if (this.by !== f) return
    if (wet) {
      this.renew(0)
      this.tell('returned', null)
    } else {
      this.pos.copy(f.pos)
      this.by = null
      this.lost = true
      this.lies = LIES
      this.tell('dropped', f)
    }
  }
  /** Everyone, the best first. */
  get order() {
    return [...this.battle.heroes].sort((p, q) => q.flags - p.flags || q.beaten - p.beaten || p.side - q.side)
  }
  /** Whoever has brought the most flags home, or null while that is more than one of them. */
  get leader() {
    const [p, q] = this.battle.heroes.map(h => h.flags).sort((a, b) => b - a)
    return p > (q ?? -1) ? this.battle.heroes.find(h => h.flags === p)! : null
  }
  private finish(who: Fighter | null) {
    this.winner = who
    this.battle.decide(who)
  }
  step(dt: number) {
    const { battle: b, pos } = this
    for (const f of b.heroes) if (f.down && (f.back -= dt) <= 0) b.comeBack(f)
    if (this.next > 0) {
      if ((this.next -= dt) <= 0) {
        this.next = 0
        this.tell('fresh', null)
      }
    } else if (this.lost && (this.lies -= dt) <= 0) {
      this.renew(0)
      this.tell('returned', null)
    } else if (this.by) {
      const who = this.by,
        home = this.homes[who.side]
      pos.copy(who.pos)
      if (flat(home, pos) < REACH + 0.5 && Math.abs(home.y - pos.y) < 2) {
        who.flags++
        this.tell('scored', who)
        this.renew(NEXT)
        if (this.sudden && this.leader) {
          this.finish(this.leader)
          return
        }
      }
    } else {
      // Whoever is nearest gets it.
      let best: Fighter | null = null,
        least = REACH
      for (const f of b.heroes)
        if (b.alive(f)) {
          const d = flat(f.pos, pos)
          if (d < least && Math.abs(f.pos.y - pos.y) < 2) {
            least = d
            best = f
          }
        }
      if (best) {
        this.by = best
        this.lost = false
        this.tell('taken', best)
      }
    }
    if (this.sudden) {
      if ((this.left += dt) > 120) this.finish(null)
    } else if ((this.left -= dt) <= 0) {
      if (this.leader) this.finish(this.leader)
      else {
        this.sudden = true
        this.left = 0
        b.news.push({ type: 'phase' })
      }
    }
  }
}
const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
