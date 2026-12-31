import { Quaternion, Vector3 } from 'three'
import type { Edge, FlyKeys, PartRecord } from './build.ts'
import { copyKeys } from './build/records.ts'
import { boundsOf, def, isColor, PART_BY_ID, shapePoints, type PartDef } from './catalog.ts'
import type { Shape } from './catalog/types.ts'
import { PLATE, STUD } from './units.ts'

type Three = [number, number, number]
export interface KitPart {
  def: string
  color: number
  pos: Three
  quat: [number, number, number, number]
  ground?: number
  up?: boolean
  channel?: number
  keys?: FlyKeys
}
/** Everything standing on a jack, the jack included, measured from the jack's foot. Edges go by place in the list. */
export interface KitBuild {
  parts: KitPart[]
  edges: [number, number, number, number, number, Edge['kind']][]
}
/** A build the player has saved to put down again whole. */
export interface Kit extends KitBuild {
  id: string
  name: string
  at: number
}

export const NAME = 28
export const tidyName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME)
/** The furthest a piece may be from the jack, in meters. Beyond any real build, and near enough to count the studs under it. */
const FAR = 500
const within = (a: unknown, n: number, most: number) =>
  Array.isArray(a) && a.length === n && a.every(v => Number.isFinite(v) && Math.abs(v) <= most)
const whole = (n: unknown, least: number, most: number) =>
  Number.isInteger(n) && (n as number) >= least && (n as number) <= most
/** A key saved before it could have several channels is a bare number. */
export const isKeys = (k: unknown) =>
  !!k &&
  typeof k === 'object' &&
  Object.entries(k).every(
    ([key, v]) => ['w', 'a', 's', 'd'].includes(key) && [v].flat().length < 10 && [v].flat().every(n => whole(n, 1, 9)),
  )
const isPiece = (p: KitPart) =>
  !!p &&
  PART_BY_ID.has(p.def) &&
  isColor(p.color) &&
  within(p.pos, 3, FAR) &&
  within(p.quat, 4, 1.01) &&
  Math.abs(Math.hypot(...p.quat) - 1) < 0.01 &&
  (p.ground === undefined || whole(p.ground, 0, 1e4)) &&
  (p.up === undefined || typeof p.up === 'boolean') &&
  (p.channel === undefined || whole(p.channel, 1, 9)) &&
  (p.keys === undefined || isKeys(p.keys))
