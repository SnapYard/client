import { clock, type Clock, type Package, type Format, type Kick } from './match.ts'
import type { Level } from '../levels.ts'

export interface FootballSpec {
  /** Possessions on each side before overtime. */
  drives: number
  quarter?: Format
  /** Seconds available to call a play when playing together. */
  huddle: number
}

// The simulation speaks yards. The origin is the center of the offense's own goal line.
// Y grows toward the far end zone. Only drawing converts these coordinates to meters.
export const LENGTH = 100,
  END = 10,
  SIDE = 80 / 3,
  START = 25,
  GAIN = 10,
  LIMIT = 15
export const TEAMS = ['Tides', 'Sparks'] as const
export const BOTS = ['Finn', 'Jet', 'Ruby', 'Dash']

export const SIZE = 11,
  COUNT = SIZE * 2
export const targets = [1, 2, 3, 4, 5] as const
/** Seat numbers are stable across drives. Shirt numbers describe one down. */
export interface Seat {
  owner: number
  trade: number
  ready: boolean
  attack: number
  defend: number
  /** Ask a teammate to trade offense (0) or defense (1). */
  swap: number
  /** A personal change to this team's call. */
  change: number
  /** Control override relative to the team. Defense keeps it at the next huddle. */
  focus: number
}
export function seat(index: number, owner = -1): Seat {
  return {
    owner,
    trade: -1,
    ready: owner < 0,
    attack: index % 2,
    defend: index % 2 ? 7 : 5,
    swap: -1,
    change: 0,
    focus: -1,
  }
}
export const EVENTS = [
  'Tackle',
  'First down',
  'Touchdown',
  'Incomplete',
  'Sack',
  'Interception',
  'Safety',
  'Out of bounds',
  'Turnover on downs',
  'Time up',
  'Pick six',
  'Field goal',
  'Extra point',
  'Wide left',
  'Wide right',
  'Short',
  'Off the post',
  'Blocked kick',
  'Kick return',
  'Punt return',
  'Return TD',
  'Touchback',
  'Fair catch',
  'Punt out',
  'Kick out of bounds',
  'Downed punt',
  'Onside recovered',
  'Kick secured',
  'Two points',
  'Try failed',
  'Defensive two',
  'Spike',
  'Kneel',
  'End of quarter',
  'Halftime',
  'End of regulation',
  'Delay of game',
  'Fumble lost',
  'Fumble TD',
  'Intentional grounding',
  'Slide',
  'Down',
] as const
export type Finish = (typeof EVENTS)[number]
export type Phase = 'lobby' | 'huddle' | 'set' | 'live' | 'dead' | 'over'
export type Pair = [number, number]
export interface Point {
  x: number
  y: number
}
export interface Runner extends Point {
  vx: number
  vy: number
  /** Dash and action timers. */
  boost: number
  rest: number
  move: Move
  action: number
  cool: number
  /** The opposing shirt under the hands of a blocker or tackler. */
  link: number
  /** Hand up asking for the pass. */
  ask: number
}
export const MOVES = [
  'idle',
  'juke',
  'dive',
  'jump',
  'block',
  'throw',
  'down',
  'spin',
  'engaged',
  'shed',
  'give',
  'layout',
  'swat',
  'power',
  'through',
  'press',
  'swim',
  'rip',
  'punch',
  'cut',
  'fill',
  'reach',
  'high',
  'wrap',
  'churn',
  'stumble',
  'pancake',
  'toes',
  'pin',
  'snag',
  'kick',
  'holder',
  'signal',
  'kneel',
  'spike',
  'setJump',
  'setDive',
  'slide',
  'grounded',
  'rise',
  'tag',
] as const
export type Move = (typeof MOVES)[number]
export type Button = 'main' | 'burst' | 'skill' | 'yield'
export interface Flight {
  high: boolean
  target: number
  from: Point
  to: Point
  age: number
  duration: number
  loft: number
  /** Thrown away: it sails over the sideline and nobody is meant to catch it. */
  away?: boolean
  /** A deflection has a second, lower arc to the turf. */
  tip?: { by: number; height: number }
}
export const HOLDS = ['pads', 'ankles', 'drag', 'hit', 'sack'] as const
export interface Hold {
  kind: (typeof HOLDS)[number]
  lead: number
  second: number
  third: number
  age: number
  span: number
  /** Best legal forward progress, in field coordinates. */
  mark: number
  drive: boolean
  finish: boolean
}
/** The scramble lasts until a shirt wins the ball or it goes out.
 * Keep the origin and the pickup for the whistle, box score and film. */
