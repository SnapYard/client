/** A bridge at Rivet Works that gives way under its test truck. Every sound waits for what the physics of the test says has
 * happened, once for each failure, and a bridge that holds makes none of them. */
import { sites } from '../core/engineering/sites.ts'
import type { Run } from '../core/engineering/test-rig.ts'
import type { Recordings, Track } from './recordings.ts'

/** The recordings, and how loud each is of what it has. They were made to be played as they are: the weight is in them. */
export const BREAKS = ['bridge-break.mp3', 'bridge-break-2.mp3'],
  FALL = 'bridge-fall.mp3',
  SPLASH = 'bridge-splash.mp3',
  /** The pieces going in, which they do a moment before the truck. */
  PLOPS = 'bridge-after.mp3'
export const LEVEL = 1
const FILES = [...BREAKS, FALL, SPLASH, PLOPS]
/** Something is in the water below this height in the world. The spray that is drawn uses the same one. */
const WET = 0.48
/** How far the first piece has dropped, in meters, when the pieces are falling. */
const DROPPED = 0.5
/** No sound comes twice within so many seconds, however soon the next bridge breaks. */
export const GUARD = 1.5
/** Whoever comes to a run in the middle, or back to it after so many seconds of it, does not hear what they missed. */
const MISSED = 0.5

const MOMENTS = ['break', 'fall', 'plops', 'splash'] as const
type Moment = (typeof MOMENTS)[number]
/** What has happened to the bridge so far in a run. */
function happened(r: Run): Record<Moment | 'sunk', boolean> {
  const broken = r.stage > 0,
    heights = (r.panels ?? []).filter((_, i) => i % 7 === 1),
    wet = (y: number) => y + sites.bridge.y < WET
  return {
    break: broken,
    fall: broken && heights.some(y => y < -DROPPED),
    splash: broken && wet(r.y),
    plops: broken && heights.some(wet),
    sunk: broken && heights.length > 0 && heights.every(wet),
  }
}

export class BridgeAudio {
  private readonly from: Recordings
  private readonly told = new Set<Moment>()
  private readonly played = new Map<Moment, number>()
  private time = -1
  private take = 0
  private clatter?: Track
  constructor(from: Recordings) {
    this.from = from
  }
  load() {
    for (const f of FILES) this.from.load(f)
  }
  /** Whether the recordings are here. Without them the workshop has a plainer snap and splash. */
  get here() {
    return FILES.every(f => this.from.get(f))
  }
  /** The run that is being watched, in every frame of it. */
  frame(r: Run) {
    if (r.t < this.time) this.stop()
    const late = r.t - Math.max(0, this.time) > MISSED
    this.time = r.t
    const now = happened(r)
    for (const m of MOMENTS) {
      if (!now[m] || this.told.has(m)) continue
      this.told.add(m)
      if (!late) this.play(m)
    }
    // Nothing knocks on the way down once all the pieces are in the water.
    if (now.sunk) this.settle()
  }
  /** Nobody watches a run any more. A splash rings out, and nothing goes on falling. */
  stop() {
    this.settle()
    this.told.clear()
    this.time = -1
  }
  private play(m: Moment) {
    const now = this.from.ctx.currentTime
    if (!this.here || now - (this.played.get(m) ?? -GUARD) < GUARD) return
    this.played.set(m, now)
    const file = { break: BREAKS[this.take], fall: FALL, splash: SPLASH, plops: PLOPS }[m],
      clip = this.from.get(file)!,
      track = this.from.play(clip, [0, clip.duration], LEVEL)
    if (m === 'break') this.take = (this.take + 1) % BREAKS.length
    if (m === 'fall') this.clatter = track
  }
  private settle() {
    if (!this.clatter) return
    const now = this.from.ctx.currentTime
    this.clatter.g.gain.setTargetAtTime(0, now, 0.04)
    this.clatter.s.stop(now + 0.25)
    this.clatter = undefined
  }
}
