/**
 * A hoist: something heavy with a lifting rail, one stud deep. Real lifting pieces from its own tray go on the rail, and a
 * lever tries them. It goes up when they lift at least what it weighs and no more than it takes, and, where its file
 * says so, when the middle of their lift sits over its weight. Only the lever solves it, never the last piece.
 */
import { Quaternion, Vector3 } from 'three'
import { boundsOf, colorIndex, PART_BY_ID, PARTS, type PartDef } from '../catalog.ts'
import { each, list, num, one, row, shape, text, type Check } from '../check.ts'
import { rating } from '../rating.ts'
import { PLATE, STUD } from '../units.ts'
import { checkLooks, LOOKS, type HoistLooks } from './looks.ts'
import { color, WALL, whole, type Laid } from './wall.ts'

/** A piece that stays with the rail: its id and color, studs along from the left end and out from the back edge to its middle, plates from the top of the rail up to its underside, and quarter turns. */
export type Fixed = [id: string, color: string, along: number, out: number, up: number, turn?: number]
export interface HoistSpec {
  /** Permanent: a saved world remembers by it that the puzzle is solved. */
  id: string
  kind: 'hoist'
  /** What the read-out calls it. */
  name?: string
  /** The left end of the back edge of the rail, as seen from the side it faces: x and z, in meters. */
  at: [number, number]
  /** The height of the top of the rail, which its studs stand on. */
  plates: number
  /** The side that a builder stands on. Stud 1 is the left end as seen from there. */
  faces: 'north' | 'south' | 'east' | 'west'
  /** Studs along. */
  rail: number
  /** Studs that something sits on: nothing goes there. */
  blocked?: number[]
  /** The lifting pieces that belong to it, and how many of each. */
  tray: Record<string, number>
  /** What it weighs, and the most lift that it takes, in kilograms. */
  load: number
  most: number
  /** Where its weight is, in studs along the rail: the middle of stud 1 is 1. And how far from there the middle of the lift may be. */
  center?: number
  tolerance?: number
  /** Where its lever stands, from `at`: meters east and south. It goes up with what the hoist raises. */
  lever: [number, number]
  /** The color of the rail. */
  color?: string
  /** What holds the rail: brackets, a ledge. Nothing counts that stands on them. */
  frame?: Fixed[]
  /** Puzzles that stood here before it. A world that had solved one of them has this one solved. */
  was?: string[]
  /** What it is made with, instead of a plain post and an arrow. */
  looks?: HoistLooks
}
/** What pulling the lever does: too little lift, too much, enough but out of balance, or it rises. */
export type Outcome = 'short' | 'over' | 'tilt' | 'up'
export const OUTCOMES: readonly Outcome[] = ['short', 'over', 'tilt', 'up']
/** A piece on the rail: its kind, and where its middle sits along the rail, in studs. */
export interface Lifting {
  id: string
  at: number
}

const OUT = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as const,
  UP = new Vector3(0, 1, 0),
  RAIL = 'Dark Gray',
  LATCH = 'Black'

/** What a piece lifts, in whole kilograms: the figure that the shelf shows for it. Nothing for a piece that does not lift. */
export function liftOf(id: string) {
  const d = PART_BY_ID.get(id),
    r = d && rating(d)
  return r?.does === 'lifts' ? Math.round(r.amount) : 0
}
/** Studs that a piece takes up along the rail. */
export const spanOf = (id: string) => PART_BY_ID.get(id)?.w ?? 1
/** Whether a piece holds on by the studs on its top, and so hangs under the rail. One with tubes stands on it. */
export const hangs = (d: PartDef) => !d.connectors.some(c => c.type === 'tube')

