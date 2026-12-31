import { Quaternion } from 'three'
import { Clock, Track } from '../track.ts'
import type { Job } from './sites.ts'
import type { Run } from './test-rig.ts'

const smoothFields = [
  'x',
  'y',
  'z',
  'roll',
  'steer',
  'front',
  'back',
  'progress',
  'measure',
  'speed',
  'load',
  'rpm',
] as const

/** The last test at a bench, from physics on the host or from the same motion messages a guest already sees.
 * Nothing here is sent or saved. Keep impacts even when they fall between the usual 30 samples per second. */
export class TestFilm {
  private frames: Run[] = []
  private a = new Quaternion()
  private b = new Quaternion()
  private job: Job
  constructor(job: Job) {
    this.job = job
  }
  get ready() {
    return this.frames.length > 1 && this.frames.at(-1)!.done
  }
  get start() {
    return this.frames[0]?.t ?? 0
  }
  get end() {
    return this.frames.at(-1)?.t ?? 0
  }
  clear() {
    this.frames.length = 0
  }
  record(r: Run) {
    if (!r.t) return
    const prev = this.frames.at(-1)
    if (prev && r.t <= prev.t) return
    if (prev && !r.done && r.time === prev.time && r.stage === prev.stage && r.t - prev.t < 1 / 30 - 1e-6) return
    this.frames.push({ ...r })
  }
  /** Start just before the part that explains the outcome. The entire run is available on the slider. */
  focus() {
    const last = this.frames.at(-1)
    if (!last) return 0
    let at = last.time || last.t
    switch (this.job) {
      case 'jump':
        at = this.frames.find(r => r.stage === 1)?.t ?? at
        break
      case 'derby':
        at = this.frames.find(r => r.stage > 0)?.t ?? at
        break
      case 'rescue':
        if (last.stage && last.pass) at = last.detail
        break
      case 'bridge':
        at = last.stage ? last.detail : (this.frames.find(r => r.peak === last.peak)?.t ?? at)
        break
      case 'egg':
        at = this.frames.find(r => r.stage > 0)?.t ?? at
        break
      case 'delivery':
      case 'climb':
      case 'lift':
      case 'flood':
        at -= 1.3
        break
    }
    return Math.max(this.start, at - 1.17)
  }
  /** Discrete events belong to their actual frame. Interpolate rotation on the unit sphere. */
  read(t: number): Run {
    let low = 0,
      high = this.frames.length
    while (low + 1 < high) {
      const mid = (low + high) >> 1
      if (this.frames[mid].t <= t) low = mid
      else high = mid
    }
    const a = this.frames[low],
      b = this.frames[high]
    if (!b || a.t >= t) return { ...a }
    return this.between(a, b, (t - a.t) / (b.t - a.t))
  }
  between(a: Run, b: Run, u: number) {
    if (u <= 0 || a === b) return { ...a }
    if (u >= 1) return { ...b }
    const o = { ...a, t: a.t + (b.t - a.t) * u }
    for (const key of smoothFields) o[key] = a[key] + (b[key] - a[key]) * u
    if (this.job === 'egg' || this.job === 'lift' || this.job === 'flood')
      o.detail = a.detail + (b.detail - a.detail) * u
    this.a.set(a.qx, a.qy, a.qz, a.qw).slerp(this.b.set(b.qx, b.qy, b.qz, b.qw), u)
    o.qx = this.a.x
    o.qy = this.a.y
    o.qz = this.a.z
    o.qw = this.a.w
    if (a.tires && b.tires) o.tires = a.tires.map((v, i) => v + (b.tires![i] - v) * u)
    if (a.panels && b.panels && a.panels.length === b.panels.length) o.panels = this.pieces(a.panels, b.panels, 0, u)
    if (a.walls && b.walls)
      o.walls = a.walls.map((from, i) => {
        const to = b.walls![i]
        if (from.length !== to.length) return from
        return this.pieces(from, to, 1, u)
      })
    return o
  }
  private pieces(from: readonly number[], to: readonly number[], offset: number, u: number) {
    const values = from.map((n, k) => n + (to[k] - n) * u)
    for (let k = offset + 3; k < from.length; k += 7)
      this.a.fromArray(from, k).slerp(this.b.fromArray(to, k), u).normalize().toArray(values, k)
    return values
  }
}

/** Test time pauses between jobs. Give each live run its own clock in that same time base.
 * The host still owns edits, prizes and the undelayed state. Only the presentation lags. */
export class LiveRun {
  private clock = new Clock()
  private track = new Track<Run>()
  shown: Run
  constructor(first: Run) {
    this.shown = first
    this.hear(first)
  }
  hear(frame: Run) {
    this.clock.hear(frame.t)
    this.track.add(frame.t, frame)
  }
  step(dt: number, film: TestFilm) {
    this.clock.step(dt)
    this.shown = film.between(...this.track.at(this.clock.now)!)
    return this.shown.done
  }
}
