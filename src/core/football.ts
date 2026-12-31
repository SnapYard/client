import { boxScore, tally } from './football/stats.ts'
import { clock, lengths, packages, isKick, type Package, type Format } from './football/match.ts'
import { receiving, tee, meter, aim, launch } from './football/kicking.ts'
import {
  coach,
  delay,
  lineUp,
  spend,
  tick,
  chooseUnit,
  hurry,
  stopClock,
  snapClock,
  startClock,
} from './football/clock.ts'
import { LEVELS, type Level } from './levels.ts'
import { beginDrive, nextDown, whistle } from './football/drives.ts'
import {
  empty,
  runner,
  seat,
  side,
  solo,
  slot,
  job,
  control,
  assigned,
  pos,
  qb,
  shared,
  snapLimit,
  SIZE,
  COUNT,
  captain,
  type FootballSpec,
  type Button,
} from './football/field.ts'
import { align, defaults, call, options } from './football/plays.ts'
import { book } from './football/book.ts'
import { Scouting } from './football/scouting.ts'
import { Snap } from './football/snap.ts'
import { keepDefenders, rotate } from './football/switch.ts'

export type Request =
  | { do: 'position'; seat: number }
  | { do: 'role'; snap: number; unit: 'attack' | 'defend'; role: number }
  | { do: 'difficulty'; level: Level }
  | { do: 'kickoff' }
  | { do: 'format'; seconds: Format }
  | { do: 'team'; snap: number; unit: Package }
  | { do: 'return'; snap: number; lane: number }
  | { do: 'aim'; snap: number; by: number }
  | { do: 'kick'; snap: number; phase: 'power' | 'accuracy'; elapsed: number }
  | { do: 'timeout' | 'hurry'; snap: number }
  | { do: 'call'; snap: number; play: number; flip?: boolean }
  | { do: 'adjust'; snap: number; choice: number }
  | { do: 'lock'; snap: number }
  | { do: 'steer'; snap: number; x: number; y: number }
  | { do: 'action'; snap: number; button: Button }
  | { do: 'switch'; snap: number }
  | { do: 'pass'; snap: number; target: number }
  | { do: 'huddle'; snap: number }

export type FootballAct = { do: 'football'; request: Request }
const choice = (n: number, count = 4) => Number.isInteger(n) && n >= 0 && n < count
const BUTTONS: readonly Button[] = ['main', 'burst', 'skill', 'yield']
const deny = 'That play is no longer available'