/** Where the rail is, given where the middle of its destination is. */
export function railOf(p: Pick<HoistSpec, 'at' | 'plates' | 'faces'>, x = 0, z = 0) {
  const out = new Vector3(OUT[p.faces][0], 0, OUT[p.faces][1]),
    right = UP.clone().cross(out),
    corner = new Vector3(x + p.at[0], p.plates * PLATE, z + p.at[1]),
    /** A place by the rail: studs along from its left end, studs out from its back edge, and plates above its top. */
    spot = (along: number, across = 0.5, up = 0) =>
      corner
        .clone()
        .addScaledVector(right, along * STUD)
        .addScaledVector(out, across * STUD)
        .addScaledVector(UP, up * PLATE)
  return {
    out,
    right,
    spot,
    /** The middle of the top of a stud, counted from 1. */
    stud: (n: number) => spot(n - 0.5),
    /** Turns a piece so that its width runs along the rail, and then so many quarters more. */
    quat: (turn = 0) => new Quaternion().setFromAxisAngle(UP, Math.atan2(-right.z, right.x) + (turn * Math.PI) / 2),
  }
}

// ---------------------------------------------------------------- the sums
/** The lift on the rail, in kilograms, and how far its middle sits from the weight, in studs: more than nothing is to the right. */
export function sums(p: HoistSpec, on: readonly Lifting[]) {
  let lift = 0,
    turning = 0
  for (const { id, at } of on) {
    lift += liftOf(id)
    turning += liftOf(id) * at
  }
  return { lift, off: p.center === undefined || !lift ? 0 : turning / lift - p.center }
}
/** Whether that is level enough. A rig that names no center does not care. */
export const level = (p: HoistSpec, off: number) => p.center === undefined || Math.abs(off) <= (p.tolerance ?? 0) + 1e-9
/** What the lever would do with these pieces. */
export function judge(p: HoistSpec, on: readonly Lifting[]): Outcome {
  const { lift, off } = sums(p, on)
  return lift < p.load ? 'short' : lift > p.most ? 'over' : level(p, off) ? 'up' : 'tilt'
}
/** What is left in the tray, by kind, with these pieces on the rail. */
export function leftIn(p: HoistSpec, on: readonly { id: string }[]) {
  const left = { ...p.tray }
  for (const { id } of on) if (id in left) left[id]--
  return left
}

/** The most ways of laying the pieces that are tried. A rig that needs more is too big to prove. */
const TRIES = 2e6
/**
 * Every way to raise it with its own tray: each kind laid from the left, no two on one stud, none on a blocked one.
 * `answers` rise, `enough` have the lift whether level or not, and `sets` are the different handfuls of pieces that rise.
 * `first` is one of the answers, for whoever wants to try it.
 */
export function solve(p: HoistSpec) {
  const kinds = Object.keys(p.tray),
    free = Array.from({ length: p.rail + 1 }, (_, n) => n >= 1 && !p.blocked?.includes(n)),
    sets = new Set<string>(),
    laid: Lifting[] = []
  let answers = 0,
    enough = 0,
    tries = 0,
    first: Lifting[] | null = null
  const kind = (k: number, lift: number) => {
    if (k === kinds.length) {
      if (lift < p.load) return
      enough++
      if (!level(p, sums(p, laid).off)) return
      answers++
      first ??= laid.map(l => ({ ...l }))
      sets.add(
        laid
          .map(l => l.id)
          .sort()
          .join('+'),
      )
      return
    }
    const id = kinds[k],
      w = spanOf(id),
      each = liftOf(id)
    const more = (count: number, from: number, sum: number) => {
      if (++tries > TRIES) return
      kind(k + 1, sum)
      if (count === p.tray[id] || sum + each > p.most) return
      for (let a = from; a + w - 1 <= p.rail; a++) {
        let clear = true
        for (let s = a; s < a + w; s++) clear &&= free[s]
        if (!clear) continue
        for (let s = a; s < a + w; s++) free[s] = false
        laid.push({ id, at: a + (w - 1) / 2 })
        more(count + 1, a + 1, sum + each)
        laid.pop()
        for (let s = a; s < a + w; s++) free[s] = true
      }
    }
    more(0, 1, lift)
  }
  kind(0, 0)
  return { answers, enough, sets: [...sets], proved: tries <= TRIES, first: first as Lifting[] | null }
}

// ---------------------------------------------------------------- its pieces
/** Plain pieces one stud deep, the longest first. */
const strips = (category: PartDef['category']) =>
  PARTS.filter(d => d.category === category && d.mesh === 'box' && d.d === 1 && d.h === (category === 'Bricks' ? 3 : 1))
    .sort((a, b) => b.w - a.w)
    .map(d => ({ def: d, long: d.w }))
