import { type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Match, Place } from '../core/match.ts'
import { BOULDER, FAST, RELOAD, type Siege, SLING, SLOW } from '../core/siege.ts'
import { GRAVITY, STEP, STUD } from '../core/units.ts'
import { device } from '../ui/device.ts'
import { SlingHud, type Spot } from '../ui/sling.ts'
import { TINT } from '../ui/together.ts'
import { frame, pose, take, type Needs as FramingNeeds } from './framing.ts'
import type { Game } from './game.ts'
import { map, sound, ui } from './page.ts'
import { learn, learned } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'dressing' | 'matching' | 'playing' | 'showMap' | 'sim' | 'together' | 'touch'>> &
  Pick<Game, 'yaw'> &
  FramingNeeds

/** How high the camera hangs, in meters. */
const HIGH = 110
/** How steeply a boulder leaves: low into the walls, or high onto the roof. */
const ARC = { low: 0.42, high: 0.96 }
/** How far the weakest and the strongest pull throw, in meters. In between, twice the way is twice the pull. */
const NEAR = 10,
  FAR = 60
/** Pixels a finger must have moved before it is a shot at all. */
const LEAST = 26
/** Seconds for which the way a shot would go is taken to hold while the finger is still: forts fall in the meantime. */
const HOLDS = 0.2
/** How much closer the camera comes to where your boulder struck, and for how many seconds. */
const CLOSER = 2.6,
  LOOK = 1.7
/** A shot that comes down this close to the middle of a plot was meant for whoever lives there. */
const THEIRS = 15
/** Seconds you see your boulder leave, before the camera goes to where it is bound, and how long it stays after the hit. */
const LEAVE = 0.4,
  STAY = 2.4
/** How the camera looks at one island: how far down, and from how far away. */
const TILT = -0.52,
  AWAY = 27
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches

const _v = new Vector3(),
  _right = new Vector3(),
  _ahead = new Vector3(),
  _pose = { pos: new Vector3(), quat: new Quaternion() }

interface Flight {
  by: Place
  path: Vector3[]
  age: number
  /** How fast it goes over the ground at its fastest, and when it was where over the last moments, for each point of `path`. */
  pace: number
  trail: { age: number; x: number; z: number }[]
  down: boolean
}
/** Seconds over which a boulder's speed is taken. */
const SPAN = 0.1
/**
 * Where a boulder that has just been slowed was when it struck: the last place that it came to without falling behind where its
 * full speed would have taken it. A picture may hold one step of the physics more or less, so falling behind begins at two.
 */
function touched(f: Flight) {
  const { trail, path } = f,
    [from] = trail,
    first = path.length - trail.length
  for (let k = 1; k < trail.length; k++) {
    const { age, x, z } = trail[k]
    if (f.pace * (age - from.age) - Math.hypot(x - from.x, z - from.z) > f.pace * 2.4 * STEP)
      return path[first + k - 1].clone()
  }
  return path[path.length - 1].clone()
}

/** Firing a catapult with a finger: the whole siege from above. Pull back anywhere on the screen and let go; the boulder flies the other way, as far as you pulled. */
export class Sling {
  readonly game: Needs
  on = false
  private high = true
  private readonly hud: SlingHud
  private finger: { id: number; from: Spot; to: Spot; notch: number } | null = null
  /** The pull of the last shot, in pixels. */
  private was: { by: Spot; power: number } | null = null
  private readonly flights = new Map<number, Flight>()
  private last: Vector3[] = []
  private marks: Vector3[] = []
  /** The way the shot under the finger would go, and what it was worked out for. */
  private readonly aimed = { key: '', at: 0, path: [] as Vector3[], struck: false }
  /** The island your shot is bound for, seen from the way it comes. `left` counts down once it has struck. */
  private visit: { place: Place; yaw: number; wait: number; left: number } | null = null
  /** The island you chose to watch, once you are out. */
  private watch: Place | null = null
  /** How far the camera is from the map to an island, from 0 to 1. */
  private close = 0
  private readonly map = pose()
  private readonly isle = pose()
  private readonly mixed = pose()
  private look: { at: Vector3; left: number } | null = null
  /** How far the camera has gone in, from 0 to 1. */
  private near = 0

