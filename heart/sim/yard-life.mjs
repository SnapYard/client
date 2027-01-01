import { clamp, xyz } from './parts.mjs'
import { feel } from './personality.mjs'
import { dt } from './course.mjs'
import { gap, together } from './wayfinder.mjs'
import { Company } from './yard-company.mjs'
import { Moments } from './yard-lessons.mjs'
import { Excursion } from './yard-roam.mjs'
import { Fetch } from './fetch.mjs'
import { Shelter } from './shelter.mjs'
import { Homebody } from './homebody.mjs'

export const feelings = [
  'calm',
  'excited',
  'confused',
  'sheepish',
  'curious',
  'proud',
  'affection',
  'sleepy',
  'shy',
  'welcome',
  'surprised',
  'dancing',
]
const beside = (q, yaw, front, side) =>
  xyz(q.x - Math.sin(yaw) * front + Math.cos(yaw) * side, q.y, q.z - Math.cos(yaw) * front - Math.sin(yaw) * side)
const quiet = { hold: true }
export class YardLife {
  constructor(h) {
    this.h = h
    this.fetch = new Fetch(h)
    this.shelter = new Shelter(h)
    this.company = new Company(this)
    this.moments = new Moments()
    this.roam = new Excursion(this)
    this.homebody = new Homebody(this)
    this.ray = new h.r.Ray(xyz(0, 0, 0), xyz(0, 0, 0))
    this.mood = 'calm'
    this.age = 0
    this.activity = 'follow'
    this.message = ''
    this.visitor = null
    this.idle = this.elapsed = this.delivered = this.hello = this.affection = this.miss = 0
    this.voice = this.event = this.vocal = 0
    this.touch = 0
    this.pendingPat = false
    this.napping = false
    this.wantBed = false
    this.sleepTime = 0
    this.lastSearch = 0
    this.thought = 0
  }
  react(kind, message = '', cheer = false) {
    const h = this.h
    if (kind === this.mood && this.age < 0.44 && !cheer && !message) return
    this.mood = kind
    this.age = 0
    this.event++
    this.message = message
    if (cheer) h.cheer = 0.985
    if (kind !== 'calm' && (this.voice <= 0 || cheer || message || kind === 'welcome')) {
      this.vocal = this.event
      h.onCall?.(h.identity.seed, h.self.baseMass, kind)
      this.voice = kind === 'curious' || kind === 'shy' ? 3 : 0.63
    }
  }
  wake() {
    this.roam.stop()
    if (this.napping) {
      this.napping = false
      this.h.self.awake = 1.1
    }
    this.wantBed = false
    this.company.investigation = null
    this.sleepTime = 0
    this.idle = 0
    this.affection = this.delivered = this.hello = 0
    this.touch = 0
    this.pendingPat = false
  }
  call(welcome = false) {
    this.homebody.leave()
    this.wake()
    this.fetch.release()
    this.hello = welcome ? 5.9 : 0
    this.react(welcome ? 'welcome' : 'excited', '', true)
  }
  stay() {
    this.homebody.leave()
    this.wake()
    this.fetch.release()
    this.h.wait = true
    this.h.called = 0
    this.react('calm')
    this.activity = 'stay'
  }
  pet() {
    const h = this.h
    this.wake()
    this.fetch.release(true)
    h.wait = false
    h.called = 2
    this.pendingPat = true
    this.affection = 4.5
    this.activity = 'cuddle'
  }
  bed(q, yaw, mark = false) {
    const s = this.shelter
    const look = mark ? s => s.find(q, yaw) : s => s.check(q)
    const site = look(s)
    if (site && mark) this.h.onBed?.(site)
    if (!site) return s.issue(look)
    s.site = site
    this.homebody.move(site)
    this.wake()
    this.fetch.release(true)
    this.h.route.reset()
    this.h.wait = false
    this.h.called = 0
    this.wantBed = true
    this.react('sleepy')
    return ''
  }
  throw(q, yaw, pitch, spare) {
    const issue = spare ? this.fetch.use(spare) : this.fetch.launch(q, yaw, pitch)
    if (!issue) {
      this.wake()
      if (!spare) this.touch = -dt
    }
    return issue
  }
  clear(from, to) {
    const { h, ray } = this
    Object.assign(ray.origin, from)
    Object.assign(ray.dir, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z })
    // The prize itself and the player never count as a wall.
    return !h.world.castRay(
      ray,
      0.998,
      false,
      h.r.QueryFilterFlags.EXCLUDE_SENSORS,
      together,
      h.player,
      h.self.rb,
      h.obstacle,
    )
  }
  tick() {
    this.age += dt
    this.elapsed += dt
    this.voice -= dt
    for (const f of ['hello', 'affection', 'delivered']) if (this[f] > 0) this[f] = Math.max(0, this[f] - dt)
    if (this.touch < 0) this.touch = this.touch < -0.63 ? 0 : this.touch - dt
    if (this.touch > 0) this.touch = this.touch > 2.03 ? 0 : this.touch + dt
    this.fetch.step()
    if (this.napping) this.sleepTime += dt
    if (this.mood !== 'dancing' && this.age > (this.message ? 5.25 : 2.6) && !this.napping && this.mood !== 'calm')
      this.react('calm')
  }
  greet(q, p, people, friendly, close) {
    const h = this.h
    if (h.blind || !people?.length || gap(p, q) > 8 || h.called > 0) {
      this.visitor = null
      return
    }
    let guest,
      best = 9
    for (const o of people) {
      const d = gap(q, o)
      if (d < best && Math.abs(q.y - o.y) < 2.45) {
        guest = o
        best = d
      }
    }
    if (!guest) {
      this.visitor = null
      return
    }
    const shy = friendly < 0.46
    if (this.visitor !== guest.id || this.wasShy !== shy) {
      this.visitor = guest.id
      this.wasShy = shy
      this.shown = this.elapsed
      this.react(shy ? 'shy' : 'curious')
      this.greeted = false
    }
    if (this.elapsed - this.shown > 10) return
    if (shy) {
      // Walk to the far side of the owner. Peek from behind their knee.
      const u = Math.max(best, 0.1)
      const dx = (q.x - guest.x) / u,
        dz = (q.z - guest.z) / u
      const side = 0.43 * Math.cos((this.elapsed - this.shown) * 1.45)
      const r = 0.95 + close * 0.61
      this.activity = 'hide'
      return {
        goal: xyz(q.x + dx * r - dz * side, q.y, q.z + dz * r + dx * side),
        stop: 0.37,
        cap: 0.68,
        face: guest,
      }
    }
    const near = gap(p, guest) < 1.93
    if (near && !this.greeted && this.clear(p, { ...guest, y: guest.y + 0.64 })) {
      this.greeted = true
      this.react('affection', '', true)
    }
    this.activity = 'greet'
    return {
      goal: guest,
      stop: clamp(1.75 - friendly * 0.75 + h.self.a.length * 0.21, 1.14, 2.45),
      cap: 0.45 + friendly * 0.41,
      face: guest,
    }
  }
  nap(p, q, moving) {
    const bed = this.shelter
    if (this.napping && ((moving && gap(p, q) > 6.7) || gap(p, q) > 11)) {
      this.wake()
      this.react('surprised')
      return
    }
    if (!this.wantBed && !this.napping) {
      if (this.idle < 6 || this.elapsed - this.lastSearch < 0.52) return
      this.lastSearch = this.elapsed
      if (!bed.site && this.h.shelterPart) {
        const spot = bed.find(q, this.ownerYaw, true)
        if (spot) {
          bed.site = spot
          this.h.onBed?.(spot)
        }
      }
      if (!bed.site || this.idle < 14 || gap(q, bed.site) > 5.8 || !bed.check(q)) return
      this.wantBed = true
    }
    const live = bed.site && gap(q, bed.site) <= 15 ? bed.check(q) : null
    if (!live && this.homebody.active) {
      // Somebody in the doorway, or no home any more: `Homebody` finds out which.
      this.homebody.next = 0
      return { goal: p, ...quiet }
    }
    if (!live) {
      const why = bed.issue(s => s.check(q))
      if (bed.site && gap(q, bed.site) < 15) bed.site = null
      this.wake()
      this.react('confused', why)
      return
    }
    bed.site = live
    if (
      !this.napping &&
      gap(p, bed.site) < 0.32 &&
      this.h.self.speed < 0.34 &&
      this.h.self.onFloor &&
      // It stops a little short of the middle of the bed, toward the door.
      bed.read(this.h.route.ground(p), 0.32)
    ) {
      this.wantBed = false
      this.napping = true
      this.sleepTime = 0
      this.react('sleepy')
    }
    this.activity = this.napping ? 'asleep' : 'bed'
    const a = bed.site.door
    const face = a == null ? q : xyz(p.x + Math.sin(a), p.y, p.z + Math.cos(a))
    // When the bed is behind a wall, aim for the opening the shelter
    // check found. This also lets a tiny scout plan around a big house
    // without spending its search budget on the wrong side of the wall.
    const route = this.h.route
    const outside = !this.napping && gap(p, bed.site.exit) > 0.44 && !route.line(route.ground(p), bed.site)
    const cap = gap(p, bed.site) > 2.1 ? 0.96 : 0.58
    return { goal: outside ? bed.site.exit : bed.site, face, stop: 0.13, cap, hold: this.napping }
  }
  intend(p, q, yaw, moving, others) {
    const h = this.h,
      a = h.self.a,
      d = gap(p, q),
      near = d < 4,
      game = this.fetch
    this.ownerYaw = yaw
    const edge = h.floor(p, 0.15, a.stance + 2) < h.water
    const seen = others?.some(o => gap(o, q) < 9)
    const mask =
      (near ? 2 : 0) |
      (h.route.state !== 'clear' ? 4 : 0) |
      (moving ? 32 : 0) |
      (edge ? 8 : 0) |
      (seen || h.called ? 16 : 0) |
      (game.active || this.company.investigation ? 1 : 0) |
      (this.miss > 0 ? 128 : 0)
    const home = this.homebody.active && this.homebody.think(p)
    const [bold, curious, close, friendly] = feel(h.identity.personality, mask).values
    this.moments.sense(this, mask, moving, seen)
    this.bold = bold
    this.idle = moving || game.active || !near ? 0 : this.idle + 0.1
    if (h.wait) {
      this.activity = 'stay'
      return { goal: q, ...quiet }
    }
    if (game.active) {
      this.activity = game.held ? 'return' : 'fetch'
      const wish = game.intent(p, q, bold)
      if (wish) return wish
    }
    if (this.delivered > 0) {
      this.activity = 'delivered'
      return { goal: q, ...quiet }
    }
    if (this.affection > 0 || this.hello > 0) {
      this.activity = this.hello ? 'reunion' : 'cuddle'
      const reach = (this.hello ? 0.8 : clamp(0.253 + a.u * 0.32, 0.29, 0.42)) + Math.max(0.21, -a.tip)
      if (this.pendingPat && d < reach + 0.22) {
        this.pendingPat = false
        this.touch = dt
        this.react('affection', '', true)
      }
      if (d < reach + 0.31 && this.hello > 0 && !this.welcomed) {
        this.welcomed = true
        this.react('affection', '', true)
      }
      return { goal: q, stop: reach, cap: 0.94, nuzzle: !this.hello && d < reach + 0.42 ? reach : 0 }
    }
    if (home) return home
    if (!h.wet) {
      if (!moving && !this.wantBed && !this.napping && !this.message) {
        const company = this.company.consider(p, q, curious)
        if (company) {
          if (company.rock) this.idle = 0
          return company
        }
      }
      if (this.mood === 'dancing') this.react('calm')
      const rest = !this.roam.active && this.nap(p, q, moving)
      if (rest) return rest
      if (!moving) {
        const friend = this.greet(q, p, others, friendly, close)
        if (friend) return friend
      }
    }
    if (this.mood === 'dancing') this.react('calm')
    if (this.roam.active) {
      const trip = this.roam.explore(p, q, yaw, bold, curious, close)
      if (trip) return trip
    }
    // A shy Heart listens just as faithfully. The first glance and the
    // approach differ even in solo play, so the trainer gets to see it.
    if (!h.wet && h.called > 3.06 && friendly < 0.42 && !moving && d < 8 && !this.miss) {
      if (this.activity !== 'peek') this.react('shy')
      this.activity = 'peek'
      return { goal: q, hold: true, twist: 0.23 }
    }
    const rest = clamp(1.07 + a.length * 0.35 + (1 - close) * 0.78, 1.27, 3.2)
    if (!moving && !h.called && near && !h.wet && curious > 0.5 && !h.blind && this.idle > 2.8) {
      const t = this.elapsed + (h.identity.seed % 113)
      if (Math.cos(t * 0.43) > 0.35) {
        const spot = beside(q, yaw, 0.8 + curious * 2.42, 1.46 * Math.sin(t * 0.36))
        const y = h.floor(spot, 1.25, 2.08)
        if (y > h.water + 0.06 && Math.abs(y - q.y) < 0.55) {
          if (this.activity !== 'explore' && this.mood === 'calm') this.react('curious')
          this.activity = 'explore'
          return { goal: spot, stop: 0.48, cap: 0.37 + curious * 0.1 }
        }
      }
    }
    this.activity = 'follow'
    return {
      goal: q,
      stop: Math.max(0.43 - a.tip, h.called ? rest * 0.72 : rest),
      cap: h.called ? Math.min(1, 0.65 + 0.72 * friendly) : d > 4 ? 1 : 0.61 + bold * 0.29,
      fly:
        a.lift >= 1.32 &&
        !h.blind &&
        (d > (h.fly ? 3.77 : 5.15 + (1 - bold) * 1.94) || q.y - p.y > 1.78 || (edge && d > 2.81)),
    }
  }
  rethinking() {
    const state = this.h.route.state
    if (state === 'blocked') {
      if (!this.miss) this.react('confused', 'I can’t see a way through. Could you open a gap?')
      this.miss = 3.6
    } else {
      this.miss = Math.max(0, this.miss - 0.1)
      if (state === 'detour' && this.thought !== 'detour' && (this.mood === 'calm' || this.mood === 'confused'))
        this.react('curious')
      if (state === 'searching' && this.thought !== 'searching' && this.mood === 'calm') this.react('confused')
      if (state === 'clear' && this.mood === 'confused' && this.miss > 0) this.react('curious')
    }
    this.thought = state
  }
}