/** Covers studs `from` to `to` with as few of them as will do: where each begins, and which. */
function cover(from: number, to: number, kinds: ReturnType<typeof strips>) {
  const out: { def: PartDef; from: number }[] = []
  for (let n = from; n <= to;) {
    const fit = kinds.find(k => k.long <= to - n + 1)!
    out.push({ def: fit.def, from: n })
    n += fit.long
  }
  return out
}
/** Runs of blocked studs: the first and the last of each. */
function runs(p: HoistSpec) {
  const out: [number, number][] = []
  for (const n of [...(p.blocked ?? [])].sort((a, b) => a - b))
    if (out.at(-1)?.[1] === n - 1) out.at(-1)![1] = n
    else out.push([n, n])
  return out
}
const fixed = (rail: ReturnType<typeof railOf>, [id, dye, along, out, up, turn = 0]: Fixed): Laid => ({
  def: PART_BY_ID.get(id)!,
  color: colorIndex(dye),
  pose: { pos: rail.spot(along, out, up), quat: rail.quat(turn) },
})
/**
 * The pieces of a sound hoist, which stay. `back` is what holds on by itself, in the words of the other kinds: the rail
 * first, and then whatever holds it, which need not touch it. `picture` stands on the rail: on every blocked stud a box
 * above and below, smooth on top, so that nothing fits there.
 */
export function hoistPieces(p: HoistSpec, x = 0, z = 0): { back: Laid[]; picture: Laid[] } {
  const rail = railOf(p, x, z),
    dye = colorIndex(p.color ?? RAIL),
    latch = colorIndex(LATCH),
    lay = (def: PartDef, color: number, from: number, up: number): Laid => ({
      def,
      color,
      pose: { pos: rail.spot(from - 1 + def.w / 2, 0.5, up), quat: rail.quat() },
    })
  const back = [
      ...cover(1, p.rail, strips('Plates')).map(({ def, from }) => lay(def, dye, from, -1)),
      ...(p.frame ?? []).map(f => fixed(rail, f)),
    ],
    picture: Laid[] = []
  for (const [from, to] of runs(p)) {
    for (const { def, from: n } of cover(from, to, strips('Bricks')))
      picture.push(lay(def, latch, n, 0), lay(def, latch, n, -4))
    for (const { def, from: n } of cover(from, to, strips('Tiles'))) picture.push(lay(def, latch, n, 3))
  }
  return { back, picture }
}

// ---------------------------------------------------------------- checking
const SIDES = Object.keys(OUT),
  half =
    (lo: number, hi: number): Check =>
    (v, at, say) => {
      if (typeof v !== 'number' || v < lo || v > hi || !Number.isInteger(v * 2))
        say(`${at} should be whole or half studs from ${lo} to ${hi}`)
    }
