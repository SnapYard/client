import { carryGoal, inOwnEndZone, outOfBounds, spotBall } from './goal.ts'
import { animation, receive, tackle } from './contact.ts'
import {
  actionFor,
  at,
  back,
  control,
  COUNT,
  distance,
  diveWindow,
  jumpWindow,
  eligible,
  LENGTH,
  snapLimit,
  loose,
  pos,
  qb,
  throwing,
  type Button,
  type Field,
  type Finish,
  type Point,
} from './field.ts'
import { isKick, isTry } from './match.ts'
import { clockPlay, kickStep } from './teams.ts'
import { kickInput, kickOption } from './kicking.ts'
import { jockey } from './duel.ts'
import { effort, struggle, tied } from './wrap.ts'
import { beside } from './hash.ts'
import { jam, juke, lunge, technique } from './skills.ts'
import { ThrowAway } from './away.ts'
import { Escape } from './escape.ts'
import { yieldFor } from './yield.ts'
import { getsUp, Ground } from './ground.ts'
import { falling, grounded } from './low.ts'
import { Switches } from './switch.ts'
import type { Bracket } from './scouting.ts'
import { Front } from './front.ts'
import { LineOfScrimmage, mayBlock, passLimit } from './downfield.ts'
import { call, handTime, route } from './plays.ts'
import { ability, coaching } from './pursuit.ts'
import { Reads } from './reads.ts'
import { plantJump } from './receiver.ts'
import { Pocket, spiral } from './passing.ts'
import { blockedKick, blockedScramble } from './blocked.ts'
import { armContact, jarLoose, scramble } from './fumble.ts'
import { OwnGoal } from './own-goal.ts'
import { ExtraTime } from './extra.ts'
import { move } from './moving.ts'

const emptyStick = () => ({ x: 0, y: 0, expires: 0 })
const slots = () => new Float64Array(COUNT)
/** Inputs stay with a seat. Routes, collisions, timing and animations belong to on-field players.
 * What isn't private here is what `moving.ts` and `thinking.ts` work with. */