  constructor(game: Needs) {
    this.game = game
    this.hud = new SlingHud({
      down: e => {
        const at = { x: e.clientX, y: e.clientY }
        if (!game.matching.manning) {
          this.pick(at)
          return
        }
        if (this.finger) return
        this.visit = null
        this.finger = { id: e.pointerId, from: at, to: at, notch: 0 }
        this.look = null
      },
      move: e => {
        if (this.finger?.id === e.pointerId) this.finger.to = { x: e.clientX, y: e.clientY }
      },
      up: (e, cut) => {
        if (this.finger?.id !== e.pointerId) return
        this.finger.to = { x: e.clientX, y: e.clientY }
        if (!cut) this.loose()
        this.finger = null
      },
      watch: n => {
        this.watch = game.sim.match!.places.find(p => p.n === n) ?? null
        sound.tick()
      },
      high: on => {
        this.high = on
        sound.tick()
      },
    })
    ui.add(this.hud.root)
  }

  /** How long the longest pull is. */
  private get full() {
    return Math.max(140, Math.min(260, Math.min(innerWidth, innerHeight) * 0.5))
  }
  /** What the finger is doing: which way, and how hard from 0 to 1. Null while that is not enough for a shot. */
  private get pull() {
    const f = this.finger
    if (!f) return null
    const x = f.to.x - f.from.x,
      y = f.to.y - f.from.y,
      l = Math.hypot(x, y)
    if (l < LEAST) return null
    return {
      yaw: this.game.matching.me.facing + Math.atan2(x, y),
      power: Math.min(1, (l - LEAST) / (this.full - LEAST)),
      by: { x, y },
    }
  }
  /** How hard to throw to come down that far away on level ground. */
  private strength(power: number, pitch: number) {
    const x = NEAR + (FAR - NEAR) * power,
      c = Math.cos(pitch),
      v = Math.sqrt((GRAVITY * x * x) / (2 * c * c * (x * Math.tan(pitch) + SLING.up)))
    return Math.max(0, Math.min(1, (v - SLOW) / (FAST - SLOW)))
  }
  /** Where the boulder would go if the finger let go now, as far as the first thing in its way. */
  private bound(siege: Siege, me: Place, pull: { yaw: number; power: number }) {
    const a = this.aimed,
      key = `${pull.yaw} ${pull.power} ${this.high}`,
      now = performance.now() / 1000
    if (key !== a.key || now - a.at > HOLDS) {
      const pitch = this.high ? ARC.high : ARC.low
      a.struck = siege.flight(me, pull.yaw, pitch, this.strength(pull.power, pitch), a.path).struck
      a.key = key
      a.at = now
    }
    return a
  }
  private loose() {
    const { game: g, pull } = this
    if (!pull || !g.matching.manning) return
    const { guns } = g.sim.match!.rules as Siege
    if (guns[g.matching.me.n].wait > 0) {
      ui.toast('Still loading', 1.2)
      sound.deny()
      return
    }
    const pitch = this.high ? ARC.high : ARC.low
    this.was = { by: pull.by, power: pull.power }
    learn('sling')
    g.together.do({ do: 'fire', yaw: pull.yaw, pitch, power: this.strength(pull.power, pitch) }, why => {
      if (why) this.visit = null
    })
    const { places, rules } = g.sim.match!,
      far = NEAR + (FAR - NEAR) * pull.power,
      down = (rules as Siege).stand(g.matching.me, new Vector3())
    down.x -= Math.sin(pull.yaw) * far
    down.z -= Math.cos(pull.yaw) * far
    const away = (p: Place) => Math.hypot(p.at.x - down.x, p.at.z - down.z),
      place = places.filter(p => p !== g.matching.me).reduce((a, b) => (away(a) < away(b) ? a : b))
    if (away(place) < THEIRS) this.visit = { place, yaw: pull.yaw, wait: LEAVE, left: Infinity }
  }
  /** Out of the round, a touch on an island goes there, and a touch while there goes back. */
  private pick(at: Spot) {
    const near = (n: number) => Math.hypot(this.spots[n].x - at.x, this.spots[n].y - at.y),
      { places } = this.game.sim.match!
    if (this.watch) this.watch = null
    else {
      const p = places.reduce((a, b) => (near(a.n) < near(b.n) ? a : b))
      if (near(p.n) > this.reach) return
      this.watch = p
    }
    sound.tick()
  }
  /** Where the plots are on the map, and how far around one a finger still means it. */
  private spots: Spot[] = []
  private reach = 0
  private stay(dt: number) {
    const v = this.visit
    if (!v) return
    v.wait -= dt
    v.left -= dt
    // Whatever becomes of the boulder, it is not watched for longer than it could fly.
    if (v.left < 0 || v.wait < -6) this.visit = null
  }