const frame: Check = (v, at, say) => {
  if (!Array.isArray(v) || v.length < 5 || v.length > 6) {
    say(`${at} should be a piece: its id, its color, studs along, studs out, plates up, and quarter turns`)
    return
  }
  const [id, dye, along, out, up, turn = 0] = v as unknown[]
  if (typeof id !== 'string' || !PART_BY_ID.has(id)) say(`${at}: there is no piece called ${String(id)}`)
  color(dye, at, say)
  half(-24, 40)(along, `${at}: studs along`, say)
  half(-24, 24)(out, `${at}: studs out`, say)
  whole(-60, 60)(up, `${at}: plates up`, say)
  whole(0, 3)(turn, `${at}: quarter turns`, say)
}
const HOIST = shape({
  id: WALL.id,
  kind: one(['hoist']),
  'name?': text(20),
  at: WALL.at,
  plates: WALL.plates,
  faces: one(SIDES),
  rail: whole(2, 16),
  'blocked?': list(whole(1, 16), 1, 8),
  tray: each(
    (v, at, say) => {
      if (typeof v !== 'string' || !PART_BY_ID.has(v)) say(`${at}: there is no piece called ${String(v)}`)
    },
    whole(1, 6),
    1,
    4,
  ),
  load: whole(1, 100_000),
  most: whole(1, 100_000),
  'center?': num(0.5, 16.5),
  'tolerance?': num(0.05, 8),
  lever: row(num(-12, 12), num(-12, 12)),
  'color?': color,
  'frame?': list(frame, 1, 24),
  'was?': list(text(20, /^[a-z0-9]+(-[a-z0-9]+)*$/), 1, 4),
  'looks?': LOOKS,
})
/** Whether a piece that stays is in the way of a stud: over it, or under the rail there. */
function covers(p: HoistSpec, f: Fixed) {
  const [id, , along, out, up, turn = 0] = f,
    { min, max } = boundsOf(PART_BY_ID.get(id)!, new Quaternion().setFromAxisAngle(UP, (turn * Math.PI) / 2)),
    // In studs along and out, and plates up, with the rail's own plate from -1 to 0.
    lo = [along + min.x / STUD, out + min.z / STUD, up + min.y / PLATE],
    hi = [along + max.x / STUD, out + max.z / STUD, up + max.y / PLATE],
    near = lo[1] < 0.99 && hi[1] > 0.01 && ((lo[2] < 0.99 && hi[2] > 0.01) || (lo[2] < -1.01 && hi[2] > -1.99))
  return near ? Array.from({ length: p.rail }, (_, n) => n + 1).filter(n => lo[0] < n - 0.01 && hi[0] > n - 0.99) : []
}
/** Everything wrong with a hoist, in plain words. Safe to give anything, from anyone. */
export function checkHoist(v: unknown, at: string): string[] {
  const out: string[] = []
  HOIST(v, at, s => out.push(s))
  if (out.length) return out
  const p = v as HoistSpec,
    blocked = p.blocked ?? []
  for (const n of blocked) if (n > p.rail) out.push(`${at}.blocked: the rail has no stud ${n}`)
  if (new Set(blocked).size < blocked.length) out.push(`${at}.blocked names a stud twice`)
  for (const id of Object.keys(p.tray)) {
    const d = PART_BY_ID.get(id)!
    if (!liftOf(id)) out.push(`${at}.tray: ${id} lifts nothing. Only pieces that lift go in a tray`)
    else if (d.w !== d.d) out.push(`${at}.tray: ${id} is not square, so it could go on two ways around`)
  }
  if (p.most < p.load) out.push(`${at}.most is less than load: nothing could raise it`)
  if ((p.center === undefined) !== (p.tolerance === undefined))
    out.push(`${at} needs center and tolerance together, or neither`)
  if (p.center !== undefined && p.center > p.rail + 0.5) out.push(`${at}.center is past the end of the rail`)
  // Half a stud lets the stud over its weight stand at the middle of what it raises.
  if (p.at.some(n => Math.abs((n * 2) / STUD - Math.round((n * 2) / STUD)) > 1e-6))
    out.push(`${at}.at is off the studs: use whole multiples of ${STUD / 2}`)
  out.push(...checkLooks(p, at))
  p.frame?.forEach((f, n) => {
    const on = covers(p, f).filter(s => !blocked.includes(s))
    if (on.length)
      out.push(`${at}.frame[${n}] is in the way of stud ${on[0]} of the rail: move it, or add the stud to blocked`)
  })
  return out
}
/** Whether a hoist that is sound otherwise can be raised with what is in its own tray. */
export function proveHoist(p: HoistSpec, at: string): string[] {
  const { answers, proved } = solve(p)
  if (!proved) return [`${at} has too many ways to lay its pieces to prove: give it a shorter rail or a smaller tray`]
  return answers ? [] : [`${at} cannot be raised with what is in its tray: change load, most, center or the tray`]
}
/** How many ways raise it, for whoever makes one. */
export function answersOf(p: HoistSpec) {
  const { answers, enough, sets } = solve(p)
  return `${answers} of ${enough} ways with enough lift raise it, with ${sets.length} ${sets.length === 1 ? 'set' : 'sets'} of pieces`
}
