import { addHighlight, copy, type Clip, type Still } from './highlights.ts'
import { contacts, reaching, type Reach } from './reception.ts'
import { released } from '../../core/football/landing.ts'
import { qb, returner, touchdown, snapLimit, clamp, empty, type Field, type Moment } from '../../core/football/field.ts'
import { automaticReplay, afterWhistle, replaySeconds, replayTime, rest } from '../../core/football/moments.ts'
import { separate } from '../../core/football/builds.ts'

export interface Shot {
  field: Field
  moment: Moment
  progress: number
  /** Seconds relative to the key contact. */
  offset: number
  reach?: Reach
  receivingAngle?: number
  opening?: boolean
  result?: Field['result']
  speed: number
  start: boolean
  /** Five landmarks used to choose an unobstructed camera at the cut. */
  marks: Field[]
  reel?: { order: number; total: number; score: string; result: string }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** After a diving catch the film runs on until he is up again, or touched. */
const DOWN = 1.25
/** Record the down once. Never duplicate a tackle, ask the random generator to
 * repeat a catch, or rewind the room clock. Guests use their received snapshots. */
export class Film {
  private snap = -1
  private end = -1
  private at = 0
  private count = 0
  private cursor = -1
  private offset = -1
  private skip = false
  private manualTime = -1
  private last: Moment | null = null
  private scoreCut: Moment | null = null
  private readonly best: Clip[] = []
  private index = -1
  private ended = false
  private previousPart = false
  get highlights() {
    return this.best.length
  }
  get playingReel() {
    return this.index >= 0
  }
  private get run() {
    return this.best[this.index]
  }
  private get source() {
    return this.run?.frames ?? this.frames
  }
  private reset() {
    this.dismiss()
    this.best.length = 0
    this.ended = false
    this.snap = -1
    this.count = 0
    this.last = null
    this.marks = []
  }
  hasClip(snap: number) {
    return this.best.some(c => c.snap === snap)
  }
  showHighlights(s: Field, snap?: number) {
    if (s.phase !== 'over' || !this.best.length) return
    const index = snap === undefined ? 0 : this.best.findIndex(c => c.snap === snap)
    if (index >= 0) this.open(index)
  }
  private open(index: number) {
    if (!this.best[index]) return this.dismiss()
    this.index = index
    this.manualTime = 0
    this.cursor = -1
    this.current = null
  }
  next(by: number) {
    if (this.playingReel) this.open(Math.max(0, this.index + by))
  }
  get manual() {
    return this.manualTime >= 0
  }
  available(s: Field) {
    return (
      !!this.last &&
      this.count >= 4 &&
      this.end - this.frames[0].t >= 0.1 &&
      ((s.phase === 'dead' && s.snap === this.snap) ||
        (s.phase === 'over' && s.snap === this.snap) ||
        (s.phase === 'huddle' && s.snap === this.snap + 1))
    )
  }
  watch(s: Field) {
    if (!this.available(s)) return
    this.manualTime = 0
    this.cursor = -1
    this.skip = true
  }
  private readonly frames: Still[] = []
  private readonly screen = empty()
  private marks: Field[] = []
  private receivingAngle?: number
  private touches: ReturnType<typeof contacts> = []
  current: Shot | null = null
  upcoming = false
  /** Seconds since the snap, and how many of them lie between two pictures. */
  private clock = 0
  private pitch = 0
  record(s: Readonly<Field>) {
    if (s.phase === 'lobby' || (this.ended && s.phase !== 'over')) this.reset()
    if (s.phase !== 'live' && s.phase !== 'dead') return
    if (s.snap !== this.snap) {
      this.count = 0
      this.end = this.cursor = -1
      this.snap = s.snap
      this.skip = false
      this.manualTime = -1
      this.clock = this.pitch = 0
      this.last = this.scoreCut = null
      this.current = null
      this.marks = []
    }
    if (this.end >= 0) return
    const prev = this.count ? this.frames[this.count - 1].t : -1
    const stopped = s.phase === 'dead'
    const played = snapLimit(s) - s.left
    if (!stopped) {
      if (s.left) this.pitch = played - this.clock
      // The play has outlasted its countdown. The film goes on at the pace it had.
      this.clock = s.left ? played : Math.max(this.clock, played) + this.pitch
    }
    const t = stopped ? Math.max(s.moment?.at ?? 0, prev + 1 / 72) : this.clock
    if (t - prev < 0.013 || this.count >= 1750) return
    const frame = (this.frames[this.count] ??= { t, field: empty() })
    this.count++
    frame.t = t
    copy(frame.field, s)
    if (stopped) {
      this.end = t
      // Any snap can be reviewed on demand. On a short completion find
      // the actual reception, not the tackle at the end of the run.
      // A guest who joined after the catch can still see the return or tackle.
      const first = this.frames[0].t
      this.last =
        s.moment && (s.moment.at >= first + 0.042 || (s.moment.kind === 'Fumble' && s.moment.at >= first - 0.03))
          ? s.moment
          : this.ordinary(s)
      // Whatever happens after the countdown is noted at its end.
      if (this.last.at === snapLimit(s) && t > this.last.at) this.last = { ...this.last, at: t }
      // Keep the strip as the centerpiece. Cut to the goal line only if the
      // runback would otherwise be outside the automatic replay.
      if (this.last.kind === 'Fumble' && touchdown(s) && t - this.last.at > 1.45)
        this.scoreCut = { kind: s.picked ? 'Return TD' : 'Touchdown', star: s.carrier, other: -1, at: t }
      if (s.hold && (this.last.kind === 'Gang tackle' || this.last.kind === 'Fourth-down stop')) {
        // The whistle can come half a second after contact. Keep the
        // runner fighting a pile in frame through the slowest part.
        this.last = { ...this.last, at: Math.max(first, t - s.hold.age * 0.54) }
      }
      this.at = this.last.at
      const go = this.release(s)
      if (go) {
        this.scoreCut = this.last
        this.last = go
        this.at = go.at
      }
      if (this.count >= 4 && this.end - first >= 0.1 && s.unit !== 'kneel' && s.unit !== 'spike')
        addHighlight(this.best, s, go ? this.scoreCut! : this.last, this.frames, this.count, this.end)
    }
  }
  /** The two lines of a kickoff going is half of its return, so the film of one opens with that. */
  private release(s: Field): Moment | null {
    if (s.unit !== 'kickoff' || s.kick?.stage !== 'return' || s.fumble) return null
    for (let i = 1; i < this.count; i++) {
      const { field, t } = this.frames[i]
      if (field.kick && released(field.kick))
        return this.end - t > 1.45 ? { kind: 'Kick return', star: returner(s), other: -1, at: t } : null
    }
    return null
  }
  private ordinary(s: Field): Moment {
    if (s.kick) {
      if (s.unit === 'onside') return { kind: 'Onside recovery', star: s.carrier, other: -1, at: this.end }
      if (s.kick.stage === 'return')
        return { kind: 'Kick return', star: s.carrier, other: s.hold?.lead ?? -1, at: this.end }
      const kind =
        s.unit === 'kickoff'
          ? 'Kickoff'
          : s.unit === 'punt'
            ? 'Punt'
            : s.unit === 'point'
              ? 'Extra point'
              : 'Field goal'
      const at =
        kind === 'Kickoff' || kind === 'Punt' ? Math.max(this.frames[0].t, this.end - s.kick.elapsed) : this.end
      return { kind, star: qb(s), other: -1, at }
    }
    if (s.flight) return { kind: 'Pass attempt', star: s.flight.target, other: -1, at: this.end }
    for (let i = this.count - 2; i >= 0 && this.frames[i + 1].t - this.frames[0].t >= 0.042; i--) {
      if (this.frames[i].field.flight)
        return { kind: 'Completion', star: s.carrier, other: -1, at: this.frames[i + 1].t }
    }
    return {
      kind: s.gain <= 0 ? 'Stop' : 'Run',
      star: s.carrier,
      other: s.players.findIndex(p => p.move === 'dive'),
      at: this.end,
    }
  }
  dismiss() {
    this.index = -1
    this.manualTime = -1
    this.skip = true
    this.current = null
  }
  /** Binary search also handles a late join or irregular network delivery. */
  private before(t: number) {
    let a = 0,
      b = (this.run?.frames.length ?? this.count) - 1
    while (a + 1 < b) {
      const k = (a + b) >> 1
      if (this.source[k].t <= t) a = k
      else b = k
    }
    return a
  }
  private frame(t: number) {
    const i = this.before(t),
      a = this.source[i],
      b = this.source[i + 1]
    const k = clamp((t - a.t) / (b.t - a.t), 0, 1)
    const field = this.screen
    copy(field, t >= b.t ? b.field : a.field)
    const end = this.run?.end ?? this.end
    if (t >= end) {
      field.left = rest(field) - Math.max(0, t - end)
      return field
    }
    field.left = snapLimit(field) - t
    for (const [n, p] of field.players.entries()) {
      const from = a.field.players[n],
        to = b.field.players[n]
      p.x = mix(from.x, to.x, k)
      p.y = mix(from.y, to.y, k)
      p.vx = mix(from.vx, to.vx, k)
      p.vy = mix(from.vy, to.vy, k)
      if (from.move === to.move) p.action = mix(from.action, to.action, k)
      else p.action = Math.max(0, from.action - (t - a.t))
    }
    if (field.flight && t < b.t) field.flight.age += t - a.t
    if (field.fumble && a.field.fumble && b.field.fumble) {
      for (const key of ['x', 'y', 'h', 'age'] as const)
        field.fumble[key] = mix(a.field.fumble[key], b.field.fumble[key], k)
    }
    if (field.kick && a.field.kick && b.field.kick)
      field.kick.elapsed = mix(a.field.kick.elapsed, b.field.kick.elapsed, k)
    if (field.hold && a.field.hold && b.field.hold) field.hold.age = mix(a.field.hold.age, b.field.hold.age, k)
    // At reduced playback speed even tiny overlaps from interpolation are visible.
    separate(field, field.players)
    return field
  }
  update(s: Field, dt: number, reduce = false) {
    if ((this.ended && s.phase !== 'over') || (s.phase === 'lobby' && this.count)) this.reset()
    this.ended = s.phase === 'over'
    this.current = null
    this.upcoming = false
    if (this.manual && !this.playingReel && !this.available(s)) {
      this.dismiss()
      return
    }
    const run = this.run
    const real = this.manual ? this.manualTime : replayTime(s)
    const split = run ? (run.opening ? 3.56 : 0) : this.scoreCut ? 2.86 : 0
    const duration = run?.opening ? 6.82 : replaySeconds
    const opening = split > 0 && real < split
    const m = run
      ? opening
        ? run.opening
        : run.moment
      : this.manual || automaticReplay(s)
        ? opening
          ? this.last
          : (this.scoreCut ?? this.last)
        : null
    if (
      !m ||
      (!run && !this.available(s)) ||
      (!this.manual && (reduce || this.skip || s.phase !== 'dead' || s.snap !== this.snap))
    )
      return
    if (this.manual) {
      this.manualTime += dt
      if (real >= duration) {
        if (run) this.next(1)
        else this.dismiss()
        if (this.playingReel) this.update(s, 0, reduce)
        return
      }
    }
    this.upcoming = real < 0
    if (real < 0 || real >= duration) return
    const start = this.cursor < 0 || this.previousPart !== opening
    this.previousPart = opening
    // Between incoming room ticks the film runs on the viewer's display clock.
    if (start || Math.abs(real - this.cursor) > 0.22) this.cursor = real
    else this.cursor += dt * (1 + clamp((real - this.cursor) * 1.3, -0.12, 0.12))
    const progress = clamp(this.cursor / duration, 0, 1)
    const part = clamp(opening ? this.cursor / split : (this.cursor - split) / (duration - split), 0, 1)
    const rush = m.kind === 'Swim & sack',
      sky = m.kind === 'Interception' || m.kind === 'High point' || m.kind === 'Tipped catch'
    const at = Math.max(this.source[0].t, run || this.scoreCut ? m.at : this.at)
    const lead = Math.min(at - this.source[0].t, rush ? 1.68 : m.kind === 'Tipped catch' ? 1.55 : sky ? 1.07 : 0.99)
    const tail = Math.min(
      m.kind === 'Fumble'
        ? 1.46
        : opening && m.kind === 'Field goal'
          ? 0.44
          : sky
            ? 1.06
            : m.kind === 'Diving catch'
              ? DOWN
              : 0.87,
      (run?.end ?? this.end) + 0.64 - at,
    )
    if (start) {
      this.touches = contacts(this.source, run?.frames.length ?? this.count)
      this.receivingAngle = this.touches.find(v => v.player === m.star && Math.abs(at - v.at) < 0.15)?.facing
      const samples =
        m.kind === 'Fumble' ? [-0.53, -0.24, -0.045, 0.16, 0.47] : [-lead, -lead * 0.58, -0.14, 0.12, tail * 0.78]
      this.marks = samples.map(q => this.source[this.before(at + q)].field)
    }
    // Ease down through the meeting of hands and football. Use equal velocity
    // on both sides of the contact, even on the longer edge-rush cut.
    const cut = lead / (lead + tail)
    const u = part < cut ? part / cut - 1 : (part - cut) / (1 - cut)
    const offset = (u < 0 ? lead : tail) * (0.46 * u + 0.54 * u * u * u)
    const speed = start ? 0.66 : clamp((offset - this.offset) / Math.max(0.001, dt), 0, 1.5)
    this.offset = offset
    this.current = {
      field: this.frame(at + offset),
      reach: reaching(this.touches, at + offset),
      receivingAngle: this.receivingAngle,
      moment: m,
      progress,
      offset,
      opening,
      result: this.source[(run?.frames.length ?? this.count) - 1].field.result,
      speed,
      start,
      marks: this.marks,
      ...(run
        ? { reel: { order: this.index + 1, total: this.best.length, score: run.score, result: run.result } }
        : {}),
    }
  }
  /** Show the live celebration on its own clock before the cut, or when film is skipped. */
  visible(s: Field) {
    if (this.current) return this.current.field
    if (!automaticReplay(s)) return s
    return { ...s, left: Math.max(0, rest(s) - afterWhistle(s)) }
  }
}
