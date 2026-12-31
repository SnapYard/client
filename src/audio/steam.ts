import type { Sim } from '../core/sim.ts'
import type { Machine } from '../core/vehicle.ts'
import { propDepth } from '../core/vehicle/marine.ts'
import { ENGINE, STEAM } from './forge-cuts.ts'
import type { Recordings, Track } from './recordings.ts'

type Hull = { readonly def: { readonly marine?: string } }
const FILE = 'forge-steam.mp3',
  ENGINE_FILE = 'forge-engine.mp3',
  /** How fast the screws of a ship turn with everything she has, as `whirl` in src/core/vehicle/channels.ts has it. */
  FULL = 36,
  /** Meters per second at which her bow is as loud as it gets. */
  FAST = 11,
  /** Meters from a berth at which her recordings are fetched. */
  FETCH = 200,
  /** Seconds that the horn has to itself. */
  ALONE = 8,
  /** Seconds ahead that a breath is asked for, so that it comes on time whatever a picture takes. */
  AHEAD = 0.25,
  /** No breath comes again before this many others have. */
  APART = 6
const full = (v: number) => Math.min(1, Math.max(0, v))
/** Whether somebody's ship has an engine of steam: one with sections of an ironclad's hull. Every other craft keeps its motor. */
export const steams = (parts: readonly Hull[]) => parts.some(p => p.def.marine === 'hull')

/** How loud and how quick everything about her is. `turns` is how fast her screws go, 0 to 1, and `wet` how far they are under water. */
export function steamLevels(turns: number, speed: number, wet: number) {
  const on = full(turns * 2.2),
    way = full(Math.abs(speed) / FAST)
  return {
    /** Breaths come seldom: one in four seconds at rest, and with everything she has still fewer than one a second. */
    pace: 0.25 + 0.22 * on + 0.28 * turns,
    /** Her engine is far in the background. What is heard of her under way is the sea at her bow. */
    breath: wet * (0.28 + 0.04 * turns),
    wash: 0.62 * way ** 1.1,
    washes: 0.82 + 0.25 * way,
  }
}

interface Breath {
  /** Which recording, how loud, and how much slower or quicker than it was recorded. */
  n: number
  gain: number
  rate: number
  /** When, in seconds. */
  at: number
}
/** Deals out the breaths of an engine, one at a time. Each is another recording than the few before it, and a little early or late,
 * louder or softer. One side of the engine pulls harder than the other, so every second breath is lighter. */
export class Breathing {
  private readonly random: () => number
  private readonly many: number
  private readonly before: number[] = []
  private due = -1
  private odd = false
  constructor(many: number, random = Math.random) {
    this.many = many
    this.random = random
  }
  /** The next, if it is due by a little after `now`, at so many in a second. */
  next(now: number, pace: number): Breath | null {
    const about = (by: number) => 1 + by * (2 * this.random() - 1)
    // After a pause she takes up her breath again. When she quickens, a long wait is cut short.
    if (this.due < now) this.due = now + 0.05
    else this.due = Math.min(this.due, now + AHEAD + 1.2 / pace)
    if (this.due > now + AHEAD) return null
    const left = Array.from({ length: this.many }, (_, n) => n).filter(n => !this.before.includes(n)),
      n = left[Math.min(left.length - 1, Math.floor(this.random() * left.length))],
      at = this.due
    this.before.push(n)
    if (this.before.length > APART) this.before.shift()
    this.odd = !this.odd
    // The slower she goes, the less evenly.
    this.due = at + about(0.05 + 0.05 / pace) / pace
    return { n, gain: about(0.14) * (this.odd ? 1 : 0.82), rate: about(0.05), at }
  }
}

/** The engine of a steamship, breath by breath, the sea at her bow, and her horn. */
export class SteamAudio {
  private readonly from: Recordings
  private readonly breathing: Breathing
  private readonly breaths = new Set<Track>()
  private wash?: Track
  private engine = -1
  private blown = -1e9
  constructor(from: Recordings, random?: () => number) {
    this.from = from
    this.breathing = new Breathing(ENGINE.breath.length, random)
  }
  /** Whether her horn is still going around. */
  get blowing() {
    return this.from.ctx.currentTime - this.blown < ALONE
  }
  /** The horn, once, for whoever takes her. False where there is no recording. */
  horn() {
    const clip = this.from.get(FILE)
    if (!clip) return false
    // It was recorded with its own way around the rock.
    const { g } = this.from.play(clip, STEAM.horn, 1.2)
    g.disconnect()
    g.connect(this.from.out)
    this.blown = this.from.ctx.currentTime
    return true
  }
  /** Returns true for as long as it takes the place of a motor. */
  frame(sim: Sim, m: Machine | null, speaking: boolean) {
    const p = sim.character.pos,
      ship = !!m && steams(m.marine)
    if (ship || sim.berths.list.some(b => b.ship && steams(b.ship) && Math.hypot(b.x - p.x, b.z - p.z) < FETCH))
      for (const file of [FILE, ENGINE_FILE]) this.from.load(file)
    const clip = this.from.get(FILE),
      engine = this.from.get(ENGINE_FILE)
    if (!clip || !engine) return false
    if (!ship) {
      this.engine = -1
      this.sea(clip, 0, 1)
      return false
    }
    const wet = propDepth(sim.vehicles, m, sim.time),
      id = m.frameLink.part.id,
      quiet = speaking ? 0.43 : 1
    if (wet > 0.08 && id !== this.engine) {
      if (!this.blowing) this.from.play(clip, STEAM.steam, 0.45 * quiet)
      this.engine = id
    }
    let turns = 0
    for (const s of m.marine)
      if (s.def.marine === 'motor') turns = Math.max(turns, Math.abs(sim.vehicles.props.get(s.id)?.speed ?? 0) / FULL)
    const to = steamLevels(full(turns), m.speed, wet)
    this.breathe(engine, to.breath * quiet, to.pace)
    this.sea(clip, to.wash * quiet, to.washes)
    return true
  }
  private breathe(clip: AudioBuffer, level: number, pace: number) {
    if (level < 0.001) return
    const now = this.from.ctx.currentTime,
      next = this.breathing.next(now, pace)
    if (!next) return
    const { n, gain, rate, at } = next,
      track = this.from.play(clip, ENGINE.breath[n], level * gain, rate, false, at - now)
    this.breaths.add(track)
    track.s.onended = () => this.breaths.delete(track)
  }
  private sea(clip: AudioBuffer, level: number, rate: number) {
    if (!this.wash) {
      if (level < 0.001) return
      this.wash = this.from.play(clip, STEAM.wash, 0, rate, true)
    }
    const { s, g } = this.wash
    if (level < 0.001 && g.gain.value < 0.0004) {
      s.stop()
      this.wash = undefined
      return
    }
    const now = this.from.ctx.currentTime
    g.gain.setTargetAtTime(level, now, 0.25)
    s.playbackRate.setTargetAtTime(rate, now, 0.4)
  }
  stop() {
    const t = this.from.ctx.currentTime
    for (const { s } of this.breaths) s.stop(t + 0.14)
    this.breaths.clear()
    this.wash?.s.stop(t + 0.14)
    this.wash = undefined
  }
}
