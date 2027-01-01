import type { Manifest } from '../core/engineering/freight.ts'
import type { Act } from '../core/act.ts'
import type { GroupState, PartState, Patch } from '../core/build.ts'
import { def, isColor, PART_BY_ID } from '../core/catalog.ts'
import { isEmote, type EmotePlay } from '../core/emotes.ts'
import { isKeys } from '../core/kit.ts'
import type { Island } from '../core/island.ts'
import type { Look } from '../core/look.ts'
import { FASTEST, type Stance } from '../core/other.ts'
import type { Fight, Hands, Tale } from './battle.ts'
import type { Engineering } from '../core/engineering.ts'
import type { Board } from './football.ts'
import type { Score } from './match.ts'
import type { TempleWire } from './temple.ts'

/** Goes up by one for each publish in which either side would misunderstand the other: docs/changing-the-engine.md says when. Whoever publishes raises it, never a pull request: "Before you publish" in relay/aws/README.md. */
export const VERSION = 23
/** Rivet Works guests need the same scoring, dock positions and replay poses as the host.
 * Only this island needs matching rules. Art and page builds may differ. */
export const WORKS_RULES = 2
export const WORKS_MISMATCH = 'Rivet Works has different job rules. Both players should reload the game and try again.'
export const VERSIONS_MISMATCH = 'Your game and theirs are different versions. Reload the page, both of you'
/** The host included. */
export const MOST = 4
/** Times a second that positions are sent. */
export const RATE = 30

export interface Someone {
  id: number
  name: string
  look: Look
}
/** Something to hear or see: what a BuildEvent says, with numbers for parts. */
export interface Happening {
  type: string
  by: number
  id?: number
  ids?: number[]
  pos?: number[]
  force?: number
  free?: boolean
  jacks?: { pos: number[]; quat: number[]; color: number }[]
  from?: number[][]
  /** Of a lever that was pulled: its hoist, what it did, and what was on the rail. */
  rig?: string
  outcome?: string
  on?: [id: string, color: number, at: number][]
}

/** Compact 30 Hz guest update: `[t*1e4, ...packedStance]`. */
export type MeWire = number[]
/** Compact 30 Hz host snapshot: `[t*1e4, groups|0, machines|0, worms|0, people|0, eagles|0]` with trailing empties omitted. Something new goes at the end. Groups are 8 numbers each: which, where, and how turned. */
export type NowWire = [
  t: number,
  g?: number[] | 0,
  m?: number[][] | 0,
  w?: number[][] | 0,
  p?: number[][] | 0,
  e?: number[][] | 0,
  companion?: number[] | 0,
]

/** From a guest to the host. */
export type Up =
  | TempleWire
  | { k: 'hi'; version: number; works?: number; heart?: number; name: string; look: Look }
  /** The island has been built and loaded: start sending. */
  | { k: 'ready' }
  | { k: 'act'; n: number; a: Act }
  | { k: 'look'; look: Look }
  /** In a battle, instead of where we stand. */
  | { k: 'hands'; v: Hands }
  | MeWire
/** From the host to a guest. */
export type Down =
  | TempleWire
  | { k: 'gate'; turn: number }
  | { k: 'no'; why: string }
  | {
      k: 'welcome'
      works?: number
      heart?: number
      id: number
      /** What you are called here. */ name: string
      island: Island
    }
  | {
      k: 'start'
      turn?: number
      t: number
      patch: Patch
      worms: number[][]
      at: number[]
      clips: boolean
      fight?: Fight
      place?: Tale | null
      match?: Score
      football?: Board
      freight?: Manifest
      engineering?: ReturnType<Engineering['snapshot']>
      carried?: number
    }
  | { k: 'people'; list: Someone[] }
  | { k: 'emotes'; list: [number, EmotePlay][] }
  | { k: 'world'; t: number; patch: Patch | null; seen: Happening[] }
  | { k: 'done'; n: number; why: string }
  /** On islands for battles and matches: how it stands, and what has just happened. */
  | { k: 'fight'; s: Fight }
  | { k: 'tales'; t: number; list: Tale[] }
  | { k: 'match'; s: Score }
  | { k: 'football'; s: Board }
  | { k: 'dispatch'; freight: Manifest }
  | { k: 'workshop'; s: ReturnType<Engineering['snapshot']> }
  /** Someone else has that seat. */
  | { k: 'out' }
  | NowWire

