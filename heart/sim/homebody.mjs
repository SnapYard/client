// Living at home. The clock says whether it is time for a nap or for the
// yard, and the nap, the walks and the curiosity are those Pip always has,
// with the front door in the owner's place. Nobody has to be around: when
// the owner is out of range the body rests, and the clock goes on.
import { gap } from './wayfinder.mjs'
import { xyz } from './parts.mjs'
import { dt } from './course.mjs'
import { moveBody } from './creature.mjs'

/** Meters from the bed: the body is put to rest once the owner is further off than `leave`, and is back within `back`. */
export const range = { back: 46, leave: 50 }
/** Meters from the bed that a game or a cuddle with the owner may take Pip. */
const play = 15
/** Seconds from one nap to the next, on the whole. */
const lap = 120
const roll = (seed, k, n) => {
  const v = Math.sin((seed % 997) * 12.9898 + k * 78.233 + n * 37.719) * 43758.5453
  return v - Math.floor(v)
}
const start = (seed, k) => (k ? k * lap + 24 * (roll(seed, k, 1) - 0.5) : 0)
/** What `t` seconds of staying at home have come to. No two naps or outings are quite as long, and anybody who asks gets the same. */
export function routine(seed, t) {
  let k = Math.floor(t / lap) + 1
  while (k > 0 && t < start(seed, k)) k--
  const since = t - start(seed, k),
    sleep = 42 + 28 * roll(seed, k, 2)
  return since < sleep ? { nap: true, since } : { nap: false, since: since - sleep }
}

