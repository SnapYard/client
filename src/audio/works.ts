import { cycle } from '../core/engineering/freight.ts'
import type { Job } from '../core/engineering/sites.ts'
import type { Run } from '../core/engineering/test-rig.ts'
import { BridgeAudio } from './bridge.ts'
import type { Recordings, Track } from './recordings.ts'
import { WORKS } from './works-cuts.ts'

export const FILE = 'rivet-works.mp3'
export type WorkshopSound = { job: Job; run: Run | null; sail: boolean; crane?: { index: number; phase: number } }
type Cue = Exclude<keyof typeof WORKS, 'escapement' | 'hearth' | 'hoist'>

/** Keep the sea on the beach around Rescue Bay and the low outer shore. */
export function beach(x: number, y: number, z: number) {
  const dock = Math.hypot(x - 77, z - 142)
  const coast = Math.hypot(x, z)
  const reach = Math.max(1 - dock / 26, Math.min(1, (coast - 179) / 23))
  return Math.max(0, reach) * Math.max(0, 1 - Math.max(0, y - 1.5) / 3.6)
}

/** Bench sounds follow the moving parts. Leave space between mechanical cues. */
export class WorkshopAudio {
  readonly bridge: BridgeAudio
  private from: Recordings
  private motor?: Track
  private braked = false
  private crane = -1
  private previous?: Job
  private time = -1
  private stressed = false
  private failed = false
  constructor(from: Recordings) {
    this.from = from
    this.bridge = new BridgeAudio(from)
  }
  effect(name: Cue, level: number, rate = 1) {
    const file = this.from.get(FILE)
    if (!file) return false
    this.from.play(file, WORKS[name], level, rate)
    return true
  }
  private hush() {
    const motor = this.motor
    if (!motor) return
    const t = this.from.ctx.currentTime
    motor.g.gain.cancelScheduledValues(t)
    motor.g.gain.setTargetAtTime(0, t, 0.012)
    motor.s.stop(t + 0.055)
    this.motor = undefined
  }
  /** One short spool-up, then a softer, lower brake sound as the pallet approaches the mark. */
  private lift(brake: boolean) {
    const file = this.from.get(FILE)
    if (!file) return
    this.hush()
    const t = this.from.ctx.currentTime
    const [start, length] = WORKS.hoist
    const segment = brake ? 0.36 : 0.67
    const rate = brake ? 0.83 : 1.05
    const motor = this.from.play(file, [start + (brake ? length - segment : 0), segment], 0, rate)
    const gain = motor.g.gain
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(brake ? 0.085 : 0.12, t + 0.052)
    gain.setTargetAtTime(0, t + segment / rate - 0.22, 0.044)
    this.motor = motor
    motor.s.onended = () => {
      if (this.motor === motor) this.motor = undefined
    }
  }
  private dispatch(index: number, t: number) {
    // Only the selected crane sounds. Never play missed cues in a burst after
    // a camera switch, a window losing focus, or a large network correction.
    if (index !== this.crane || t < this.time || t - this.time > 0.5) {
      this.hush()
      this.previous = undefined
      this.crane = index
      this.time = t
      return
    }
    const crossed = (at: number) => this.time < at && t >= at
    if (crossed(cycle.close)) this.effect('latch', 0.44, 0.78)
    if (crossed(cycle.raise)) this.spool(false)
    if (crossed(cycle.lower)) this.spool(true)
    if (crossed(cycle.land)) this.effect('bumper', 0.48, 0.83)
    if (crossed(cycle.unlock)) this.effect('latch', 0.27, 1.08)
    this.time = t
  }
  private spool(down: boolean) {
    const file = this.from.get(FILE)
    if (!file) return
    this.hush()
    const t = this.from.ctx.currentTime
    const [start, length] = WORKS.hoist
    const seconds = down ? cycle.land - cycle.lower : cycle.swing - cycle.raise
    const rate = down ? 0.87 : 1.07
    const motor = this.from.play(file, [start, Math.min(length, seconds * rate)], 0, rate)
    const gain = motor.g.gain
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(down ? 0.087 : 0.117, t + 0.14)
    gain.setTargetAtTime(0, t + seconds - 0.31, 0.06)
    this.motor = motor
    motor.s.onended = () => {
      if (this.motor === motor) this.motor = undefined
    }
  }
  stop() {
    this.bridge.stop()
    this.crane = -1
    this.hush()
    this.previous = undefined
    this.time = -1
  }
  frame(w?: WorkshopSound) {
    this.from.load(FILE)
    if (w?.crane) return this.dispatch(w.crane.index, w.crane.phase)
    if (this.crane !== -1) this.stop()
    if (w?.job === 'bridge') this.bridge.load()
    const r = w?.run
    if (!r) {
      this.stop()
      return
    }
    const job = w.job
    if (job !== this.previous || r.t < this.time) {
      this.hush()
      this.stressed = this.failed = this.braked = false
      this.previous = job
      this.time = -1
    }
    if (job === 'lift' && !r.done) {
      if (this.time < 0.22 && r.t >= 0.22 && r.t < 1.25) this.lift(false)
      if (!this.braked && r.y >= 12) {
        this.braked = true
        this.lift(true)
      }
    }
    if (this.time < 0.32 && r.t >= 0.32 && r.t < 1.3) {
      if (job === 'egg' && w.sail) this.effect('canopy', 0.42)
      if (job === 'flood') this.effect('lock', 0.49)
    }
    if (job === 'bridge') this.bridge.frame(r)
    else this.bridge.stop()
    if (job === 'bridge' && r.measure >= 0.54 && !this.stressed && !r.stage) {
      this.stressed = true
      this.effect('creak', 0.39)
    }
    if (job === 'derby' && r.time && r.stage < 3 && !this.failed) {
      this.failed = true
      this.effect('bumper', 0.6)
    }
    this.time = r.t
  }
}