export const round = (n: number, to = 1000) => Math.round(n * to) / to
/** A few plain words, whatever was sent. */
export const tidyWords = (s: unknown, most: number) =>
  typeof s === 'string'
    ? s
        .replace(/[\p{C}\s]+/gu, ' ')
        .trim()
        .slice(0, most)
    : ''
export const tidyPerson = (s: unknown) => tidyWords(s, 16)

// ---------------------------------------------------------------- compact integer stance packing
const r = Math.round
/** What the first number of a packed stance says is in it: a bit for every field that is not always there. `bank` and `nose` go with
 * `gliding`. The type check asks for a bit here for each new field of `Stance`: take the next power of two, and never change one. */
const BIT = {
  grounded: 1,
  swimming: 2,
  flying: 4,
  gliding: 8,
  holding: 16,
  pitch: 32,
  on: 64,
  seat: 128,
  worm: 256,
  push: 512,
  controls: 1024,
  bird: 2048,
} as const satisfies Record<Exclude<keyof Stance, 'p' | 'v' | 'yaw' | 'bank' | 'nose'>, number>
/** All of them together: a higher number is no stance. */
const BITS = Object.values(BIT).reduce((all, bit) => all | bit, 0)
/** Packs a stance into fixed-point integers. `withInput` includes driving controls and pushing (only needed guest->host). */
export function packStance(s: Stance, withInput = false): number[] {
  if (s.seat !== undefined) {
    if (withInput && s.controls) {
      const c = s.controls
      return [
        BIT.seat | BIT.controls,
        s.seat,
        +c.brake | (+c.boost << 1) | ((c.on & 1023) << 2),
        r(c.throttle * 100),
        r(c.steer * 100),
        r(c.turn * 100),
      ]
    }
    return [BIT.seat, s.seat]
  }
  let f = 0
  if (s.grounded) f |= BIT.grounded
  if (s.swimming) f |= BIT.swimming
  if (s.flying) f |= BIT.flying
  if (s.gliding) f |= BIT.gliding
  if (s.holding) f |= BIT.holding
  const pitch = s.pitch ? r(s.pitch * 100) : 0
  if (pitch) f |= BIT.pitch
  if (s.on !== undefined) f |= BIT.on
  if (s.worm) f |= BIT.worm
  if (withInput && s.push) f |= BIT.push
  if (s.bird) f |= BIT.bird
  const out = [
    f,
    r(s.p[0] * 1000),
    r(s.p[1] * 1000),
    r(s.p[2] * 1000),
    r(s.v[0] * 100),
    r(s.v[1] * 100),
    r(s.v[2] * 100),
    r(s.yaw * 1000),
  ]
  if (f & BIT.gliding) out.push(r((s.bank ?? 0) * 100), r((s.nose ?? 0) * 100))
  if (f & BIT.pitch) out.push(pitch)
  if (f & BIT.on) out.push(s.on!)
  if (f & BIT.worm) {
    const w = s.worm!
    out.push(w[0], r(w[1] * 100), r(w[2] * 1000), w[3] ? 1 : 0, r(w[4] * 100), r(w[5] * 100))
  }
  if (f & BIT.push) {
    const p = s.push!
    out.push(p[0], r(p[1] * 1000), r(p[2] * 1000), r(p[3] * 1000), r(p[4] * 1000), r(p[5] * 1000))
  }
  if (f & BIT.bird) {
    const b = s.bird!
    out.push(b[0], r(b[1] * 1000), r(b[2] * 1000), +b[3], r(b[4] * 100), r(b[5] * 100), r(b[6] * 100), +b[7])
  }
  return out
}