export class Homebody {
  constructor(life) {
    this.life = life
    this.active = false
    this.clock = 0
    this.leave()
  }
  /** Lives at this bed from now on, or has for `clock` seconds. */
  settle(at, clock = 0) {
    this.active = true
    this.clock = clock
    this.at = xyz(at.x, at.y, at.z)
    this.yard = null
    this.issue = ''
    this.doubt = this.next = 0
    this.out = false
  }
  /** Another bed, for somebody who stays at home. */
  move(site) {
    if (!this.active) return
    this.settle(site, this.clock)
    this.yard = xyz(site.exit.x, site.exit.y, site.exit.z)
  }
  leave() {
    const was = this.active
    this.active = false
    this.issue = ''
    this.at = this.yard = null
    if (was) this.life.h.onLeave?.()
  }
  /** What Pip is doing there, whether or not anybody is near enough to see it. */
  get state() {
    if (!this.active) return ''
    if (this.issue) return 'lost'
    const l = this.life,
      { nap } = routine(l.h.identity.seed, this.clock)
    return l.h.stowed ? (nap ? 'napping' : 'yard') : l.napping ? 'napping' : l.wantBed ? 'bed' : 'yard'
  }
  /** Keeps the body in the world while the owner is near enough, and puts it where the clock says when they come back. */
  present(q) {
    const { h } = this.life
    this.clock += dt
    const d = gap(q, this.at)
    if (h.stowed) {
      if (h.ticks++ % 18 || d > range.back || !this.place()) return false
    } else if (d > range.leave || (h.ticks % 12 === 0 && !this.ground(h.self.rb.translation()))) {
      // Beyond, or where the ground itself has been put away.
      h.stow()
      h.ticks = 1
      return false
    }
    return true
  }
  ground(p) {
    return Number.isFinite(this.life.h.floor(p, 0.5, 9))
  }
  /** Whether somebody here is near enough to the home to play with. */
  reaches(q) {
    return gap(q, this.at) < play
  }
  /** Who Pip keeps near: the owner during a game, a cuddle or a dance together, and the front door all the rest of the time. */
  host(q) {
    const l = this.life,
      p = l.h.self.rb.translation(),
      near = this.reaches(q) && gap(p, this.at) < play
    if (!near && (l.fetch.active || l.affection > 0)) {
      l.fetch.release(true)
      l.affection = l.delivered = 0
    }
    if (near && (l.fetch.active || l.affection > 0 || l.delivered > 0 || (l.company.move && gap(p, q) < 5.5))) return q
    return this.yard ?? this.at
  }
  /** The bed, if it still is one, or one a step away in the same room. */
  look() {
    const { shelter } = this.life,
      { x, y, z } = this.at
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const site = shelter.read(xyz(x + i * 0.4, y, z + j * 0.4))
      if (site) return site
    }
    return null
  }
  /** Looks whether there is still a home. Something in the doorway for a moment is not the end of it. */
  check(wait) {
    const l = this.life,
      { shelter } = l,
      found = this.look()
    if (found) {
      if (this.issue) l.react('proud')
      this.doubt = 0
      this.issue = ''
      this.yard = xyz(found.exit.x, found.exit.y, found.exit.z)
      shelter.site = found
      return true
    }
    this.doubt ||= l.elapsed
    if (!this.issue && l.elapsed - this.doubt < wait) return false
    const why = shelter.issue(s => s.read(this.at))
    if (why === this.issue) return false
    this.issue = why
    shelter.site = null
    l.wake()
    l.react('confused', this.issue)
    return false
  }
  /** Out of nowhere, to where Pip has been all along. */
  place() {
    const l = this.life,
      { h } = l
    if (!this.ground(this.at)) return false
    const home = this.check(0),
      { nap, since } = routine(h.identity.seed, this.clock),
      asleep = home && nap
    let spot = asleep ? l.shelter.site : null
    if (home && !nap) {
      // Somewhere along one of the walks from the door.
      l.roam.choose(this.yard, this.yard, 4 + 3 * roll(h.identity.seed, Math.floor(this.clock), 3), 0, 0)
      spot = l.roam.target
      l.roam.target = null
    }
    if (!spot || (!asleep && !h.free(spot, h.self.a))) spot = this.beside()
    if (!spot) return false
    h.stowed = false
    h.self.rb.setEnabled(true)
    moveBody(h.self, xyz(spot.x, spot.y + 0.018, spot.z), asleep ? spot.door + Math.PI : l.elapsed)
    h.ticks = h.wet = h.away = h.side = h.called = 0
    h.fly = h.wait = false
    h.indoors = asleep
    h.tuck = asleep ? 1 : 0
    h.self.fold = 1
    h.foldWings(1)
    h.route.reset()
    l.wantBed = false
    l.napping = asleep
    l.sleepTime = asleep ? since : 0
    this.out = !asleep
    if (this.issue) l.react('confused', this.issue)
    else l.react(asleep ? 'sleepy' : 'calm')
    return true
  }
  /** Open ground near the home, for a body that has no way in. */
  beside() {
    const { h } = this.life,
      { x, y, z } = this.at
    for (const r of [4.6, 5.6, 3.4, 2.4])
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4,
          p = xyz(x + r * Math.sin(a), y, z + r * Math.cos(a))
        p.y = h.floor(p, 1.35, 3.55)
        if (p.y > h.water + 0.12 && Math.abs(p.y - y) < 1 && h.free(xyz(p.x, p.y + 0.026, p.z), h.self.a)) return p
      }
    return null
  }
  /** Ten times a second: what to do next, if it is anything but a nap or a walk. */
  think(p) {
    const l = this.life,
      { h, roam } = l
    if (l.elapsed >= this.next) {
      this.next = l.elapsed + (this.doubt || l.napping || l.wantBed ? 0.2 : 1)
      this.check(1.4)
    }
    if (this.issue || this.doubt) {
      if (!this.issue) return { goal: p, hold: true }
      roam.stop()
      l.activity = 'stay'
      const from = this.yard ?? this.at
      return gap(p, from) > 6
        ? { goal: from, stop: 4, cap: 0.5 }
        : { goal: this.at, hold: true, twist: Math.sin(l.elapsed) * 0.2 }
    }
    if (l.fetch.active || l.affection > 0 || l.delivered > 0) return
    const { nap } = routine(h.identity.seed, this.clock)
    if (nap) {
      roam.stop()
      this.out = false
      if (!l.napping) l.wantBed = true
      return
    }
    if (l.napping || l.wantBed) {
      l.wake()
      l.react('curious')
    }
    // Through the door first, and then wherever looks nice.
    if (!this.out && gap(p, this.yard) > 0.6 && gap(p, this.at) < gap(this.yard, this.at)) {
      l.activity = 'roam'
      return { goal: this.yard, stop: 0.4, cap: 0.5 }
    }
    this.out = true
    roam.active = true
  }
}
