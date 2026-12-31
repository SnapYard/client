import { Vector3 } from 'three'
import type { Battle, BattleNews, BattlePhase, Deed, Fighter, Shot, Zone } from '../core/battle.ts'
import { HOWS } from '../core/battle/fighter.ts'
import { leaping } from '../core/battle/hero-moves.ts'
import { FLAG_EVENTS } from '../core/contest.ts'
import { DEFENSES } from '../core/defenses.ts'
import { blowOf, PLUNGE, USES } from '../core/heroes.ts'
import { FOES, type FoeId } from '../core/horde.ts'
import { LEVELS } from '../core/levels.ts'

// What is said about a battle: how everybody stands, what has just happened, and what a player's hands are doing.
// The owner's computer decides who is hurt. Each player's own hero moves, swings and jumps on their own computer, at once.

const r = Math.round
const PHASES: BattlePhase[] = ['lobby', 'rest', 'wave', 'play', 'won', 'lost', 'drawn'],
  DEEDS: Deed['do'][] = ['swing', 'draw', 'cast', 'leap', 'grapple', 'dodge', 'skill'],
  KINDS = Object.keys(FOES) as FoeId[],
  ZONES: Zone['kind'][] = ['smoke', 'snare', 'dome', 'volley', 'meteor', 'wave', 'slam', 'fire'],
  SHOTS: Shot['kind'][] = ['arrow', 'bolt', 'dart', 'hex', 'lance']
const LASTS = [
  'stun',
  'floor',
  'hold',
  'unseen',
  'safe',
  'rage',
  'hawk',
  'cry',
  'weak',
  'hurt',
  'crack',
  'bare',
  'shield',
] as const
/** What our own hero starts by itself, before the owner has heard of it. */
const OURS = new Set<(typeof LASTS)[number]>(['unseen', 'safe', 'rage', 'hawk', 'cry', 'shield'])

/** How a battle stands, in whole numbers: `g` the phase, the clock, the gate and the beacon, `c` the contest, `h` the heroes, `f` the foes, `z` the zones, and now and then `p` who plays, with `n` their names, `s` the defenses and `l` the ladders. */
export interface Fight {
  t: number
  g: number[]
  c?: number[]
  h: number[][]
  f: number[][]
  z: number[][]
  n?: string[]
  s?: number[][]
  l?: number[][]
}
/** Something that has happened, with numbers for fighters and places. */
export type Tale = Record<string, unknown> & { type: string }

const put = (p: Vector3) => [r(p.x * 100), r(p.y * 100), r(p.z * 100)]
const numbers = (a: unknown, least = 0): a is number[] =>
  Array.isArray(a) && a.length >= least && a.every(v => typeof v === 'number' && Math.abs(v) < 1e10)
const rows = (a: unknown, least: number, most: number): number[][] =>
  Array.isArray(a) ? a.slice(0, most).filter(x => numbers(x, least)) : []

/** The foes of a battle, but for any row that is none. */
export const foesOf = (s: Fight) => rows(s.f, 9, 200)

// ---------------------------------------------------------------- the owner says
function hero(b: Battle, f: Fighter) {
  const d = f.deed,
    t = b.time
  return [
    ...put(f.pos),
    ...put(f.vel),
    r(f.yaw * 100),
    +f.down | (+f.blocking << 1) | (+!!f.body?.grounded << 2) | (+!!f.body?.swimming << 3),
    r(f.health * 10),
    r(f.guard),
    r(f.charge * 1000),
    f.coins,
    r(f.help * 100),
    r(f.back * 10),
    f.flags,
    f.beaten,
    f.saved,
    f.player === null ? -1 : f.player,
    r((t - f.raised) * 100),
    r(f.wait[0] * 100),
    r(f.wait[1] * 100),
    r(f.dodge * 100),
    r(f.recharge * 100),
    ...LASTS.map(k => Math.max(0, Math.min(1e6, r((f.until[k] - t) * 100)))),
    d ? DEEDS.indexOf(d.do) : -1,
    r((d?.t ?? 0) * 100),
    d?.n ?? 0,
    ...(d?.to ? put(d.to) : []),
  ]
}
/** Where in a hero's row the lasting things begin, and what they are in the middle of. */
const LAST = 23,
  DEED = LAST + LASTS.length

