import { gap } from './wayfinder.mjs'
import { xyz } from './parts.mjs'

// Pick a direction, then walk the actual surface with the same height and
// swept-body checks as following. Never choose points on a roof or at sea.
export class Excursion {
  constructor(life) {
    this.life = life
    this.index = 0
    this.stop()
  }
  stop() {
    this.active = false
    this.target = null
    this.rest = 0
  }
  start() {
    const l = this.life,
      h = l.h
    l.fetch.release(true)
    l.wake()
    h.route.reset()
    h.wait = false
    h.called = 0
    this.active = true
    this.rest = 0
    this.target = null
    l.react('curious')
  }
  choose(p, q, range, yaw, curious) {
    const { h } = this.life
    const trail = h.route
    const from = trail.ground(p)
    const offset = (h.identity.seed % 43) * 0.112
    for (let attempt = 0; attempt < 6; attempt++) {
      const i = this.index++
      const angle = yaw + offset + i * 2.39996 + Math.PI
      const distance = range * (1 - attempt * 0.106)
      const x = q.x + Math.sin(angle) * distance,
        z = q.z + Math.cos(angle) * distance
      if (Math.hypot(x - p.x, z - p.z) < 1.2) continue
      // Find the last good foothold, even on a sloping beach. Require
      // enough flat ground for the feet beyond the planned stopping point.
      const n = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) / trail.grid))
      let floor = from
      for (let j = 1; j <= n; j++) {
        const next = trail.sample(floor, p.x + ((x - p.x) * j) / n, p.z + ((z - p.z) * j) / n)
        if (!next || next.y <= h.water + 0.12 || Math.abs(next.y - q.y) > 2.6) break
        floor = next
      }
      if (gap(floor, from) < 1.38 || gap(floor, q) < 1.06 || !trail.line(from, floor)) continue
      this.expires = this.life.elapsed + Math.min(12, 4 + gap(floor, p) / Math.max(h.self.a.maxWalk * 0.35, 0.4))
      this.look = xyz(floor.x + Math.sin(angle + 1.1) * 3, floor.y, floor.z + Math.cos(angle + 1.1) * 3)
      this.target = floor
      this.flies = !h.blind && h.self.a.lift >= 1.32 && gap(floor, p) > 6 && curious > 0.52 && i % 3 !== 0
      return
    }
  }
  explore(p, q, yaw, bold, curious, close) {
    const l = this.life,
      h = l.h,
      d = gap(q, p)
    if (d > 13 || Math.abs(q.y - p.y) > 3.4 || h.wet) {
      this.target = null
      this.rest = 0
      return
    }
    const range = 3.6 + curious * 3.6 + (1 - close) * 3
    if (
      this.target &&
      (gap(q, this.target) > range + 2 ||
        h.route.state === 'blocked' ||
        l.elapsed > this.expires ||
        gap(p, this.target) < 0.57)
    ) {
      this.target = null
      h.route.reset()
      this.rest = l.elapsed + 0.8 + curious * 1.98
      if (curious > 0.63 && l.mood === 'calm') l.react('curious')
    }
    if (!this.target && l.elapsed >= this.rest) {
      this.choose(p, q, range, yaw, curious)
      if (!this.target) this.rest = l.elapsed + 1.4
    }
    if (!this.target) {
      l.activity = 'look'
      const goal = curious > 0.55 && this.look ? this.look : q
      return { goal, hold: true, twist: Math.sin(3 * l.elapsed) * 0.22 }
    }
    l.activity = 'roam'
    return {
      goal: this.target,
      stop: 0.44,
      cap: 0.39 + bold * 0.28,
      fly: this.flies && gap(this.target, p) > 2.74,
    }
  }
}