export interface Fumble extends Point {
  by: number
  hit: number
  stripSack: boolean
  spot: number
  /** Where across the field it was lost. Only the host needs it. */
  side?: number
  /** -1 while loose, -2 out of play, otherwise the recovering shirt. */
  won: number
  age: number
  h: number
  vx: number
  vy: number
  vz: number
}
export interface Reception {
  who: number
  opponent: number
  yard: number
  time: number
  hands: number
  sideline: boolean
}
export const HIGHLIGHTS = [
  'Onside recovery',
  'Kick return',
  'Return TD',
  'Long field goal',
  'Field goal',
  'Extra point',
  'Punt',
  'Kickoff',
  'Blocked kick',
  'High point',
  'Diving catch',
  'Interception',
  'Breakaway',
  'Stiff arm',
  'Swim & sack',
  'Sack',
  'Pass breakup',
  'Touchdown',
  'Pick six',
  'Big gain',
  'Toe tap',
  'Fourth-down stop',
  'One-handed catch',
  'First down',
  'Completion',
  'Pass attempt',
  'Run',
  'Stop',
  'Second effort',
  'Gang tackle',
  'Big hit',
  'Pancake',
  'Tipped catch',
  'Contested catch',
  'Fumble',
] as const
export type Highlight = (typeof HIGHLIGHTS)[number]
export interface Moment {
  kind: Highlight
  star: number
  other: number
  at: number
}
export interface Field {
  clock: Clock
  unit: Package
  kick: Kick | null
  /** -1, 0 and 1 are the return lanes. 2 brings the house to block a punt. */
  lane: number
  wind: number

  moment: Moment | null
  lob: boolean
  phase: Phase
  level: Level
  /** Never re-use input meant for an earlier play. */
  snap: number
  left: number
  first: number
  offense: number
  drive: number
  points: Pair
  yards: Pair
  seats: Seat[]
  calls: Pair
  wing: Pair
  /** Back approaching the quarterback for an optional give. */
  exchange: boolean
  down: number
  spot: number
  line: number
  /** Where between the inbounds lines the ball is put down, in yards from the middle of the field. */
  hash: number
  players: Runner[]
  carrier: number
  /** Opponent being warded off, and the hand protecting the ball in the runner's frame. */
  hold: Hold | null
  fumble: Fumble | null
  catch: Reception | null
  tipper: number
  fend: number
  tuck: number
  flight: Flight | null
  /** Only one forward pass, and only before the snap line has been crossed. */
  passed: boolean
  picked: boolean
  /** Whoever has the ball has had it outside his own end zone, so a knee there is no touchback any more. It is false too for
   * whoever got it in the field and has only been carried in there by momentum. */
  out: boolean
  /** Where the rules put the ball when that is not where the play ended. The host alone needs it, until it has scored the play. */
  mark: number | null
  /** Where across the field the play ended, once it has. Until then, the place that goes with a spot the rules have chosen. Only the host needs it. */
  aside: number | null
  /** One result for the entire whistle, including the statistics shown at full time. */
  result: Finish | null
  gain: number
  ended: boolean
  next: number
  tiebreak: Pair
}
/** Never use an index into the four room seats to address one of the 22 bodies. */
export const side = (seat: number) => seat >> 1
export const team = (shirt: number) => Math.floor(shirt / SIZE)
export const pos = (shirt: number) => shirt % SIZE
export const receiverPace = (i: number) => (pos(i) === 3 ? 8.55 : 9.28)
export const base = (t: number) => SIZE * t
export const qb = (s: Field) => base(s.offense)
export const back = (s: Field) => qb(s) + 5
export const eligible = (s: Field, n: number) => team(n) === s.offense && pos(n) > 0 && pos(n) <= 5
export const lineman = (s: Field, n: number) => (team(n) === s.offense ? pos(n) >= 6 : pos(n) < 4)
export const slot = (s: Field, id: number) => s.seats.findIndex(p => p.owner === id)
export const solo = (s: Field, i: number) => s.seats[i ^ 1].owner < 0
export const job = (s: Field, i: number) => (side(i) === s.offense ? s.seats[i].attack : s.seats[i].defend)
export const assigned = (s: Field, i: number) => base(side(i)) + job(s, i)
export function ownerSeat(s: Field, n: number) {
  const first = 2 * team(n)
  for (let i = first; i < first + 2; i++) if (s.seats[i].owner >= 0 && assigned(s, i) === n) return i
  return -1
}
/** A human QB owns the offensive call. Otherwise the first human on that side calls it. */
export function captain(s: Field, t: number) {
  const first = 2 * t
  if (s.seats[first].owner < 0) return s.seats[first + 1].owner >= 0 ? first + 1 : -1
  if (t === s.offense && s.seats[first + 1].owner >= 0 && s.seats[first + 1].attack === 0) return first + 1
  return first
}
export const overtime = (s: Field, spec: FootballSpec) =>
  s.clock.size ? s.clock.period === 5 : s.drive >= spec.drives * 2