export class Snap {
  readonly s: Field
  readonly random: () => number
  private readonly bobble: number
  readonly paths: Point[][]
  readonly index = Array<number>(COUNT).fill(1)
  private readonly sticks = Array.from({ length: 4 }, emptyStick)
  private rollout: Point | null = null
  improvised = false
  readonly pocket = new Pocket()
  /** The receiver he is winding up to throw to, or -1 for a ball he throws away. */
  private windingUp = 0
  private readonly away: ThrowAway
  readonly escape: Escape
  readonly targets = Array.from({ length: COUNT }, () => at(0, 0))
  readonly next = slots()
  readonly reads: Reads
  private readonly bumped = slots()
  readonly cut = slots()
  readonly assigned = new Int8Array(COUNT).fill(-1)
  get pancakes() {
    return this.front.pancakes
  }
  readonly front: Front
  private readonly own: OwnGoal
  readonly ground: Ground
  private readonly extra = new ExtraTime()
  readonly bracket?: Bracket
  readonly interval: number[]
  readonly reaction: number[]
  time = 0
  target = 0
  depth = -1
  passX = 0
  runX?: number
  private readonly switches = new Switches()
  switchPlayer(i: number) {
    if (this.s.kick && this.s.kick.stage !== 'return') return
    const s = this.s,
      from = control(s, i),
      to = this.switches.next(s, i)
    if (from === to) return
    s.seats[i].focus = pos(to)
    this.next[from] = this.next[to] = 0
    this.humans()
  }
  constructor(s: Field, random: () => number, bracket?: Bracket) {
    this.bracket = bracket
    this.s = s
    this.random = random
    // One roll per kick: the last bounce of an onside kick, or how the protection holds on the others.
    // A longer scramble mustn't give the kicking team extra rolls.
    this.bobble = isKick(s.unit) && s.unit !== 'kickoff' ? Math.abs(2 * random() - 1) : 0
    this.paths = s.players.map((_, i) => route(s, i))
    this.front = new Front(s, random)
    this.own = new OwnGoal(s)
    this.ground = new Ground(s)
    this.away = new ThrowAway(s)
    this.escape = new Escape(s, this.away, random)
    this.interval = s.players.map((_, i) => coaching(s, i).interval)
    this.reaction = s.players.map((_, i) => coaching(s, i).reaction)
    this.reads = new Reads(s, this.reaction)
    this.humans()
  }
  private humans() {
    this.assigned.fill(-1)
    const s = this.s
    for (let i = 0; i < 4; i++) if (s.seats[i].owner >= 0) this.assigned[control(s, i)] = i
  }
  release(i: number) {
    this.sticks[i] = emptyStick()
    if (control(this.s, i) === qb(this.s)) this.rollout = null
  }
  steer(i: number, x: number, y: number) {
    const q = control(this.s, i)
    if (this.rollout && this.s.flight?.target === q) {
      if (Math.hypot(x, y) > 0.09 && Math.hypot(this.rollout.x - x, this.rollout.y - y) < 0.32) return
      this.rollout = null
    }
    const moving = Math.hypot(x, y) > 0.09
    if (this.s.flight?.target === q && moving) this.improvised = true
    if (!moving && !this.s.exchange && throwing(this.s, qb(this.s)) && eligible(this.s, q)) {
      const w = this.s.players[q],
        last = this.manual(q)
      // A stick release and a teammate's throw can arrive a few frames
      // apart. Finish the stride before going back to the drawn route.
      if (last && (w.ask > 0 || (w.vy > 4 && last.y > 0.4))) {
        last.expires = Math.min(last.expires, this.time + 0.22)
        return
      }
    }
    this.sticks[i] = { x, y, expires: this.time + 0.32 }
  }
  manual(i: number) {
    const stick = this.sticks[this.assigned[i]]
    return stick && stick.expires > this.time && Math.hypot(stick.x, stick.y) > 0.09 ? stick : null
  }
  pass(seat: number, target: number) {
    if (control(this.s, seat) === qb(this.s)) this.throwBall(target)
  }
  throwBall(target: number, release = false, struck = false) {
    const s = this.s,
      i = qb(s),
      away = target < 0,
      w = away ? i : i + target,
      q = s.players[i]
    if (
      this.windingUp ||
      !throwing(s, i) ||
      s.exchange ||
      !(away || eligible(s, w)) ||
      q.y > passLimit(s) ||
      q.move === 'down' ||
      q.move === 'spin'
    )
      return
    // In a closing pocket keep the ball in the QB's hand for the first
    // tenth of his motion. Once a pass is in flight it can never be stripped.
    if (!release && armContact(s, 0.1) >= 0) {
      this.windingUp = target
      animation(q, 'throw', 0.45)
      return
    }
    const stick = this.manual(i),
      seat = this.assigned[i]
    const direction = away ? null : this.manual(w)
    this.improvised = !!direction
    s.flight = away ? { ...this.away.launch(struck), away } : spiral(s, w, this.paths[w], this.index[w], direction)
    // After release this bit tells guests the height at the catch point.
    s.lob = s.flight.high
    s.passed = true
    this.target = target
    this.depth = s.flight.to.y - s.spot
    this.passX = beside(s, s.flight.to.x)
    const receiver = s.players[w]
    receiver.ask = 0
    // Calling for the pass or cutting off the line must not lock the catch buttons.
    if (receiver.move === 'idle' || receiver.move === 'cut') receiver.cool = 0
    if (!away && seat >= 0 && control(s, seat) === w) {
      this.sticks[seat] = emptyStick()
      this.rollout = stick
    }
    animation(q, 'throw', 0.45)
    this.humans()
    this.next[w] = 0
    this.reads.released(this.time, this.random, this.bracket)
  }
  press(i: number, button: Button) {
    if (this.s.unit === 'kneel' || this.s.unit === 'spike') return
    if (this.s.kick && this.s.kick.stage !== 'return') {
      if (button === 'main' || (button === 'yield' && kickOption(this.s, i) === 'Take a knee')) kickInput(this.s, i)
      return
    }
    this.act(control(this.s, i), button)
  }
  act(i: number, button: Button) {
    const s = this.s,
      p = s.players[i]
    if ((this.windingUp && i === qb(s)) || (loose(s) && button !== 'burst')) return
    if (tied(s, i)) {
      if (button === 'main') effort(s, i)
      return
    }
    if (
      p.move === 'pancake' ||
      p.move === 'toes' ||
      p.move === 'down' ||
      p.move === 'dive' ||
      p.move === 'spin' ||
      p.move === 'layout' ||
      p.move === 'slide' ||
      p.move === 'rip'
    )
      return
    if (p.move === 'engaged') {
      if (button !== 'burst') this.front.fight(i, button === 'skill')
      return
    }
    if (button === 'yield') {
      const over = yieldFor(s, i)
      if (over === 'Throw away') this.throwBall(-1)
      else if (over === 'Take a knee') this.kneel()
      else if (over) this.ground.giveUp()
      return
    }
    if (grounded(p)) {
      this.ground.wants = true
      return
    }
    if (button === 'burst') {
      if (p.rest <= 0) {
        p.boost = 0.82
        p.rest = 3.8
      }
      return
    }
    if (p.cool > 0) return
    const flight = s.flight
    if (flight?.target === i && !flight.tip && !flight.away) {
      const left = flight.duration - flight.age
      const dive = button === 'skill'
      if (left > 0.36 && left <= (dive ? diveWindow : jumpWindow)) {
        animation(p, dive ? 'setDive' : 'setJump', left - 0.32)
        return
      }
    }
    if (button === 'skill') {
      technique(s, i)
      return
    }
    const kind = actionFor(s, i)
    if (kind === 'Throw') this.throwBall(call(s).primary)
    else if (kind === 'Keep') {
      s.exchange = false
      s.passed = true
      this.next.fill(0)
      animation(p, 'give', 0.24, 0.18)
    } else if (kind === 'Call pass') {
      p.ask = 1.36
      p.cool = 0.32
    } else if (kind === 'Jump' || kind === 'Intercept') {
      if (kind === 'Jump') plantJump(p, s.flight!)
      animation(p, 'jump', 0.52, 0.82)
    } else if (kind === 'Take a knee') this.kneel()
    else if (kind === 'Block') {
      if (mayBlock(s, i)) animation(p, 'block', 0.59, 1.18)
    } else if (kind === 'Tackle') {
      lunge(s, i)
    } else this.cut[i] = juke(s, i, this.manual(i))
  }
  /** The touchback, for whoever got the ball in his own end zone and has not left it. */
  private kneel() {
    const p = this.s.players[this.s.carrier]
    this.kneeling = true
    p.vx = p.vy = 0
    animation(p, 'kneel', 0.4)
  }
  private give() {
    const s = this.s,
      i = qb(s),
      j = back(s),
      p = s.players[i],
      w = s.players[j]
    // The ball travels from hand to hand. A broken mesh leaves the quarterback holding it.
    if (distance(w, p) < 2.12) {
      s.carrier = j
      this.depth = 0
      animation(p, 'give', 0.43)
      if (w.move === 'block') {
        w.move = 'idle'
        w.cool = 0
      }
    }
    s.exchange = false
    s.passed = true
    this.humans()
    this.next.fill(0)
  }
  private broughtOut = false
  private readonly line = new LineOfScrimmage()
  private kneeling = false
  step(dt: number): Finish | null {
    const r = this.play(dt)
    const s = this.s
    if (this.kneeling) {
      this.kneeling = false
      return 'Touchback'
    }
    // A kick caught in the end zone starts the clock once it is in the field of play. No time runs on a try (4-3-2).
    if (!this.broughtOut && s.picked && s.kick && !isTry(s.unit) && !loose(s) && s.players[s.carrier].y < LENGTH) {
      this.broughtOut = true
      s.clock.running = true
    }
    this.own.follow()
    const why = this.own.rule(r)
    spotBall(s, why)
    return why
  }
  private play(dt: number): Finish | null {
    const s = this.s
    this.extra.step(s, dt)
    this.time = snapLimit(s) - s.left + this.extra.time
    this.humans()
    if (s.kick && s.kick.stage !== 'return') return kickStep(s, dt, this.bobble)
    if (s.unit === 'spike' || s.unit === 'kneel') return clockPlay(s, dt)
    if (s.exchange && this.time >= handTime(call(s))) this.give()
    for (let i = 0; i < COUNT; i++) {
      move(this, i, s.players[i], dt)
      if (this.time < 0.74 && !s.passed) jam(s, i, this.bumped)
    }
    this.front.step(this.time, dt)
    if (loose(s)) {
      const result = blockedKick(s) ? blockedScramble(s, dt) : scramble(s, dt)
      if (!loose(s)) {
        this.next.fill(0)
        this.humans()
      }
      return result
    }
    if (this.windingUp) {
      const q = s.players[qb(s)]
      const hitter = armContact(s)
      if (hitter < 0 && q.action > 0.35 && q.y <= passLimit(s) && !outOfBounds(q) && s.left > 0) return null
      const target = this.windingUp
      this.windingUp = 0
      if (q.y <= passLimit(s) && !outOfBounds(q) && s.left > 0) {
        if (hitter >= 0 && jarLoose(s, hitter, true, this.random)) return null
        this.throwBall(target, true, hitter >= 0)
        if (s.flight) return null
      }
    }
    if (s.hold) {
      const h = s.hold
      // An unowned runner or tackler gets one reaction window, on the same clock as a human.
      if (h.age < 0.19 && h.age + dt >= 0.19) {
        for (const i of [h.lead, s.carrier]) {
          if (this.assigned[i] < 0 && this.random() < 0.16 + 0.12 * ability(s, i)) effort(s, i)
        }
      }
      return struggle(s, dt)
    }
    if (s.flight) {
      jockey(s, dt)
      const prev = s.flight,
        { moment } = s
      const outcome = receive(s, dt, this.random)
      if (s.flight && s.flight !== prev) {
        this.next.fill(0)
        this.reads.all(this.time + 0.135)
        this.humans()
      }
      if (outcome === 'Incomplete' && s.flight?.away && s.flight.age >= s.flight.duration) return this.away.verdict()
      if (outcome || s.flight) return outcome
      this.next.fill(0)
      this.ground.caught(moment)
    } else if (!this.ground.dropped && !falling(s)) {
      const score = carryGoal(s, dt)
      if (score) return score
    }
    if (this.ground.dropped || falling(s)) return this.ground.step(dt, () => false)
    const c = s.players[s.carrier]
    if (!s.picked && !this.target && this.runX === undefined && c.y >= s.spot - 0.25) this.runX = beside(s, c.x)
    const passer = throwing(s, s.carrier)
    if (passer) this.away.watch()
    if (c.y > (passer ? passLimit(s) : s.spot) || (passer && this.line.returned(s))) {
      if (passer && !s.exchange) this.reads.crossed(this.time)
      s.passed = true
    }
    if (outOfBounds(c)) return inOwnEndZone(s, c.y) ? 'Safety' : 'Out of bounds'
    if (this.extra.over(s, dt)) return inOwnEndZone(s, c.y) ? 'Safety' : 'Time up'
    const carrier = s.carrier,
      down = this.ground.step(dt, () => (this.assigned[carrier] < 0 ? getsUp(s) : !!this.manual(carrier)))
    return down || this.ground.has ? down : tackle(s, this.front.escaped, this.random)
  }
}