  update(dt: number) {
    const { game: g } = this,
      m = g.sim.match,
      on = device.touch && g.playing && m?.phase === 'play' && !g.dressing.mirror
    if (on !== this.on) {
      this.on = on
      this.finger = this.look = this.visit = this.watch = null
      this.close = 0
      this.near = 0
      document.body.classList.toggle('slinging', on)
      if (on) {
        g.touch.drop()
        if (map.isOpen) g.showMap(false)
      } else {
        this.flights.clear()
        if (m?.phase !== 'play') {
          this.last = []
          this.marks = []
        }
      }
    }
    if (!on) return
    const { manning, me } = g.matching
    if (manning) this.watch = null
    else this.finger = null
    const { pull } = this
    if (pull) {
      g.yaw = pull.yaw
      // A click for every tenth, so that the thumb knows too.
      const notch = Math.floor(pull.power * 10)
      if (notch !== this.finger!.notch) sound.tick()
      this.finger!.notch = notch
    }
    this.follow(m!, me, dt)
    if (this.look && (this.look.left -= dt) < 0) this.look = null
    this.near += ((this.look && !STILL ? 1 : 0) - this.near) * (1 - Math.exp(-(this.look ? 6 : 4) * dt))
    this.stay(dt)
    const there = this.watch ?? (this.visit && this.visit.wait < 0 ? this.visit.place : null)
    if (there) {
      const wide = innerWidth > innerHeight
      frame(
        this.isle,
        { at: there.at, half: m!.spec.half * STUD, high: 3.6 },
        { yaw: this.watch ? there.facing + Math.PI : this.visit!.yaw, pitch: TILT, away: AWAY },
        wide
          ? { left: 0, top: 40, width: innerWidth, height: innerHeight - 60 }
          : { left: 8, top: 110, width: innerWidth - 16, height: innerHeight - 320 },
      )
    }
    this.close = STILL ? Number(!!there) : Math.max(0, Math.min(1, this.close + (there ? dt / 0.55 : -dt / 0.4)))
    this.hud.update({
      high: this.high,
      watching: manning
        ? null
        : m!.places.filter(p => p !== me).map(p => ({ n: p.n, name: p.name, out: p.out !== null })),
      watched: this.watch?.n ?? -1,
      hint: !manning
        ? this.watch
          ? ''
          : 'Tap an island to watch it'
        : this.finger || learned.has('sling')
          ? ''
          : 'Pull back anywhere, then let go',
    })
  }
  /** Keeps the way every boulder goes, and notices where it strikes. A friend's computer knows no more than where the boulders are, so that is all this goes by. */
  private follow(m: Match, me: Place, dt: number) {
    const { build, terrain } = this.game.sim,
      siege = m.rules as Siege
    for (const id of this.flights.keys()) if (!build.parts.has(id)) this.flights.delete(id)
    for (const p of build.parts.values()) {
      if (p.def.id !== BOULDER) continue
      const at = build.worldPose(p.links[0], _pose).pos
      let f = this.flights.get(p.id)
      if (!f) {
        const by = m.places.reduce((a, b) =>
          siege.stand(a, _v).distanceToSquared(at) < siege.stand(b, _v).distanceToSquared(at) ? a : b,
        )
        this.flights.set(
          p.id,
          (f = { by, path: [at.clone()], age: 0, pace: 0, trail: [{ age: 0, x: at.x, z: at.z }], down: false }),
        )
        if (by === me) this.last = f.path
        continue
      }
      if (f.down) continue
      f.age += dt
      f.path.push(at.clone())
      // Its speed over the ground never changes in the air, so when that drops it has struck something. It is taken over the
      // last tenth of a second at every picture, and not once in a tenth: the mark belongs where it struck, not a stretch on.
      const { trail } = f
      trail.push({ age: f.age, x: at.x, z: at.z })
      while (trail.length > 2 && trail[1].age <= f.age - SPAN) trail.shift()
      const over = f.age - trail[0].age
      let struck = false
      if (over >= SPAN * 0.8) {
        const pace = Math.hypot(at.x - trail[0].x, at.z - trail[0].z) / over
        struck = f.age > 0.35 && pace < f.pace * 0.7
        f.pace = Math.max(f.pace, pace)
      }
      if (!struck && (f.age < 0.3 || at.y > Math.max(0, terrain.heightAt(at.x, at.z)) + 0.75)) continue
      f.down = true
      if (f.by !== me) continue
      const spot = struck ? touched(f) : at.clone()
      this.marks = [spot, ...this.marks].slice(0, 3)
      if (this.visit) this.visit.left = STAY
      else if (!this.finger) this.look = { at: spot.clone(), left: LOOK }
    }
  }
  /** Straight down on all the plots, turned so that yours is at the bottom. After a shot of yours lands, closer to that for a moment. */
  shot(c: PerspectiveCamera) {
    const { game: g } = this,
      m = g.sim.match!,
      me = g.matching.me,
      tall = innerHeight > innerWidth
    _right.set(Math.cos(me.facing), 0, -Math.sin(me.facing))
    _ahead.set(-Math.sin(me.facing), 0, -Math.cos(me.facing))
    let left = Infinity,
      right = -Infinity,
      low = Infinity,
      top = -Infinity
    const edge = (m.spec.half + 3) * STUD
    for (const p of m.places) {
      const x = p.at.dot(_right),
        y = p.at.dot(_ahead)
      left = Math.min(left, x - edge)
      right = Math.max(right, x + edge)
      low = Math.min(low, y - edge)
      top = Math.max(top, y + edge)
    }
    // Upright, the map goes above, clear of the clock, and the thumb has the rest.
    const head = tall ? 132 : 8,
      room = tall ? innerHeight * 0.62 - head : innerHeight - 16,
      wide = Math.min(innerWidth / (right - left), room / (top - low)),
      scale = wide * (1 + (CLOSER - 1) * this.near),
      dy = head + room / 2 - innerHeight / 2
    const { pos, quat } = this.map
    this.map.fov = (2 * Math.atan(innerHeight / 2 / (scale * HIGH)) * 180) / Math.PI
    pos
      .set(0, me.at.y + HIGH, 0)
      .addScaledVector(_right, (left + right) / 2)
      .addScaledVector(_ahead, (low + top) / 2)
    if (this.look) this.gaze.copy(this.look.at)
    pos.x += (this.gaze.x - pos.x) * this.near
    pos.z += (this.gaze.z - pos.z) * this.near
    pos.addScaledVector(_ahead, dy / scale)
    quat.setFromAxisAngle(_v.set(0, 1, 0), me.facing).multiply(DOWN)
    this.reach = scale * THEIRS
    if (this.close > 0) {
      const k = this.close * this.close * (3 - 2 * this.close),
        { mixed, isle, map } = this
      mixed.pos.lerpVectors(map.pos, isle.pos, k)
      mixed.quat.slerpQuaternions(map.quat, isle.quat, k)
      mixed.fov = map.fov + (isle.fov - map.fov) * k
      take(g, c, mixed)
    } else take(g, c, this.map)
    this.draw(c, m, me)
  }
  /** On the map a name goes beside its fort, not on top of it. */
  over(p: Place) {
    if (!this.on) return null
    if (this.close > 0) return this.tag.copy(p.at).setY(p.at.y + 5.6)
    const { facing } = this.game.matching.me,
      out = (this.game.sim.match!.spec.half + 1) * STUD
    return this.tag.set(p.at.x - Math.sin(facing) * out, p.at.y, p.at.z - Math.cos(facing) * out)
  }
  private readonly tag = new Vector3()
  private readonly gaze = new Vector3()
  private draw(c: PerspectiveCamera, m: Match, me: Place) {
    const spot = (v: Vector3): Spot => {
      _v.copy(v).project(c)
      return { x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight }
    }
    // From close by there is the thing itself to see.
    const above = this.close === 0
    if (above) this.spots = m.places.map(p => spot(p.at))
    const siege = m.rules as Siege,
      f = this.finger,
      { pull, was } = this,
      manning = above && this.game.matching.manning,
      bound = pull && manning ? this.bound(siege, me, pull) : null,
      foot = me.at.y
    this.hud.draw({
      flights: [...this.flights.values()]
        .filter(x => above && !x.down)
        .map(x => ({
          path: (x.by === me ? x.path : x.path.slice(-14)).map(spot),
          color: x.by === me ? '#ffffff' : TINT[x.by.id % TINT.length],
          mine: x.by === me,
        })),
      last: above ? this.last.map(spot) : [],
      marks: above ? this.marks.map(spot) : [],
      gun: manning ? { at: spot(siege.stand(me, new Vector3())), load: 1 - siege.guns[me.n].wait / RELOAD } : null,
      aim: bound && {
        path: bound.path.map(v => ({ ...spot(v), up: Math.max(0, v.y - foot) })),
        struck: bound.struck,
      },
      pull: f && {
        from: f.from,
        to: f.to,
        was: was && { at: { x: f.from.x + was.by.x, y: f.from.y + was.by.y }, power: was.power },
        power: pull?.power ?? null,
      },
    })
  }
}
const DOWN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