function foe(b: Battle, f: Fighter) {
  const d = f.deed
  let on = +f.climbs | (+f.air << 1) | (+f.ward << 2)
  LASTS.forEach((k, i) => {
    if (f.until[k] > b.time) on |= 8 << i
  })
  const row = [f.id, KINDS.indexOf(f.foe!.id), ...put(f.pos), r(f.yaw * 100), r(f.health * 10), r(f.max * 10), on]
  if (d) row.push(DEEDS.indexOf(d.do), r(d.t * 100), r(d.end * 100))
  return row
}

/** Everything there is to know about how a battle stands. `all` adds what seldom changes. */
export function sayFight(b: Battle, all: boolean): Fight {
  const c = b.contest,
    t = b.time
  return {
    t,
    g: [
      PHASES.indexOf(b.phase),
      LEVELS.indexOf(b.level),
      b.round,
      r(b.left * 100),
      b.coming.length,
      r((b.gate?.health ?? 0) * 10),
      r((b.beacon?.health ?? 0) * 10),
      +!!(b.gate && b.on(b.gate, 'hurt')) | (+!!(b.beacon && b.on(b.beacon, 'hurt')) << 1),
      ...(b.entrances?.gates.map(g => 2 * r(g.open * 1000) + Number(g.lit)) ?? []),
    ],
    ...(c && {
      c: [
        c.by?.side ?? -1,
        +c.lost,
        r(c.lies * 100),
        r(c.next * 100),
        r(c.left * 100),
        +c.sudden,
        c.winner?.side ?? -1,
        ...put(c.pos),
      ],
    }),
    h: b.heroes.map(f => hero(b, f)),
    f: b.foes.map(f => foe(b, f)),
    z: b.zones.map(z => [
      z.id,
      ZONES.indexOf(z.kind),
      z.by.id,
      ...put(z.at),
      r(z.r * 100),
      r((t - z.born) * 100),
      r((z.until - t) * 100),
      +z.used,
    ]),
    ...(all && {
      n: b.names,
      s: b.sites.map(s => [s.level, r(s.yaw * 100), r(Math.min(99, t - s.used) * 100), r(s.wait * 100)]),
      l: b.ladders.map(l => [r(l.up * 100), +l.on]),
    }),
  }
}
/** Something that has happened, ready to send. Phases show in how the battle stands. */
export function sayTale(b: Battle, n: BattleNews): Tale | null {
  if (n.type === 'phase') return null
  const out: Tale = { type: n.type }
  for (const [k, v] of Object.entries(n))
    if (k === 'site') out.site = b.sites.indexOf(v as (typeof b.sites)[number])
    else if (v instanceof Vector3) out[k] = put(v)
    else if (typeof v === 'number') out[k] = r(v * 10) / 10
    else out[k] = v && typeof v === 'object' ? (v as Fighter).id : v
  return out
}
export const sayShot = (s: Shot): Tale => ({
  type: 'shot',
  v: [s.id, SHOTS.indexOf(s.kind), s.by.id, ...put(s.pos), ...put(s.vel), r(s.fall * 100), +s.through, r(s.left * 100)],
})

// ---------------------------------------------------------------- a copy hears
/** Whether this could be how a battle stands. */
export const isFight = (v: unknown): v is Fight => {
  const f = v as Fight
  return !!f && Number.isFinite(f.t) && numbers(f.g, 8) && Array.isArray(f.h) && f.h.every(h => numbers(h, DEED + 3))
}
const at = (row: number[], i: number, out = new Vector3()) => out.set(row[i] / 100, row[i + 1] / 100, row[i + 2] / 100)
/** Goes on with what somebody was doing, or starts what they are doing now. */
function deed(f: Fighter, kind: number, t: number, more: Partial<Deed>) {
  const what = DEEDS[kind],
    was = f.deed
  if (!what) f.deed = null
  else if (was?.do === what && was.n === more.n && t >= was.t - 0.3)
    Object.assign(was, more, { t: Math.abs(was.t - t) > 0.12 ? t : was.t })
  else f.deed = { do: what, t, end: 9, ...more }
}

