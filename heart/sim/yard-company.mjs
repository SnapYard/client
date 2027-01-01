// The builder and its companion share the original emote clock. A gesture
// is an invitation, never an override for a whistle, a nap or an errand.
import { gap } from './wayfinder.mjs'
import { xyz } from './parts.mjs'

const response = {
  wave: 'welcome',
  clap: 'proud',
  bow: 'affection',
  cheer: 'excited',
  shrug: 'confused',
  point: 'curious',
  laugh: 'sheepish',
  dance: 'dancing',
}
export class Company {
  constructor(life) {
    this.life = life
  }
  see(move, now, secondsPerBeat, building) {
    this.building = building
    this.now = now
    this.beat = secondsPerBeat
    this.move = move
  }
  beside(p, q, yaw) {
    const h = this.life.h,
      from = h.route.ground(p)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const side = (p.x - q.x) * c - (p.z - q.z) * s > 0 ? 1 : -1
    const width = 1.24 + h.route.radius * 0.8
    // Pick the nearer shoulder. Do not squeeze past the builder to get
    // there, dance on a ledge or step into an unfinished model.
    for (const step of [width, width * 0.82]) {
      const x = q.x + side * c * step + 0.28 * s,
        z = q.z - side * s * step + 0.28 * c
      const floor = h.route.sample(from, x, z)
      if (floor && h.route.line(from, floor)) return floor
    }
  }
  gesture(p, q) {
    const l = this.life,
      h = l.h,
      m = this.move
    if (!m || !response[m.move] || this.building || gap(p, q) > 5.5 || !h.self.onFloor) return
    const age = this.now - m.start
    if (age < 0.19 || (m.move !== 'dance' && age > 1.99)) return
    if (!l.clear(p, { ...q, y: q.y + 1.05 })) return
    const dancing = m.move === 'dance'
    if (this.last !== m.start) {
      this.last = m.start
      this.pair = dancing ? this.beside(p, q, m.yaw || 0) : null
      this.settled = false
      l.react(response[m.move], '', m.move === 'cheer' || m.move === 'bow')
    }
    if (dancing) {
      l.activity = 'dance'
      l.age = age
      if (this.pair && !this.settled) {
        if (age < 2.5 && gap(p, this.pair) > 0.29) return { goal: this.pair, stop: 0.22, cap: 0.71 }
        this.settled = true
      }
      // Face the same way without changing the player's aim. A little
      // inward turn keeps Pip and his dance partner looking at each other.
      const angle = (m.yaw || 0) + Math.sin(age * 1.55) * 0.135
      const face = this.pair ? xyz(q.x - 4 * Math.sin(angle), p.y, q.z - 4 * Math.cos(angle)) : q
      return { goal: q, face, hold: true, rock: true }
    }
    l.activity = 'watch'
    const point = m.move === 'point' && age > 0.75
    return {
      goal: q,
      hold: true,
      face: point ? xyz(q.x - 5 * Math.sin(m.yaw), q.y, q.z - 5 * Math.cos(m.yaw)) : q,
    }
  }
  seenBlock(at, existing) {
    this.investigation = { at: xyz(at.x, at.y, at.z), existing, placed: this.life.elapsed }
  }
  // Stop on a visible patch of floor beside the new piece. Looking at a
  // wall should not make the pilot try to route through the wall.
  lookout(p, at) {
    const l = this.life,
      h = l.h,
      a = h.self.a
    const from = h.route.ground(p)
    const delta = Math.atan2(p.x - at.x, p.z - at.z)
    for (const n of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const dir = delta + n * Math.PI * 0.25,
        d = 1.32 + Math.max(0.32, -a.tip)
      const site = xyz(at.x + Math.sin(dir) * d, from.y, at.z + Math.cos(dir) * d)
      const ground = h.route.sample(from, site.x, site.z)
      if (ground && h.route.line(from, ground)) return ground
    }
  }
  inspect(p, q, curious) {
    const item = this.investigation,
      l = this.life,
      h = l.h
    if (!item) return
    const age = l.elapsed - item.placed,
      at = item.at
    if (age > 14 || !item.existing() || gap(q, at) > 10 || (item.until && l.elapsed > item.until)) {
      this.investigation = null
      return
    }
    if (this.building || h.called > 0 || age < 1.5 || curious < 0.58 || (l.idle < 1.55 && !item.goal)) return
    if (!item.goal) {
      item.goal = this.lookout(p, at)
      if (!item.goal) {
        this.investigation = null
        return
      }
      item.until = l.elapsed + 5.7
      l.react('curious')
    }
    const d = gap(item.goal, p)
    if (d < 0.55 && !item.arrived) {
      item.arrived = true
      item.until = l.elapsed + 2.55
      if (l.age > 0.95) l.react('curious')
    }
    l.activity = item.arrived ? 'inspect' : 'investigate'
    return { goal: item.goal, hold: item.arrived, face: at, cap: 0.5, stop: 0.39 }
  }
  consider(p, q, curious) {
    const l = this.life
    if ((!this.move && !this.investigation) || l.h.blind) return
    return this.gesture(p, q) || this.inspect(p, q, curious)
  }
}
