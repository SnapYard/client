import { summaryTime, statSheet, readSheet } from './football-stats.ts'
import { timekeeper, readClock } from './football-clock.ts'
import type { Football } from '../core/football.ts'
import { book } from '../core/football/book.ts'
import {
  control,
  COUNT,
  empty,
  EVENTS,
  MOVES,
  HIGHLIGHTS,
  HOLDS,
  type Field,
  SIZE,
  slot,
  side,
  team,
  eligible,
  qb,
  clamp,
  type Phase,
} from '../core/football/field.ts'
import { INBOUNDS } from '../core/football/hash.ts'
import { separate } from '../core/football/builds.ts'
import { preview } from '../core/football/view.ts'
import { LEVELS } from '../core/levels.ts'
const PHASES: Phase[] = ['lobby', 'huddle', 'set', 'live', 'dead', 'over']
export interface Board {
  stats: number[]
  clock: number[]
  game: number[]
  seats: number[][]
  shirts: number[][]
  play: number[]
  pass: number[]
}
const pack = (n: number) => Math.round(n * 100)
const unpack = (n: number) => n / 100
/** Four room seats, 22 field locations. Send the opposing team's play number
 * only after the down. The alignment becomes visible when the team lines up. */
export function board(game: Football, id: number): Board {
  const t = side(slot(game.field, id)),
    s = preview(game.field, t),
    f = s.flight
  const visible = (n: number) => n === t || s.phase === 'dead' || s.phase === 'over'
  return {
    stats: summaryTime(s.phase) ? statSheet(game.stats) : [],
    clock: timekeeper(s),
    game: [
      PHASES.indexOf(s.phase),
      LEVELS.indexOf(s.level),
      s.snap,
      pack(s.left),
      s.first,
      s.offense,
      s.drive,
      ...s.points,
      ...s.yards,
      ...s.calls.map((n, j) => (visible(j) ? n : -1)),
      ...s.wing,
      s.down,
      s.spot,
      s.line,
      s.carrier,
      +s.passed,
      +s.picked,
      s.result ? EVENTS.indexOf(s.result) : -1,
      s.gain,
      +s.ended,
      s.next,
      ...s.tiebreak,
      +game.newPlayers.has(id),
      +s.exchange,
      +(s.lob && (visible(s.offense) || !!f)),
      s.moment ? HIGHLIGHTS.indexOf(s.moment.kind) : -1,
      s.moment?.star ?? -1,
      s.moment?.other ?? -1,
      pack(s.moment?.at ?? 0),
      s.fend,
      s.tuck,
      pack(s.hash),
      +s.out,
    ],
    seats: s.seats.map((a, i) => [
      a.owner,
      a.trade,
      +a.ready,
      a.attack,
      a.defend,
      visible(side(i)) ? a.change : 0,
      a.swap,
      a.focus,
    ]),
    shirts: s.players.map(p => [
      pack(p.x),
      pack(p.y),
      pack(p.vx),
      pack(p.vy),
      pack(p.boost),
      pack(p.rest),
      MOVES.indexOf(p.move),
      pack(p.action),
      pack(p.cool),
      pack(p.ask),
      p.link,
    ]),
    play: contacts(s),
    pass: f
      ? [
          f.target,
          ...[f.from.x, f.from.y, f.to.x, f.to.y, f.age, f.duration, f.loft].map(pack),
          ...(f.tip ? [f.tip.by, pack(f.tip.height)] : []),
        ]
      : [],
  }
}
const ints = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every(i => Number.isSafeInteger(i) && Math.abs(i) <= 1e8)
const within = (v: number, a: number, b: number) => v >= a && v <= b
function contacts(s: Field) {
  const h = s.hold,
    c = s.catch,
    f = s.fumble
  if (!h && !c && !f && s.tipper < 0) return []
  return [
    s.tipper,
    ...(h
      ? [HOLDS.indexOf(h.kind), h.lead, h.second, h.third, pack(h.age), pack(h.span), pack(h.mark), +h.drive, +h.finish]
      : [-1, -1, -1, -1, 0, 0, 0, 0, 0]),
    ...(c ? [c.who, c.opponent, pack(c.yard), pack(c.time), c.hands, +c.sideline] : [-1, -1, 0, 0, 0, 0]),
    ...(f ? [f.by, f.hit, +f.stripSack, f.won, ...[f.spot, f.age, f.x, f.y, f.h, f.vx, f.vy, f.vz].map(pack)] : []),
  ]
}
function unpackFumble(s: Field, v: number[]) {
  const [by, hit, arm, won, spot, age, x, y, h, vx, vy, vz] = v
  if (
    !within(by, 0, COUNT - 1) ||
    !within(hit, 0, COUNT - 1) ||
    team(by) === team(hit) ||
    s.moment?.kind !== 'Fumble' ||
    s.moment.star !== hit ||
    s.moment.other !== by ||
    !within(arm, 0, 1) ||
    !within(won, -2, COUNT - 1) ||
    !s.passed ||
    s.carrier !== (won < 0 ? by : won) ||
    s.picked !== (team(s.carrier) !== s.offense) ||
    (won === -1 && s.phase !== 'live') ||
    (won === -2 && s.phase === 'live') ||
    (arm && by !== s.offense * SIZE) ||
    !within(spot, -1000, 11000) ||
    !within(age, 0, 2400) ||
    Math.abs(x) > 2667 ||
    !within(y, -1000, 11000) ||
    !within(h, 0, 400) ||
    [vx, vy, vz].some(n => Math.abs(n) > 1800)
  )
    return false
  s.fumble = {
    by,
    hit,
    stripSack: !!arm,
    won,
    spot: unpack(spot),
    age: unpack(age),
    x: unpack(x),
    y: unpack(y),
    h: unpack(h),
    vx: unpack(vx),
    vy: unpack(vy),
    vz: unpack(vz),
  }
  return true
}
function unpackContacts(s: Field, v: unknown) {
  if (Array.isArray(v) && !v.length) return true
  if (!ints(v, 16) && !(ints(v, 28) && unpackFumble(s, v.slice(16)))) return false
  const [tip, index, lead, second, third, t, span, y, drive, finish, who, opponent, yard, time, hands, boundary] = v
  if (
    ![tip, lead, second, third, who, opponent].every(n => within(n, -1, COUNT - 1)) ||
    ![drive, finish, boundary].every(n => within(n, 0, 1)) ||
    index < -1
  )
    return false
  s.tipper = tip
  if (index >= 0) {
    const tacklers = [lead, second, third].filter(n => n >= 0)
    if (
      s.fumble?.won === -1 ||
      !HOLDS[index] ||
      lead < 0 ||
      (third >= 0 && second < 0) ||
      new Set(tacklers).size !== tacklers.length ||
      !tacklers.every(
        n => team(n) !== team(s.carrier) && s.players[n].link === s.carrier && s.players[n].move === 'wrap',
      ) ||
      !within(t, 0, 120) ||
      !within(span, 5, 120) ||
      !within(y, -1000, 11000)
    )
      return false
    s.hold = {
      kind: HOLDS[index],
      lead,
      second,
      third,
      age: unpack(t),
      span: unpack(span),
      mark: unpack(y),
      drive: !!drive,
      finish: !!finish,
    }
  }
  if (who >= 0) {
    if (
      who !== (s.fumble?.by ?? s.carrier) ||
      !within(time, 0, 1500) ||
      !within(hands, 0, 11) ||
      !within(yard, -1000, 11000)
    )
      return false
    s.catch = { who, opponent, yard: unpack(yard), time: unpack(time), hands, sideline: !!boundary }
  }
  return true
}
function unpackPlayers(s: ReturnType<typeof empty>, b: Board) {
  for (const [i, a] of b.shirts.entries()) {
    if (
      !ints(a, 11) ||
      !MOVES[a[6]] ||
      Math.abs(a[0]) > 2800 ||
      !within(a[1], -1000, 11000) ||
      !a.slice(2).every(n => Math.abs(n) < 3000) ||
      a.slice(4, 10).some(n => n < 0) ||
      !within(a[10], -1, COUNT - 1) ||
      (a[10] >= 0 && team(a[10]) === team(i))
    )
      return false
    s.players[i] = {
      x: unpack(a[0]),
      y: unpack(a[1]),
      vx: unpack(a[2]),
      vy: unpack(a[3]),
      boost: unpack(a[4]),
      rest: unpack(a[5]),
      move: MOVES[a[6]],
      action: unpack(a[7]),
      cool: unpack(a[8]),
      ask: unpack(a[9]),
      link: a[10],
    }
  }
  return true
}
function validGame(v: number[], snap: number) {
  if (
    !PHASES[v[0]] ||
    !LEVELS[v[1]] ||
    v[2] < snap ||
    !within(v[3], 0, 6000) ||
    v[6] < 0 ||
    ![4, 5, 19, 20, 23, 27, 28, 29, 37].every(j => within(v[j], 0, 1)) ||
    ![13, 14].every(j => Math.abs(v[j]) === 1) ||
    !within(v[15], 1, 4) ||
    !within(v[16], 0, 99) ||
    !within(v[17], v[16] + 1, 100) ||
    !within(v[18], 0, COUNT - 1) ||
    !within(v[21], -1, EVENTS.length - 1) ||
    !within(v[34], -1, COUNT - 1) ||
    (v[34] >= 0 && team(v[34]) === team(v[18])) ||
    Math.abs(v[35]) !== 1 ||
    Math.abs(v[36]) > INBOUNDS * 100
  )
    return false
  return true
}
/** Validate the complete snapshot before publishing any part to a guest. */
export function accept(game: Football, id: number, b: Board) {
  if (
    !b ||
    !ints(b.game, 38) ||
    !Array.isArray(b.seats) ||
    b.seats.length !== 4 ||
    !Array.isArray(b.shirts) ||
    b.shirts.length !== COUNT ||
    !(ints(b.pass, 0) || ints(b.pass, 8) || ints(b.pass, 10))
  )
    return false
  const v = b.game,
    s = empty()
  if (!validGame(v, game.field.snap)) return false
  s.phase = PHASES[v[0]]
  if (!readClock(s, b.clock)) return false
  s.level = LEVELS[v[1]]
  s.snap = v[2]
  s.left = unpack(v[3])
  s.first = v[4]
  s.offense = v[5]
  s.drive = v[6]
  s.points = [v[7], v[8]]
  s.yards = [v[9], v[10]]
  s.calls = [v[11], v[12]]
  s.wing = [v[13], v[14]]
  s.down = v[15]
  s.spot = v[16]
  s.line = v[17]
  s.carrier = v[18]
  s.fend = v[34]
  s.tuck = v[35]
  s.hash = unpack(v[36])
  s.out = !!v[37]
  if (s.kick) s.kick.side = s.hash
  s.passed = !!v[19]
  s.picked = !!v[20]
  s.result = EVENTS[v[21]] ?? null
  s.gain = v[22]
  s.ended = !!v[23]
  s.next = v[24]
  s.tiebreak = [v[25], v[26]]
  s.exchange = !!v[28]
  s.lob = !!v[29]
  if (v[30] !== -1) {
    if (!HIGHLIGHTS[v[30]] || !within(v[31], 0, COUNT - 1) || !within(v[32], -1, COUNT - 1) || !within(v[33], 0, 2200))
      return false
    s.moment = { kind: HIGHLIGHTS[v[30]], star: v[31], other: v[32], at: unpack(v[33]) }
  }
  const owners = new Set<number>()
  for (const [i, a] of b.seats.entries()) {
    if (
      !ints(a, 8) ||
      !within(a[0], -1, 3) ||
      !within(a[1], -1, 3) ||
      !within(a[2], 0, 1) ||
      !within(a[3], 0, SIZE - 1) ||
      !within(a[4], 0, SIZE - 1) ||
      !within(a[5], 0, 7) ||
      !within(a[6], -1, 1) ||
      !within(a[7], -1, SIZE - 1)
    )
      return false
    if (a[0] >= 0) {
      if (owners.has(a[0])) return false
      owners.add(a[0])
    }
    if (i % 2 && (s.seats[i - 1].attack === a[3] || s.seats[i - 1].defend === a[4])) return false
    s.seats[i] = {
      owner: a[0],
      trade: a[1],
      ready: !!a[2],
      attack: a[3],
      defend: a[4],
      change: a[5],
      swap: a[6],
      focus: a[7],
    }
  }
  const seat = slot(s, id)
  if (
    !owners.has(0) ||
    !owners.has(id) ||
    seat < 0 ||
    s.calls.some((n, j) => !within(n, j === side(seat) ? 0 : -1, book(j === s.offense).length - 1))
  )
    return false
  if (!unpackPlayers(s, b) || !unpackContacts(s, b.play)) return false
  if (s.moment?.kind === 'Fumble' && !s.fumble) return false
  for (const i of [0, 2])
    if (s.seats[i].owner >= 0 && s.seats[i + 1].owner >= 0 && control(s, i) === control(s, i + 1)) return false
  if (b.pass.length) {
    if (s.fumble) return false
    const target = b.pass[0]
    const tip = b.pass.length === 10
    if (tip && (b.pass[8] !== s.tipper || s.tipper < 0 || !within(b.pass[9], 1, 440))) return false
    const [x, y, x1, y1, age, duration, loft] = b.pass.slice(1).map(unpack)
    if (
      !(eligible(s, target) || target === qb(s)) ||
      !s.passed ||
      s.picked ||
      !(
        duration > 0 &&
        duration < 6 &&
        age >= 0 &&
        age < duration + 0.11 &&
        loft >= 0 &&
        loft < 20 &&
        Math.abs(x) < 28 &&
        Math.abs(x1) < (target === qb(s) ? 32 : 28) &&
        within(y, -10, 110) &&
        within(y1, -10, 110)
      )
    )
      return false
    s.flight = {
      target,
      high: tip ? false : s.lob,
      ...(target === qb(s) && !tip ? { away: true } : {}),
      ...(tip ? { tip: { by: b.pass[8], height: unpack(b.pass[9]) } } : {}),
      from: { x, y },
      to: { x: x1, y: y1 },
      age: clamp(age, 0, duration + 0.08),
      duration,
      loft,
    }
  }
  // Undo small overlaps introduced by rounding to hundredths of a yard.
  if (s.phase !== 'lobby' && s.phase !== 'over') separate(s, s.players, s.phase === 'set' || s.phase === 'huddle')
  if (summaryTime(s.phase)) {
    const sheet = readSheet(b.stats)
    if (!sheet) return false
    game.stats = sheet
  } else if (!ints(b.stats, 0)) return false
  game.field = s
  game.observe?.(s)
  if (v[27]) game.newPlayers.add(id)
  else game.newPlayers.delete(id)
  return true
}
export class Scorekeeper {
  private key = ''
  changed(game: Football) {
    const s = game.field
    if (s.phase === 'live' || (s.phase === 'set' && s.kick)) {
      this.key = ''
      return true
    }
    const now = [
      s.phase,
      s.snap,
      s.level,
      s.unit,
      s.lane,
      s.clock.size,
      s.clock.period,
      s.clock.notice,
      +s.clock.running,
      s.clock.caller,
      ...s.clock.breaks,
      Math.ceil(s.clock.time),
      Math.ceil(s.left * (s.phase === 'huddle' ? 1 : 10)),
      ...s.wing,
      ...s.calls,
      ...s.seats.flatMap(p => [p.owner, p.trade, p.swap, p.attack, p.defend, p.ready, p.change, p.focus]),
    ].join()
    if (now === this.key) return false
    this.key = now
    return true
  }
}