/** Copies how a battle stands, all but where everybody is. `busy` while our own hero has just begun something that the owner may not have heard of. */
export function hearFight(b: Battle, s: Fight, busy: boolean, find: (id: number) => Fighter | undefined) {
  const [phase, level, round, left, coming, gate, beacon, struck] = s.g,
    was = `${b.phase} ${b.contest?.sudden}`,
    t = b.time
  const cast = s.h.slice(0, b.heroes.length)
  // We always have a hero: whoever says that we have none is no owner of ours, and the page could show nothing.
  if (cast.some(row => row[17] === b.me))
    cast.forEach((row, i) => {
      const f = b.heroes[i],
        player = row[17] < 0 ? null : row[17]
      if (f.player !== player) b.give(f, player)
    })
  b.level = LEVELS[level] ?? b.level
  b.round = round
  b.entrances?.gates.forEach((g, i) => {
    const state = s.g[8 + i] ?? 0
    g.set(Math.floor(state / 2) / 1000, Boolean(state & 1))
  })
  b.left = left / 100
  b.coming.length = Math.max(0, Math.min(999, r(coming)))
  const c = b.contest
  if (c && numbers(s.c, 10)) {
    c.by = b.heroes[s.c[0]] ?? null
    c.lost = !!s.c[1]
    c.lies = s.c[2] / 100
    c.next = s.c[3] / 100
    c.left = s.c[4] / 100
    c.sudden = !!s.c[5]
    c.winner = b.heroes[s.c[6]] ?? null
    at(s.c, 7, c.pos)
  }
  // Only players against each other have that part.
  if (c || PHASES[phase] !== 'play') b.phase = PHASES[phase] ?? b.phase
  if (c && (b.phase === 'won' || b.phase === 'lost')) b.phase = c.winner?.player === b.me ? 'won' : 'lost'
  for (const [thing, health, n] of [
    [b.gate, gate, 1],
    [b.beacon, beacon, 2],
  ] as const)
    if (thing) {
      thing.health = health / 10
      thing.down = health <= 0
      thing.until.hurt = struck & n ? t + 0.2 : 0
    }
  b.shut()
  cast.forEach((row, i) => hearHero(b, b.heroes[i], row, busy))
  hearFoes(b, s, find)
  hearZones(b, s, find)
  if (Array.isArray(s.n))
    s.n.slice(0, b.names.length).forEach((n, i) => (b.names[i] = typeof n === 'string' ? n.slice(0, 16) : ''))
  rows(s.s, 4, b.sites.length).forEach((v, i) =>
    Object.assign(b.sites[i], {
      level: Math.max(0, Math.min(DEFENSES[b.sites[i].kind].levels, r(v[0]))),
      yaw: v[1] / 100,
      used: t - v[2] / 100,
      wait: v[3] / 100,
    }),
  )
  rows(s.l, 2, b.ladders.length).forEach((v, i) => Object.assign(b.ladders[i], { up: v[0] / 100, on: !!v[1] }))
  if (`${b.phase} ${c?.sudden}` !== was) b.news.push({ type: 'phase' })
}
function hearHero(b: Battle, f: Fighter, row: number[], busy: boolean) {
  const own = f.player === b.me,
    t = b.time
  f.down = !!(row[7] & 1)
  f.health = row[8] / 10
  f.guard = row[9]
  f.coins = row[11]
  f.help = row[12] / 100
  f.back = row[13] / 10
  f.flags = row[14]
  f.beaten = row[15]
  f.saved = row[16]
  LASTS.forEach((k, i) => {
    const has = k !== 'shield' || f.hero!.shield
    if (!own || !busy || !OURS.has(k)) f.until[k] = has && row[LAST + i] ? t + row[LAST + i] / 100 : 0
  })
  if (own && busy) return
  f.charge = row[10] / 1000
  f.wait = [row[19] / 100, row[20] / 100]
  f.dodge = row[21] / 100
  f.recharge = row[22] / 100
  if (own) return
  f.blocking = !!(row[7] & 2)
  f.raised = t - row[18] / 100
  const n = row[DEED + 2],
    to = row.length > DEED + 5 ? at(row, DEED + 3) : null,
    // Nobody flies on a line to nowhere.
    kind = DEEDS[row[DEED]] === 'grapple' && !to ? -1 : row[DEED]
  deed(f, kind, row[DEED + 1] / 100, {
    n,
    ...(DEEDS[row[DEED]] === 'swing' ? { blow: blowOf(f.hero!, n) } : {}),
    ...(to && { to }),
  })
}
function hearFoes(b: Battle, s: Fight, find: (id: number) => Fighter | undefined) {
  const here = new Set<number>()
  for (const row of foesOf(s)) {
    const kind = FOES[KINDS[row[1]]]
    if (!kind) continue
    let f = find(row[0])
    if (!f?.foe) {
      f = b.fighter(1, at(row, 2))
      f.id = row[0]
      f.foe = kind
      f.radius = kind.radius
      f.tall = kind.tall
      f.yaw = row[5] / 100
      f.health = 1 // until the line below; it must not look as if it had fallen
    }
    if (!b.foes.includes(f)) b.foes.push(f)
    here.add(f.id)
    f.health = row[6] / 10
    f.max = row[7] / 10
    f.climbs = !!(row[8] & 1)
    f.air = !!(row[8] & 2)
    f.ward = !!(row[8] & 4)
    LASTS.forEach((k, i) => {
      if (k !== 'hurt') f.until[k] = row[8] & (8 << i) ? b.time + (k === 'bare' ? 1e9 : 0.3) : 0
    })
    deed(f, row[9] ?? -1, (row[10] ?? 0) / 100, { end: (row[11] ?? 0) / 100 })
  }
  for (let i = b.foes.length - 1; i >= 0; i--) if (!here.has(b.foes[i].id)) b.foes.splice(i, 1)
}
function hearZones(b: Battle, s: Fight, find: (id: number) => Fighter | undefined) {
  const was = new Map(b.zones.map(z => [z.id, z]))
  b.zones.length = 0
  for (const row of rows(s.z, 10, 80)) {
    const kind = ZONES[row[1]],
      by = find(row[2]) ?? b.maker
    if (!kind) continue
    const z = was.get(row[0]) ?? {
      id: row[0],
      by,
      kind,
      at: at(row, 3),
      r: row[6] / 100,
      born: b.time - row[7] / 100,
      until: 0,
      next: 0,
      used: false,
    }
    z.until = b.time + row[8] / 100
    z.used = !!row[9]
    b.zones.push(z)
  }
}

