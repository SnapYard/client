/** Seconds behind the latest news that other people and things are shown at least, so that there is always something to move toward. */
const DELAY = 0.08,
  /** And at most. Beyond this, seeing late is worse than a stutter. */
  MOST = 0.25,
  /** What a frame or two may add to the time between messages. */
  SPARE = 0.02

/** Follows somebody else's time, a little behind, without stuttering when their messages do. On an uneven line, or with few messages a second, it stays further behind. */
export class Clock {
  now = 0
  /** Seconds behind. */
  delay = DELAY
  private last = -1
  private since = 0
  /** Our own time, how late messages usually are by it, and how much later some are. */
  private own = 0
  private usual = Infinity
  private spread = 0
  private apart = 0
  /** The first news since the last step. */
  private first = -1
  hear(t: number) {
    if (t <= this.last) return
    const gap = t - this.last
    if (this.last < 0) this.now = t - DELAY
    // Nothing is said while nothing moves, so a long gap says nothing about the line.
    else if (gap < 0.12) this.apart += (gap - this.apart) * 0.1
    if (this.first < 0) this.first = t
    this.last = t
    this.since = 0
  }
  step(dt: number) {
    this.own += dt
    if (this.last < 0) return
    this.since += dt
    if (this.first >= 0) {
      // After a moment when this computer did nothing, the first has waited for us and not for the line.
      const late = this.own - (dt < 0.05 ? this.first : this.last)
      if (dt >= 0.05) this.since = 0
      // The quickest ones show what the line can do. If they all get slower, that is the new usual.
      this.usual = late < this.usual ? late : this.usual + (late - this.usual) * 0.03
      this.spread = Math.max(this.spread, late - this.usual)
      this.first = -1
    }
    this.spread *= Math.exp(-dt / 6)
    this.delay = Math.min(MOST, Math.max(DELAY, this.apart + this.spread + SPARE))
    this.now += dt
    const off = this.last + Math.min(this.since, 0.5) - this.delay - this.now
    if (Math.abs(off) > 0.6) this.now += off
    else this.now += off * Math.min(1, dt * 1.5)
  }
}

/** Things known at some moments, for asking about the moments between. */
export class Track<T> {
  private readonly list: { t: number; v: T }[] = []
  add(t: number, v: T) {
    const l = this.list
    if (l.length && t <= l.at(-1)!.t) return
    l.push({ t, v })
    if (l.length > 40) l.shift()
  }
  get last() {
    return this.list.at(-1)
  }
  /** What came before and after a moment, and how far it is from one to the other. */
  at(now: number): [T, T, number] | null {
    const l = this.list
    if (!l.length) return null
    while (l.length > 2 && l[1].t <= now) l.shift()
    const [a, b] = l
    if (!b || now <= a.t) return [a.v, a.v, 0]
    return [a.v, b.v, Math.min(1, (now - a.t) / (b.t - a.t))]
  }
}