export const loose = (s: Field) => (s.fumble?.won === -1 ? s.fumble : null)
export const touchdown = (s: Field) =>
  s.result === 'Touchdown' || s.result === 'Pick six' || s.result === 'Return TD' || s.result === 'Fumble TD'
export const snapLimit = (s: Field) => (s.kick ? 22 : LIMIT)
/** Two stand in the landing zone on a kickoff, and the ball goes to the one on its side. */
export function returner(s: Field) {
  const k = s.kick
  const left = s.unit === 'kickoff' && !!k?.range && k.drift + k.wind * 0.042 * k.hang ** 2 < 0
  return base(1 - s.offense) + (left ? 9 : 10)
}
const behind = (s: Field, y: number) => (s.picked ? y >= LENGTH : y <= 0)
/** With the ball in his own end zone, a returner who has yet to leave it can still take a knee. So can whoever took the ball
 * away in there. */
export function mayKneel(s: Field) {
  if (s.hold || s.out || !behind(s, s.players[s.carrier].y)) return false
  const y = takenAt(s)
  return y !== null && behind(s, y) && (s.unit === 'kickoff' || !s.kick || !!s.fumble)
}
/** The yard where the man with the ball took it away from the other side or caught its kick. */
export function takenAt(s: Field) {
  const f = s.fumble
  if (f) return f.won === s.carrier && team(f.by) !== team(f.won) ? f.y : null
  if (!s.picked) return null
  if (s.kick) return s.kick.stage === 'return' ? s.kick.caught : null
  return s.catch && s.catch.yard
}
/** Whether only momentum has carried whoever took the ball away into his own end zone, so that going down there is no safety. */
export function carriedIn(s: Field) {
  if (s.hold || s.out || !behind(s, s.players[s.carrier].y)) return false
  const y = takenAt(s)
  return y !== null && !behind(s, y)
}
/** How far behind the line a place kick is held. */
export const holdDepth = (s: Field) => (s.unit === 'point' ? 8 : 7)
export const goalLength = (s: Field) => LENGTH + END - s.spot + holdDepth(s)
export const winner = (s: Field) =>
  (s.points[0] === s.points[1] ? s.tiebreak[0] > s.tiebreak[1] : s.points[0] > s.points[1]) ? 0 : 1