const TALES: Record<string, string[]> = {
  swing: ['who'],
  shoot: ['who'],
  dodge: ['who'],
  draw: ['who'],
  hit: ['who', 'at', 'amount', 'how'],
  built: ['who', 'site'],
  ladder: ['at'],
  flag: ['what', 'at'],
  back: ['who'],
  crack: ['who'],
  fresh: ['who'],
  fall: ['who'],
  rise: ['who'],
  skill: ['who', 'skill', 'at'],
  boom: ['at', 'r'],
}
/** The words that each of these can be. The page looks up sounds and more by them, so no others are let in. */
const WORDS: Record<string, ReadonlySet<string>> = {
  how: new Set(HOWS),
  skill: USES,
  what: new Set(FLAG_EVENTS),
}
/** What only a foe does, and what only a hero or a foe does: not a gate, nor whoever the machines belong to. */
const FOES_ONLY = new Set(['crack', 'fresh']),
  ALIVE = new Set(['swing'])
/** What our own hero does is heard and seen here at once, so it need not be told twice. */
const MINE = new Set(['swing', 'shoot', 'dodge', 'draw', 'skill'])
/** Something that has happened, or null if it makes no sense here or is no news. */
export function hearTale(b: Battle, n: Tale, find: (id: number) => Fighter | undefined): BattleNews | null {
  const needs = typeof n?.type === 'string' && Object.hasOwn(TALES, n.type) && TALES[n.type]
  if (!needs) return null
  const out: Record<string, unknown> = { type: n.type, who: null, by: null }
  for (const k of ['who', 'by']) if (typeof n[k] === 'number') out[k] = find(n[k]) ?? null
  if (numbers(n.at, 3)) out.at = at(n.at, 0)
  // No blow is harder than this and no blast wider, and a number without end would have the page draw sparks for ever.
  if (typeof n.amount === 'number') out.amount = Math.min(1e5, Math.max(0, n.amount)) || 0
  if (typeof n.r === 'number') out.r = Math.min(30, Math.max(0, n.r)) || 0
  for (const [k, known] of Object.entries(WORDS)) if (known.has(n[k] as string)) out[k] = n[k]
  if (typeof n.site === 'number') out.site = b.sites[n.site]
  if (needs.some(k => out[k] === undefined || out[k] === null)) return null
  const who = out.who as Fighter | null
  if (FOES_ONLY.has(n.type) && !who?.foe) return null
  if (ALIVE.has(n.type) && !who?.foe && !who?.hero) return null
  return MINE.has(n.type) && who?.player === b.me ? null : (out as unknown as BattleNews)
}
/** An arrow, bolt or lance on its way. It flies by itself from here, and hurts nobody. */
export function hearShot(b: Battle, n: Tale, find: (id: number) => Fighter | undefined) {
  const v = n.v
  if (!numbers(v, 12) || !SHOTS[v[1]] || b.shots.length > 300) return
  const by = find(v[2]) ?? b.maker,
    kind = SHOTS[v[1]]
  if (by.player === b.me && by.hero) return
  b.shots.push({
    id: v[0],
    by,
    kind,
    pos: at(v, 3),
    prev: at(v, 3),
    vel: at(v, 6),
    damage: 0,
    fall: v[9] / 100,
    through: !!v[10],
    hit: new Set(),
    left: Math.min(9, v[11] / 100),
  })
}