/** The host owns the match. Four stable room seats choose assignments among twenty-two shirts. */
export class Football {
  readonly spec: FootballSpec
  field = empty()
  stats = boxScore()
  /** Optional local film recorder. It sees only resolved positions. */
  observe?: (s: Readonly<ReturnType<typeof empty>>) => void
  private staff = new Scouting()
  private pace = 1
  private readyAt = 0
  /** Each side's last call on defense and on offense, as its human captain left it. */
  private called: { play: number; wing: number }[][] = [[], []]
  private play: Snap | null = null
  private readonly random: () => number
  readonly newPlayers = new Set<number>()
  constructor(spec: FootballSpec, random = Math.random) {
    this.spec = spec
    this.field.clock = clock(spec.quarter)
    this.random = random
  }
  join(id: number) {
    const s = this.field
    if (slot(s, id) >= 0 || !choice(id)) return
    const places = s.seats.flatMap((p, i) => (p.owner < 0 ? [i] : []))
    const i = places.find(n => solo(s, n)) ?? places[0]
    if (i === undefined) return
    s.seats[i].owner = id
    s.seats[i].focus = -1
    if (!solo(s, i) && control(s, i) === control(s, i ^ 1)) s.seats[i].focus = pos(assigned(s, i ^ 1))
    if (s.phase !== 'lobby') {
      this.newPlayers.add(id)
      if (s.phase === 'huddle') s.left = this.spec.huddle
    }
    this.balance(i)
  }
  leave(id: number) {
    const s = this.field,
      i = slot(s, id)
    if (i < 0 || id === 0) return
    this.newPlayers.delete(id)
    this.trades(i)
    this.play?.release(i)
    const mate = s.seats[i ^ 1],
      assignment = job(s, i ^ 1)
    const { ready, change } = mate
    s.seats[i].owner = -1
    s.seats[i].focus = -1
    s.seats[i].ready = true
    this.balance(i)
    // A partner disconnecting should not cancel a locked call. Ask again
    // only when the remaining player has to step in at quarterback.
    if (s.phase === 'huddle' && mate.owner >= 0 && assignment === job(s, i ^ 1)) {
      mate.ready = ready
      mate.change = change
      align(s)
    }
    this.check()
  }
  private trades(a: number, b = -1) {
    for (const [i, p] of this.field.seats.entries()) {
      if (i === a || i === b || p.trade === a || p.trade === b) p.trade = -1
      if (side(i) === side(a) || side(i) === side(b)) p.swap = -1
    }
  }
  private balance(i: number) {
    const s = this.field
    // Never change a human's jersey under a live ball.
    if (s.phase !== 'huddle' && s.phase !== 'lobby') return
    const a = s.seats[i],
      b = s.seats[i ^ 1]
    if (b.owner < 0 || a.owner < 0) {
      const human = b.owner < 0 ? a : b,
        bot = human === a ? b : a
      human.attack = 0
      bot.attack = 1
      bot.defend = human.defend === 5 ? 7 : 5
    }
    for (const p of [a, b]) {
      p.ready = p.owner < 0
      p.change = 0
      p.focus = -1
      p.swap = -1
    }
    if (s.phase === 'huddle') align(s)
  }
  private position(i: number, to: number) {
    const s = this.field,
      a = s.seats[i],
      lobby = s.phase === 'lobby'
    if (!choice(to) || (!lobby && (s.phase !== 'huddle' || a.ready || !this.newPlayers.has(a.owner)))) return deny
    const b = s.seats[to]
    if (i === to || a.trade === to) {
      a.trade = -1
      return ''
    }
    if (b.owner >= 0) {
      if (!lobby) return 'Pick a bot’s place'
      if (b.trade !== i) {
        a.trade = to
        return ''
      }
    }
    this.trades(i, to)
    const id = a.owner
    a.owner = b.owner
    b.owner = id
    this.balance(i)
    if (side(i) !== side(to)) this.balance(to)
    return ''
  }
  private choose(i: number, r: Extract<Request, { do: 'role' }>) {
    const s = this.field,
      a = s.seats[i],
      b = s.seats[i ^ 1]
    const unit = r.unit
    if (
      (s.phase !== 'lobby' && s.phase !== 'huddle') ||
      !choice(r.role, SIZE) ||
      (unit !== 'attack' && unit !== 'defend')
    )
      return deny
    if (s.phase === 'huddle' && (side(i) === s.offense) !== (unit === 'attack')) return deny
    if (unit === 'attack' && solo(s, i) && r.role !== 0) return 'Solo offense starts at quarterback'
    if (r.role === a[unit]) {
      a.swap = -1
      return ''
    }
    if (r.role === b[unit]) {
      const swap = unit === 'attack' ? 0 : 1
      if (b.owner >= 0 && b.swap !== swap) {
        a.swap = a.swap === swap ? -1 : swap
        return ''
      }
      b[unit] = a[unit]
      b.change = 0
    }
    a[unit] = r.role
    a.change = 0
    a.swap = b.swap = -1
    a.ready = false
    if (s.phase === 'huddle') align(s)
    return ''
  }
  end() {
    const s = this.field
    this.stats = boxScore()
    this.field = {
      ...empty(),
      clock: clock(s.clock.size),
      snap: s.snap + 1,
      level: s.level,
      seats: s.seats.map((p, i) => ({ ...seat(i, p.owner), attack: p.attack, defend: p.defend })),
    }
    this.balance(0)
    this.balance(2)
    this.play = null
    this.newPlayers.clear()
    this.staff = new Scouting()
    this.called = [[], []]
    this.observe?.(this.field)
  }
  private kickoff() {
    const { phase, first, clock } = this.field,
      host = side(slot(this.field, 0))
    // Chance decides who receives in a timed game. Quick Play starts with the host and takes turns.
    const starter = clock.size ? (this.random() < 0.5 ? 1 - host : host) : phase === 'over' ? 1 - first : host
    this.end()
    this.field.first = starter
    if (this.field.clock.size) startClock(this.field)
    else beginDrive(this.field, this.spec)
    this.huddle()
  }
  private huddle() {
    const s = this.field
    this.play = null
    s.phase = 'huddle'
    s.snap++
    const quick = s.clock.hurry
    this.readyAt = 0
    s.left = quick ? Math.min(this.spec.huddle, 5) : this.spec.huddle
    s.kick = null
    s.lane = 0
    if (s.clock.size) {
      // A crosswind changes gradually. It reverses when a team changes ends.
      const direction = (s.offense === 0 ? 1 : -1) * ((s.clock.period + (s.clock.rounds ?? 1)) % 2 ? -1 : 1)
      s.wind = direction * Math.round(9 * Math.sin(0.149 * s.snap + 0.52) + 4 * Math.sin(0.547 * s.snap))
    }
    s.result = s.flight = s.moment = null
    s.lob = false
    s.gain = 0
    s.fumble = s.hold = s.catch = s.mark = s.aside = null
    s.tipper = -1
    s.fend = -1
    s.tuck = 1
    s.ended = s.passed = s.picked = s.exchange = false
    s.players = Array.from({ length: COUNT }, runner)
    const play = s.calls[s.offense],
      wing = s.wing[s.offense]
    defaults(s, n => Math.floor(this.random() * n))
    this.staff.adjust(s, this.random)
    coach(s, this.random)
    if (quick) {
      s.calls[s.offense] = play
      s.wing[s.offense] = wing
    }
    // A captain finds the call they made last in this role. A first drive opens
    // on a simple, readable play. Bot calls stay private.
    for (const t of [0, 1]) {
      if (captain(s, t) < 0) continue
      const last = this.called[t][Number(t === s.offense)]
      if (last) {
        s.calls[t] = last.play
        s.wing[t] = last.wing
      } else if (s.drive === 0 && s.down === 1 && s.spot === 25) {
        s.calls[t] = 0
        s.wing[t] = 1
      }
    }
    s.carrier = qb(s)
    this.balance(0)
    this.balance(2)
    if (quick) {
      for (const [i, p] of s.seats.entries()) if (side(i) === s.offense) p.ready = true
      this.check()
    }
  }
  private keep(t: number) {
    const s = this.field
    if (captain(s, t) >= 0 && !isKick(s.unit) && s.unit !== 'spike' && s.unit !== 'kneel')
      this.called[t][Number(t === s.offense)] = { play: s.calls[t], wing: s.wing[t] }
  }
  private check() {
    const s = this.field
    if (s.phase !== 'huddle') return
    if (s.seats.some(p => !p.ready)) {
      const lead = captain(s, s.offense)
      if (s.clock.size && lead >= 0 && s.seats[lead].ready && s.seats[lead ^ 1].ready) {
        if (!this.readyAt) this.readyAt = s.left
        s.left = Math.min(s.left, 7)
      } else this.readyAt = 0
      return
    }
    this.newPlayers.clear()
    for (const p of s.seats) p.swap = -1
    for (const t of [0, 1]) this.keep(t)
    const remaining = this.readyAt || s.left
    s.phase = 'set'
    this.pace = 1
    if (spend(s)) {
      const use = Math.max(0.4, Math.min(s.clock.time + 0.05, remaining - 0.4))
      s.left = Math.min(use, 2.96)
      this.pace = use / s.left
    } else {
      s.left = s.unit === 'spike' ? 0.39 : s.clock.hurry ? 0.88 : s.clock.running && s.clock.time <= 10 ? 0.73 : 1.8
      this.pace = 1 + lineUp(s, remaining) / s.left
    }
    s.exchange = !isKick(s.unit) && s.unit !== 'kneel' && s.unit !== 'spike' && !!call(s).run
    if (isKick(s.unit)) tee(s)
    align(s)
    this.play = new Snap(s, this.random, this.staff.bracket(s))
  }
  private pick(i: number, r: Extract<Request, { do: 'call' | 'adjust' }>) {
    const s = this.field,
      t = side(i),
      off = t === s.offense,
      a = s.seats[i]
    if (r.do === 'call') {
      if (captain(s, t) !== i) return 'Your teammate is calling the play'
      if (!choice(r.play, book(off).length) || (r.flip !== undefined && typeof r.flip !== 'boolean')) return deny
      if (r.flip) s.wing[t] *= -1
      s.calls[t] = r.play
      this.keep(t)
      const partner = s.seats[i ^ 1]
      // A called handoff must have a back. Do not keep a conflicting route.
      if (off && call(s).run) for (const p of [a, partner]) if (p.attack === 5) p.change = 0
    } else {
      if (!choice(r.choice, options(off, job(s, i)).length) || (off && job(s, i) === 5 && call(s).run)) return deny
      a.change = r.choice
    }
    a.ready = false
    align(s)
    return ''
  }
  ask(id: number, r: Request): string {
    const s = this.field,
      i = slot(s, id)
    if (!choice(id) || i < 0 || !r || typeof r !== 'object') return deny
    if (r.do === 'format' && s.phase === 'lobby' && id === 0 && lengths.includes(r.seconds)) {
      s.clock = clock(r.seconds)
      return ''
    }
    if (r.do === 'position') return this.position(i, r.seat)
    if (r.do === 'difficulty' && s.phase === 'lobby' && id === 0 && LEVELS.includes(r.level)) {
      s.level = r.level
      return ''
    }
    if (r.do === 'kickoff' && id === 0 && (s.phase === 'lobby' || s.phase === 'over')) {
      this.kickoff()
      return ''
    }
    if (!('snap' in r)) return deny
    if (r.snap === s.snap) {
      if (r.do === 'timeout') {
        if (!stopClock(s, i)) return deny
        if (s.phase === 'huddle' || s.phase === 'set') this.regroup()
        return ''
      }
      if (r.do === 'hurry') return hurry(s, i) ? '' : deny
      if (r.do === 'aim') return (r.by === -1 || r.by === 1) && aim(s, i, r.by) ? '' : deny
      if (r.do === 'kick') {
        if (!meter(s, i, r.phase, r.elapsed)) return deny
        if (!s.left) this.start()
        return ''
      }
    }
    if (r.do === 'switch' && s.phase === 'huddle') {
      if (r.snap === s.snap && side(i) !== s.offense) {
        rotate(s, i)
        align(s)
      }
      return ''
    }
    if (r.do === 'switch' || r.do === 'steer' || r.do === 'action' || r.do === 'pass') {
      if (r.snap !== s.snap || !this.play || !(s.phase === 'set' || s.phase === 'live')) return ''
      if (r.do === 'switch') this.play.switchPlayer(i)
      else if (r.do === 'steer') {
        if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || Math.abs(r.x) > 1 || Math.abs(r.y) > 1) return deny
        this.play.steer(i, r.x, r.y)
      } else if (s.phase === 'live') {
        if (r.do === 'pass') {
          if (!Number.isInteger(r.target) || !choice(r.target - 1, 5)) return deny
          this.play.pass(i, r.target)
        } else {
          if (!BUTTONS.includes(r.button)) return deny
          this.play.press(i, r.button)
        }
      }
      return ''
    }
    if (r.snap !== s.snap) return deny
    if (r.do === 'role') return this.choose(i, r)
    if (s.phase === 'dead' && r.do === 'huddle' && id === 0 && !shared(s)) {
      this.advance()
      return ''
    }
    if (s.phase !== 'huddle') return deny
    if (r.do === 'team') {
      if (captain(s, s.offense) !== i || !packages.includes(r.unit) || !chooseUnit(s, r.unit)) return deny
      align(s)
      return ''
    }
    if (r.do === 'return') {
      // Looked at before it is added to: null and true make a number then, and a list deep inside others runs out of stack.
      if (!Number.isInteger(r.lane) || !choice(r.lane + 1, s.unit === 'punt' ? 4 : 3)) return deny
      if (captain(s, 1 - s.offense) !== i || !receiving(s)) return deny
      s.lane = r.lane
      s.seats[i].ready = false
      align(s)
      return ''
    }
    if (r.do === 'call' || r.do === 'adjust') {
      if (isKick(s.unit) || s.unit === 'spike' || s.unit === 'kneel') return deny
      return this.pick(i, r)
    }
    if (r.do === 'lock') {
      const a = s.seats[i]
      a.ready = !a.ready
      a.swap = -1
      this.check()
      return ''
    }
    return deny
  }
  private regroup() {
    const s = this.field
    this.readyAt = 0
    s.phase = 'huddle'
    s.snap++
    s.left = this.spec.huddle
    s.kick = null
    s.exchange = false
    s.clock.hurry = false
    if (s.unit === 'spike') s.unit = 'regular'
    for (const p of s.seats) {
      p.ready = p.owner < 0
      p.focus = -1
    }
    this.play = null
    align(s)
  }
  private start() {
    const s = this.field
    if (s.kick) launch(s, this.random)
    s.phase = 'live'
    s.left = snapLimit(s)
    snapClock(s)
  }
  private advance() {
    this.play = null
    if (!this.field.kick) keepDefenders(this.field)
    if (nextDown(this.field, this.spec, () => Number(this.random() < 0.5))) this.huddle()
  }
  step(dt: number) {
    const s = this.field
    if (s.phase === 'lobby' || s.phase === 'over' || (s.phase === 'huddle' && !shared(s) && !s.clock.size)) return
    if (s.phase === 'live') dt *= 0.85
    if (tick(s, dt, this.pace)) {
      if (s.phase === 'dead') this.play = null
      else this.regroup()
      return
    }
    if (s.phase === 'set' && s.kick) s.kick.elapsed += dt
    s.left = Math.max(0, s.left - dt)
    if (s.phase === 'live') {
      const why = this.play!.step(dt)
      if (why) {
        whistle(s, this.spec, why)
        const { target, depth, passX, runX, pancakes } = this.play!
        tally(this.stats, s, why, target, pancakes)
        if (!s.kick && target >= 0 && (s.unit === 'regular' || s.unit === 'two'))
          this.staff.record(s, target, depth, passX, runX)
      }
      this.observe?.(s)
    } else if (s.left <= 0) {
      if (s.phase === 'huddle') {
        if (delay(s)) {
          // The ten seconds a late delay costs can end the half.
          if (s.result) return
          this.regroup()
          s.left = Math.min(10, this.spec.huddle)
          return
        }
        for (const p of s.seats) p.ready = true
        this.check()
      } else if (s.phase === 'set') this.start()
      else this.advance()
    }
  }
}