/** Unpacks and validates a stance starting at `a[at]`, or null if malformed or out of bounds. */
export function unpackStance(a: unknown, at = 0): Stance | null {
  if (!Array.isArray(a) || a.length <= at) return null
  for (let i = at; i < a.length; i++) if (typeof a[i] !== 'number' || !Number.isFinite(a[i])) return null
  const f = a[at] as number
  if (!Number.isInteger(f) || f < 0 || f > BITS) return null
  let i = at + 1
  if (f & BIT.seat) {
    if (i >= a.length) return null
    const s: Stance = { p: [0, 0, 0], v: [0, 0, 0], yaw: 0, seat: a[i++] as number }
    if (f & BIT.controls) {
      if (i + 4 > a.length) return null
      const bits = a[i++] as number
      if (!Number.isInteger(bits) || bits < 0) return null
      s.controls = {
        brake: !!(bits & 1),
        boost: !!(bits & 2),
        on: (bits >>> 2) & 1023,
        throttle: (a[i++] as number) / 100,
        steer: (a[i++] as number) / 100,
        turn: (a[i++] as number) / 100,
      }
    }
    return isStance(s) ? s : null
  }
  if (i + 7 > a.length) return null
  const s: Stance = {
    p: [(a[i++] as number) / 1000, (a[i++] as number) / 1000, (a[i++] as number) / 1000],
    v: [(a[i++] as number) / 100, (a[i++] as number) / 100, (a[i++] as number) / 100],
    yaw: (a[i++] as number) / 1000,
  }
  if (f & BIT.grounded) s.grounded = true
  if (f & BIT.swimming) s.swimming = true
  if (f & BIT.flying) s.flying = true
  if (f & BIT.gliding) {
    if (i + 2 > a.length) return null
    s.gliding = true
    s.bank = (a[i++] as number) / 100
    s.nose = (a[i++] as number) / 100
  }
  if (f & BIT.holding) s.holding = true
  if (f & BIT.pitch) {
    if (i >= a.length) return null
    s.pitch = (a[i++] as number) / 100
  }
  if (f & BIT.on) {
    if (i >= a.length) return null
    s.on = a[i++] as number
  }
  if (f & BIT.worm) {
    if (i + 6 > a.length) return null
    s.worm = [
      a[i++] as number,
      (a[i++] as number) / 100,
      (a[i++] as number) / 1000,
      !!(a[i++] as number),
      (a[i++] as number) / 100,
      (a[i++] as number) / 100,
    ]
  }
  if (f & BIT.push) {
    if (i + 6 > a.length) return null
    s.push = [
      a[i++] as number,
      (a[i++] as number) / 1000,
      (a[i++] as number) / 1000,
      (a[i++] as number) / 1000,
      (a[i++] as number) / 1000,
      (a[i++] as number) / 1000,
    ]
  }
  if (f & BIT.bird) {
    if (i + 8 > a.length) return null
    s.bird = [
      a[i++] as number,
      (a[i++] as number) / 1000,
      (a[i++] as number) / 1000,
      !!(a[i++] as number),
      (a[i++] as number) / 100,
      (a[i++] as number) / 100,
      (a[i++] as number) / 100,
      !!(a[i++] as number),
    ]
  }
  return isStance(s) ? s : null
}

// ---------------------------------------------------------------- checking what others send
const real = (v: unknown, most = 1e5): v is number => typeof v === 'number' && Math.abs(v) <= most // also turns away NaN
const reals = (a: unknown, n: number, most?: number): a is number[] =>
  Array.isArray(a) && a.length === n && a.every(v => real(v, most))
const maybe = (v: unknown, most: number) => v === undefined || real(v, most)

/** A complete, small set of gestures. Copy only fields we know. */
export function readEmotes(list: unknown): Map<number, EmotePlay> | null {
  if (!Array.isArray(list) || list.length > MOST) return null
  const gestures = new Map<number, EmotePlay>()
  for (const pair of list) {
    if (!Array.isArray(pair) || pair.length !== 2) return null
    const [id, p] = pair
    if (
      !Number.isInteger(id) ||
      id < 0 ||
      id >= MOST ||
      gestures.has(id) ||
      !p ||
      !isEmote(p.move) ||
      !real(p.yaw, Math.PI) ||
      !real(p.pitch, Math.PI / 2) ||
      !real(p.start, 1e9) ||
      p.start < 0
    )
      return null
    gestures.set(id, { move: p.move, yaw: p.yaw, pitch: p.pitch, start: p.start })
  }
  return gestures
}