/** Whether these are pieces that `may` be in such a build, and joins between them. */
export function isBuild(k: unknown, may: (d: PartDef) => boolean): k is KitBuild {
  const x = k as KitBuild
  return (
    !!x &&
    Array.isArray(x.parts) &&
    Array.isArray(x.edges) &&
    x.parts.every(p => isPiece(p) && may(def(p.def))) &&
    x.edges.every(
      e =>
        Array.isArray(e) &&
        whole(e[0], 0, x.parts.length - 1) &&
        whole(e[2], 0, x.parts.length - 1) &&
        whole(e[1], 0, def(x.parts[e[0]].def).links - 1) &&
        whole(e[3], 0, def(x.parts[e[2]].def).links - 1) &&
        whole(e[4], 1, 1000) &&
        ['stud', 'clip', 'pin'].includes(e[5]),
    )
  )
}
/** Whether something read back from storage can be built. */
export function isKit(k: unknown): k is Kit {
  const x = k as Kit
  return (
    isBuild(k, d => !d.game) &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    x.parts.some(p => def(p.def).jack) &&
    x.parts.some(p => !def(p.def).jack)
  )
}
/** The same build with only what a build is made of, so that nothing else somebody sent gets into the world. */
export const tidyKit = (k: KitBuild): KitBuild => ({
  parts: k.parts.map(({ def, color, pos, quat, ground, up, channel, keys }) => ({
    def,
    color,
    pos: [...pos],
    quat: [...quat],
    ...(ground ? { ground } : {}),
    ...(up === undefined ? {} : { up }),
    ...(channel ? { channel } : {}),
    ...(keys ? { keys: copyKeys(keys) } : {}),
  })),
  edges: joins(k.edges),
})
/** Each join once, whichever way around it is written, and none of a piece to itself: a build has no use for more, and a world would keep them all. */
function joins(edges: KitBuild['edges']): KitBuild['edges'] {
  const seen = new Set<string>(),
    out: KitBuild['edges'] = []
  for (const [a, i, b, j, studs, kind] of edges) {
    const first = a < b || (a === b && i < j),
      key = first ? `${a}.${i}-${b}.${j}${kind}` : `${b}.${j}-${a}.${i}${kind}`
    if ((a === b && i === j) || seen.has(key)) continue
    seen.add(key)
    out.push([a, i, b, j, studs, kind])
  }
  return out
}
export const weight = (k: KitBuild) => k.parts.reduce((s, p) => s + (def(p.def).jack ? 0 : def(p.def).mass), 0)
/** What to call it until the player says otherwise: the first free name of its sort. */
export function suggest(k: KitBuild, taken: string[]) {
  const has = (f: (d: ReturnType<typeof def>) => unknown) => k.parts.some(p => f(def(p.def)))
  const sort = has(d => d.marine)
      ? 'Boat'
      : has(d => d.seat)
        ? has(d => d.lift)
          ? 'Flyer'
          : has(d => d.wheel)
            ? 'Car'
            : 'Machine'
        : 'Build',
    used = new Set(taken.map(t => t.toLowerCase()))
  let name = sort
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${sort} ${n}`
  return name
}

/** A saved build turned some number of quarter turns, ready to be tried in places. */
export class Plan {
  readonly parts: (Omit<PartRecord, 'id'> & { ground: number; up?: boolean })[]
  readonly min = new Vector3(Infinity, Infinity, Infinity)
  readonly max = new Vector3(-Infinity, -Infinity, -Infinity)
  /** How far the build will drop when the jack comes away on level ground. */
  readonly drop: number
  /** The lowest thing over each stud of ground. */
  private readonly under = new Map<string, { x: number; z: number; y: number }>()
  readonly kit: KitBuild
  readonly turns: number
  constructor(kit: KitBuild, turns = 0) {
    this.kit = kit
    this.turns = turns
    const c = [1, 0, -1, 0][turns & 3],
      s = [0, 1, 0, -1][turns & 3],
      q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ((turns & 3) * Math.PI) / 2)
    this.parts = kit.parts.map(p => ({
      def: p.def,
      color: p.color,
      ground: p.ground ?? 0,
      up: p.up,
      channel: p.channel,
      keys: p.keys,
      pos: new Vector3(p.pos[0] * c + p.pos[2] * s, p.pos[1], p.pos[2] * c - p.pos[0] * s),
      quat: q.clone().multiply(new Quaternion(...p.quat).normalize()),
    }))
    let drop = Infinity
    for (const p of this.parts) {
      const piece = def(p.def),
        b = boundsOf(piece, p.quat)
      b.min.add(p.pos)
      b.max.add(p.pos)
      if (!piece.jack) drop = Math.min(drop, b.min.y)
      this.min.min(b.min)
      this.max.max(b.max)
      const cell = (v: number, up: number) => Math.floor(v / STUD + up)
      for (let i = cell(b.min.x, 0.1); i <= cell(b.max.x, -0.1); i++)
        for (let k = cell(b.min.z, 0.1); k <= cell(b.max.z, -0.1); k++) {
          const key = `${i},${k}`,
            u = this.under.get(key)
          if (!u) this.under.set(key, { x: (i + 0.5) * STUD, z: (k + 0.5) * STUD, y: b.min.y })
          else if (b.min.y < u.y) u.y = b.min.y
        }
    }
    this.drop = Number.isFinite(drop) ? Math.max(0, drop) : 0
  }
  /** How high the jack's foot must be for everything to clear the ground, and how far that leaves it in the air. */
  rest(heightAt: (x: number, z: number) => number, x: number, z: number) {
    let y = -Infinity
    for (const u of this.under.values()) y = Math.max(y, heightAt(x + u.x, z + u.z) - u.y)
    y = Math.ceil(y / PLATE - 0.05) * PLATE
    return { y, gap: y - heightAt(x, z) }
  }
}

/** Loose lots that a build may come in, the jack aside. Built by hand it is one. */
const LOTS = 4
/** How many pieces may reach into the same small space. Shapes are rough, so a wheel shares some with its arch, and a seat with its hull. */
const SHARED = 4
/** Small spaces looked at before a build is too big to be checked. */
const MOST = 1_500_000
/** A number greater than any count of pieces, to keep two numbers in one. */
const PIECES = 2 ** 21
const boxes = new Map<Shape, [Vector3, Vector3]>()
/** The box around a shape, in its piece's own space. */
function boxOf(s: Shape) {
  let b = boxes.get(s)
  if (!b) {
    b = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)]
    for (const p of shapePoints(s)) {
      b[0].min(p)
      b[1].max(p)
    }
    boxes.set(s, b)
  }
  return b
}
/** How many loose lots a build is in without its jack, and the most pieces that reach into one small space. */
export function crowding(plan: Plan, most = Infinity) {
  const { parts, min, max } = plan,
    jack = parts.map(p => !!def(p.def).jack),
    lot = parts.map((_, i) => i),
    of = (i: number) => {
      while (lot[i] !== i) i = lot[i] = lot[lot[i]]
      return i
    }
  for (const [a, , b] of plan.kit.edges) if (!jack[a] && !jack[b]) lot[of(a)] = of(b)
  const lots = parts.filter((_, i) => !jack[i] && of(i) === i).length,
    ny = Math.ceil((max.y - min.y) / PLATE) + 2,
    nz = Math.ceil((max.z - min.z) / STUD) + 2,
    cells = new Map<number, number>(),
    v = new Vector3()
  let shared = 0,
    looked = 0
  for (let n = 0; n < parts.length; n++) {
    if (jack[n]) continue
    const p = parts[n]
    for (const s of def(p.def).shapes) {
      const [lo, hi] = boxOf(s),
        // One look into the middle of each stud by plate of it, so that pieces that only touch share nothing.
        across = Math.max(1, Math.round((hi.x - lo.x) / STUD)),
        up = Math.max(1, Math.round((hi.y - lo.y) / PLATE)),
        along = Math.max(1, Math.round((hi.z - lo.z) / STUD))
      if ((looked += across * up * along) > MOST) return { lots, shared: Infinity }
      for (let i = 0; i < across; i++)
        for (let j = 0; j < up; j++)
          for (let k = 0; k < along; k++) {
            v.set(
              lo.x + ((i + 0.5) / across) * (hi.x - lo.x),
              lo.y + ((j + 0.5) / up) * (hi.y - lo.y),
              lo.z + ((k + 0.5) / along) * (hi.z - lo.z),
            )
              .applyQuaternion(p.quat)
              .add(p.pos)
            const key =
                (Math.floor((v.x - min.x) / STUD) * ny + Math.floor((v.y - min.y) / PLATE)) * nz +
                Math.floor((v.z - min.z) / STUD),
              was = cells.get(key) ?? 0
            // The same piece again, by another of its shapes.
            if (was % PIECES === n + 1) continue
            const count = Math.floor(was / PIECES) + 1
            cells.set(key, count * PIECES + n + 1)
            if (count > shared && (shared = count) > most) return { lots, shared }
          }
    }
  }
  return { lots, shared }
}
/** Whether every wheel is on an axle, as the only pins there are. One that is pinned to anything else has nothing to hang from, and would stop the world. */
function onAxles({ parts, edges }: KitBuild) {
  const has = (n: number, link: number, type: 'pin' | 'hub') =>
    def(parts[n].def).connectors.some(c => c.link === link && c.type === type)
  return edges.every(
    ([a, i, b, j, , kind]) =>
      kind !== 'pin' || (has(a, i, 'pin') && has(b, j, 'hub')) || (has(a, i, 'hub') && has(b, j, 'pin')),
  )
}
/**
 * Why a build may not be put up, or an empty string. One that holds together, with its pieces beside each other as in anything built
 * by hand, may. It is asked of what a guest sends: hundreds of pieces in one place, each on its own, would push each other apart for
 * minutes and stop the world for everybody. It is asked of our `own` as well, which may be old or changed by hand: only its lots
 * are not counted, as they do no harm, and one too big to be looked through is let be.
 */
export function flaw(plan: Plan, own = false) {
  if (!onAxles(plan.kit)) return 'That build has a wheel that is not on an axle'
  const { lots, shared } = crowding(plan, SHARED)
  return (own ? shared > SHARED && shared < Infinity : shared > SHARED || lots > LOTS)
    ? 'That build’s pieces are loose or run through each other'
    : ''
}
export const holds = (plan: Plan) => !flaw(plan)