// ---------------------------------------------------------------- hands
/** What a player's hands are doing, and where their hero is. The last six count presses, so that one is never lost or heard twice. */
export type Hands = number[]
export const PRESSES = 6
const HANDS = 15 + PRESSES
export function sayHands(b: Battle, f: Fighter, moves: number, presses: number[], t: number): Hands {
  const c = f.body!,
    i = f.intent,
    d = f.deed,
    // Also just after landing, in case the blow has not been told yet.
    high = d?.do === 'swing' && !d.struck ? d.n === PLUNGE : leaping(b, f)
  return [
    r(t * 1e4),
    moves,
    ...put(c.pos),
    ...put(c.vel),
    r(c.yaw * 100),
    +c.grounded | (+i.attack << 1) | (+i.alt << 2) | (+i.help << 3) | (+c.swimming << 4) | (+high << 5),
    r(i.x * 100),
    r(i.z * 100),
    ...put(i.aim),
    ...presses,
  ]
}
export interface Hand {
  t: number
  moves: number
  pos: Vector3
  vel: Vector3
  yaw: number
  flags: number
  x: number
  z: number
  aim: Vector3
  presses: number[]
}
/** Reads what a player's hands are doing, or null if nobody's hands could. */
export function hearHands(v: unknown): Hand | null {
  if (!numbers(v, HANDS) || v.length !== HANDS || !v.every(Number.isInteger)) return null
  const h: Hand = {
    t: v[0] / 1e4,
    moves: v[1],
    pos: at(v, 2),
    vel: at(v, 5),
    yaw: v[8] / 100,
    flags: v[9],
    x: v[10] / 100,
    z: v[11] / 100,
    aim: at(v, 12),
    presses: v.slice(15),
  }
  return h.pos.length() < 2000 && h.vel.length() < 80 && Math.hypot(h.x, h.z) < 1.05 && h.aim.length() < 4000 ? h : null
}