/** Whether the eight numbers from `at` on say where a build is, as `NowWire` has them: how far away, and how turned. */
export const isLying = (g: number[], at: number) =>
  Math.hypot(g[at + 1], g[at + 2], g[at + 3]) < 1e8 &&
  Math.abs(Math.hypot(g[at + 4], g[at + 5], g[at + 6], g[at + 7]) - 1e4) < 1e3
/** Further than anybody gets, in meters each way: `edge.ts` ends the world well before it. Also from the middle of a build they stand on. */
const AWAY = 1e4
export function isStance(v: unknown): v is Stance {
  const s = v as Stance
  if (!s || typeof s !== 'object' || !reals(s.p, 3, AWAY) || !reals(s.v, 3, FASTEST) || !real(s.yaw)) return false
  if (![s.bank, s.nose, s.pitch].every(n => maybe(n, 10)) || !maybe(s.on, 1e9) || !maybe(s.seat, 1e9)) return false
  const c = s.controls
  if (
    c !== undefined &&
    (!c ||
      !real(c.throttle, 1) ||
      !real(c.steer, 1) ||
      !real(c.turn, 1) ||
      !Number.isInteger(c.on) ||
      c.on < 0 ||
      c.on > 1023)
  )
    return false
  if (s.worm !== undefined && (!Array.isArray(s.worm) || ![0, 1, 2, 4, 5].every(i => real(s.worm![i] as number, 1e4))))
    return false
  const b = s.bird
  if (
    b !== undefined &&
    (!Array.isArray(b) ||
      !Number.isInteger(b[0]) ||
      !real(b[1], 20) ||
      !real(b[2], 20) ||
      !real(b[4], 1e6) ||
      !real(b[5], 1) ||
      !real(b[6], 1))
  )
    return false
  return s.push === undefined || (reals(s.push, 6, 1e9) && Math.hypot(s.push[4], s.push[5]) < 1.01)
}
/** A turn. One of nothing at all would leave the physics with something that is nowhere. */
const isTurn = (q: unknown) => reals(q, 4, 1.01) && Math.hypot(...q) > 0.9
const isGroup = (g: GroupState) => !!g && real(g.id, 1e9) && reals(g.t, 3) && isTurn(g.r)
const isPart = (p: PartState) =>
  !!p &&
  real(p.id, 1e9) &&
  PART_BY_ID.has(p.def) &&
  isColor(p.color) &&
  real(p.ground, 1e4) &&
  maybe(p.by, 1e9) &&
  maybe(p.of, 1e6) &&
  (p.kept === undefined || p.kept === true) &&
  reals(p.pos, 3) &&
  isTurn(p.quat) &&
  maybe(p.channel, 9) &&
  (p.keys === undefined || isKeys(p.keys)) &&
  reals(p.groups, def(p.def).links, 1e9)
/** More pieces than any world that runs. A guest takes no more from a host, and leaves when a world would pass it. */
export const WORLD = 40_000
export function isPatch(v: unknown): v is Patch {
  const p = v as Patch
  return (
    !!p &&
    Array.isArray(p.gone) &&
    Array.isArray(p.groups) &&
    Array.isArray(p.parts) &&
    Array.isArray(p.edges) &&
    p.parts.length <= WORLD &&
    p.groups.length <= WORLD &&
    p.gone.length <= WORLD * 4 &&
    p.edges.length <= WORLD * 10 &&
    (p.opened === undefined || (Array.isArray(p.opened) && p.opened.every(n => real(n, 1e6)))) &&
    [p.solved, p.ajar, p.berthed].every(
      l => l === undefined || (Array.isArray(l) && l.length < 1000 && l.every(k => typeof k === 'string')),
    ) &&
    p.gone.every(n => real(n, 1e9)) &&
    p.groups.every(isGroup) &&
    p.parts.every(isPart) &&
    p.edges.every(
      e => Array.isArray(e) && [0, 1, 2, 3, 4].every(i => real(e[i], 1e9)) && ['stud', 'clip', 'pin'].includes(e[5]),
    )
  )
}