export const shared = (s: Field) => s.seats.filter(p => p.owner >= 0).length > 1
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const at = (x: number, y: number) => ({ x, y })
export function runner(): Runner {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    boost: 0,
    rest: 0,
    move: 'idle',
    action: 0,
    cool: 0,
    link: -1,
    ask: 0,
  }
}
export function empty(): Field {
  return {
    phase: 'lobby',
    clock: clock(),
    unit: 'regular',
    kick: null,
    lane: 0,
    wind: 0,
    moment: null,
    lob: false,
    level: 'medium',
    snap: 0,
    left: 0,
    first: 0,
    offense: 0,
    drive: 0,
    points: [0, 0],
    yards: [0, 0],
    seats: [seat(0, 0), seat(1), seat(2), seat(3)],
    calls: [0, 0],
    exchange: false,
    wing: [1, 1],
    down: 1,
    spot: START,
    line: START + GAIN,
    hash: 0,
    players: Array.from({ length: COUNT }, runner),
    carrier: 0,
    hold: null,
    fumble: null,
    catch: null,
    tipper: -1,
    fend: -1,
    tuck: 1,
    flight: null,
    passed: false,
    picked: false,
    out: false,
    mark: null,
    aside: null,
    result: null,
    gain: 0,
    ended: false,
    next: START,
    tiebreak: [0, 0],
  }
}
// Include the last stride before takeoff. Waiting to show the cue until
// the player must already be airborne leaves little time to react online.
export const jumpWindow = 0.58
export const diveWindow = 0.64
const available = (p: Runner) => p.cool <= 0 && (p.move === 'idle' || p.move === 'cut')
export function jumpNow(s: Field, i: number) {
  const f = s.flight,
    p = s.players[i]
  if (!f || !available(p) || (i !== f.target && team(i) === s.offense)) return false
  const time = f.duration - f.age
  if (time < 0.065) return false
  if (i === f.target) return !f.tip && !f.away && time <= jumpWindow && distance(p, f.to) < time * 12.1 + 2.2
  return time <= (f.high ? 0.4 : 0.36) && distance(p, f.to) < 4.1
}
export function diveNow(s: Field, i: number) {
  const f = s.flight
  if (f?.target !== i || f.high || f.away) return false
  const p = s.players[i],
    time = f.duration - f.age
  if (time > (f.tip ? 0.36 : diveWindow) || time < 0.065 || !available(p)) return false
  // Cue a layout only for a ball ahead of the receiver's normal stride.
  // A cut, a burst or a ball behind him can fool a constant-velocity guess.
  const gap = distance(f.to, p)
  const speed = ((f.to.x - p.x) * p.vx + (f.to.y - p.y) * p.vy) / Math.max(0.1, gap)
  const lag = Math.min(time, 0.08)
  const run = receiverPace(i) * (time - lag + 0.3 * Math.max(0, Math.min(p.boost, time) - lag)) + speed * lag
  return (
    gap > Math.max(0, run) + 1.1 && gap < Math.min(time, 0.34) * 13.3 + Math.max(0, time - 0.34) * receiverPace(i) + 2.7
  )
}
export function ball(f: Flight) {
  const t = clamp(f.age / f.duration, 0, 1)
  const end = f.tip ? 0 : f.away ? 0.2 : f.high ? 2.66 : 1.27
  const start = f.tip?.height ?? 1.61
  return {
    x: f.from.x + (f.to.x - f.from.x) * t,
    y: f.from.y + (f.to.y - f.from.y) * t,
    h: start + t * (end - start) + 4 * f.loft * t * (1 - t),
  }
}
/** Keep a human's chosen role. Only follow a throw, handoff or pick when a bot would get the ball. */
export function control(s: Field, i: number) {
  if (s.phase === 'lobby' || s.phase === 'huddle' || s.phase === 'over') return assigned(s, i)
  const selected = (id: number) => (s.seats[id].focus < 0 ? assigned(s, id) : base(side(id)) + s.seats[id].focus)
  const n = selected(i),
    carrier = s.flight?.target ?? s.carrier
  if (loose(s)) return n
  if (s.kick && !s.fumble && side(i) !== s.offense && (s.unit === 'punt' || s.unit === 'kickoff')) {
    const primary = captain(s, 1 - s.offense)
    if (i === primary) return returner(s)
    return n === returner(s) ? assigned(s, primary) : n
  }
  if (team(carrier) !== side(i) || carrier === n || (!solo(s, i) && selected(i ^ 1) === carrier)) return n
  if (s.picked || s.fumble) return captain(s, side(i)) === i ? carrier : n
  return n === qb(s) ? carrier : n
}
export const throwing = (s: Field, i: number) =>
  !s.kick &&
  (s.unit === 'regular' || s.unit === 'two') &&
  !s.hold &&
  s.carrier === i &&
  !s.passed &&
  !s.flight &&
  i === qb(s)
export function actionFor(s: Field, i: number) {
  const p = s.players[i],
    foe = team(i) !== team(s.carrier)
  if (loose(s)) return 'Recover'
  if (s.hold && s.carrier === i) return 'Push'
  if (p.move === 'wrap') return 'Finish'
  if (p.move === 'engaged') return foe ? 'Shed' : 'Drive'
  const mine = s.flight?.target === i && !s.flight.away
  if (s.flight) return foe ? 'Intercept' : mine ? 'Jump' : 'Block'
  if (s.carrier === i) return throwing(s, i) ? (s.exchange ? 'Keep' : 'Throw') : mayKneel(s) ? 'Take a knee' : 'Juke'
  if (foe) return 'Tackle'
  if (eligible(s, i) && !s.passed && !s.exchange) return 'Call pass'
  return 'Block'
}
export function skillFor(s: Field, i: number) {
  const p = s.players[i],
    foe = team(i) !== team(s.carrier),
    n = pos(i)
  if (loose(s) || (s.hold && (s.carrier === i || p.move === 'wrap'))) return ''
  if (p.move === 'engaged') return foe ? 'Swim' : 'Seal'
  if (s.flight) return foe ? 'Swat' : s.flight.target === i && !s.flight.away ? 'Dive' : ''
  if (s.carrier === i)
    return throwing(s, i) ? (s.exchange ? '' : 'Lob') : i === back(s) || i === qb(s) + 3 ? 'Truck' : 'Stiff arm'
  if (foe) {
    if (s.passed) return 'Hard tackle'
    if (n <= 3) return 'Swim'
    if (n <= 6) return 'Fill gap'
    if (n === 7 || n === 10) return 'Press'
    return 'Break'
  }
  if (lineman(s, i)) return 'Seal'
  if (eligible(s, i) && !s.exchange && !s.passed) return 'Release'
  return ''
}
