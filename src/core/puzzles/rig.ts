/**
 * A hoist as it stands in a world: what is on its rail now, what the lever would do, and how the thing it raises is
 * drawn while the lever is tried. The rules themselves are in `hoist.ts`.
 */
import { Quaternion, Vector3 } from 'three'
import type { BuildWorld, Group, Link, Part, Pose } from '../build.ts'
import type { PartDef } from '../catalog.ts'
import { footAt, type Door } from '../terrain/doors.ts'
import type { Aim } from '../snap.ts'
import type { Laid } from './wall.ts'
import { PLATE, STUD } from '../units.ts'
import {
  hangs,
  hoistPieces,
  judge,
  leftIn,
  level,
  railOf,
  sums,
  type HoistSpec,
  type Lifting,
  type Outcome,
} from './hoist.ts'

/** A lifting piece as it stood on a rail. */
export interface Stood extends Lifting {
  def: PartDef
  color: number
  pos: Vector3
  quat: Quaternion
  /** Of a balloon that the lever sent up: where its envelope floated, from its pod. */
  spread?: Vector3
}
/** One that stands there now. */
export interface Lifter extends Stood {
  part: Part
}
/** One pull of the lever that did something. */
export interface Play {
  outcome: Outcome
  /** The time of the world when the lever was pulled. */
  at: number
  /** What was on the rail then. */
  lifted: Stood[]
  lift: number
  off: number
}
export interface Rig {
  key: string
  spec: HoistSpec
  /** The middle of the top of each stud in the world, the first being stud 1. */
  studs: Vector3[]
  /** Toward whoever builds on it, and from their left to their right. */
  out: Vector3
  right: Vector3
  /** How a piece is turned that runs along it. */
  quat: Quaternion
  /** The foot of its lever. */
  lever: Vector3
  /** The point on the rail that it tips about: over its weight. */
  pivot: Vector3
  /** What it raises: the door that it opens. */
  door?: Door
  /** Half the width of what tips, in meters, and how far to the right of its middle `pivot` is. */
  half: number
  aside: number
  /** How far its foot stands under the floor in front of it. */
  sunk: number
  /** Its own pieces where they stand until it is raised: the plates of its rail first, so many of them. */
  pieces: Laid[]
  plates: number
  /** Where each of them is looked for, by one of its studs or tubes. */
  probes: { def: PartDef; pos: Vector3 }[]
  /** The revision of the build that all below was read from. */
  seen: number
  /** The pieces that count, from the left. */
  on: Lifter[]
  /** Everything of other people's that is on or under each stud. */
  held: Map<number, Part[]>
  left: Record<string, number>
  lift: number
  /** Studs that the middle of the lift is to the right of the weight. */
  off: number
  /** Pieces fixed to it that do not count. The lever does nothing until they are gone. */
  stray: number
  /** Its own pieces that stand, those of them that are its rail, everything that holds on to them, and the bodies of all that. */
  parts: Set<Part>
  rail: Part[]
  members: Set<Part>
  groups: Set<Group>
  play: Play | null
  /** How far it leans now toward its heavy side, in radians: the right side up is more than nothing. */
  lean: number
  /** Whether it is drawn somewhere else than a moment ago. */
  moving: boolean
}

/** Seconds that each outcome plays for. Rising takes as long as its door, and then the pieces let go. */
export const LASTS = { short: 2.4, over: 2.6, tilt: 3 } as const
export const LET_GO = 3.2
/** How high its light end stands at rest when the lift is two studs off, in meters. Its heavy end never goes below where it stands. */
const LEAN = 0.12
/**
 * What each wrong try looks like, in meters over the floor in front: how far a load of half a metric ton that is too heavy is strained up, how far
 * one jumps into its stops, and how much higher one end comes than the other before it binds: a tenth of its width, and never more than `HIGH`.
 */
const STRAIN = 0.21,
  JUMP = 0.4,
  TIP = 0.1,
  HIGH = 0.45
/** Seconds after the lever at which too much lift knocks it against its stops, and is let down: the recorded sound has them there. */
const KNOCK = 0.2,
  LET_DOWN = 1.1
export const NOT_TRAY = 'Use a lifting piece from this rig’s tray',
  NO_MORE = 'This rig’s tray has no more of those',
  ON_RAIL = 'Lifting pieces go on the rail itself',
  SQUARE = 'Set it square on free studs of the rail',
  TAKEN = 'That stud of the rail is taken',
  WAIT = 'Wait until it has settled',
  STRAY = 'Clear the rail: something on it is not from its tray',
  RAISED = 'It is up already'

/** A hoist where its destination stands. `high` says how high the ground is, for the foot of its lever. */
export function makeRig(
  key: string,
  spec: HoistSpec,
  x: number,
  z: number,
  doors: readonly Door[],
  high: (x: number, z: number) => number,
): Rig {
  const rail = railOf(spec, x, z),
    door = doors.find(d => d.opens === key && d.rises),
    { back, picture } = hoistPieces(spec, x, z),
    pieces = [...back, ...picture],
    lx = x + spec.at[0] + spec.lever[0],
    lz = z + spec.at[1] + spec.lever[1],
    floor = high(lx, lz),
    pivot = rail.stud(spec.center ?? (spec.rail + 1) / 2),
    half = Math.max((spec.rail * STUD) / 2, (door?.size[0] ?? 0) / 2)
  return {
    key,
    spec,
    studs: Array.from({ length: spec.rail }, (_, n) => rail.stud(n + 1)),
    out: rail.out,
    right: rail.right,
    quat: rail.quat(),
    lever: new Vector3(lx, floor, lz),
    pivot,
    door,
    half,
    aside: door ? new Vector3(door.x, 0, door.z).sub(pivot).dot(rail.right) * -1 : 0,
    sunk: door ? Math.max(0, floor - door.y) : 0,
    pieces,
    plates: back.length - (spec.frame?.length ?? 0),
    probes: pieces.map(({ def, pose }) => ({
      def,
      pos: def.connectors[0].pos.clone().applyQuaternion(pose.quat).add(pose.pos),
    })),
    seen: -1,
    on: [],
    held: new Map(),
    left: { ...spec.tray },
    lift: 0,
    off: 0,
    stray: 0,
    parts: new Set(),
    rail: [],
    members: new Set(),
    groups: new Set(),
    play: null,
    lean: 0,
    moving: false,
  }
}

/** Where a piece of its tray goes whose middle is over stud `at`: on the rail, or under it for one that hangs. One that is deeper than the rail stands out toward whoever builds. */
export function poseOn(rig: Rig, def: PartDef, at: number): Pose {
  const pos = rig.studs[0]
    .clone()
    .addScaledVector(rig.right, (at - 1) * STUD)
    .addScaledVector(rig.out, ((def.d - 1) / 2) * STUD)
  if (hangs(def)) pos.y -= (1 + def.h) * PLATE
  return { pos, quat: rig.quat.clone() }
}

const _under = new Vector3()
/** Reads what is on the rail from what is built. Anybody can: it changes nothing. */
export function lookRig(build: BuildWorld, rig: Rig) {
  const { spec } = rig,
    index = build.worldIndex,
    over = new Map<Part, number[]>(),
    blocked = spec.blocked ?? []
  rig.seen = build.revision
  rig.parts = new Set()
  rig.members = new Set()
  rig.groups = new Set()
  rig.held = new Map()
  rig.rail = []
  rig.probes.forEach(({ def, pos }, n) =>
    index.near(pos, 0.02, r => {
      const { part } = r.link
      if (!part.kept || part.def !== def || rig.parts.has(part)) return
      rig.parts.add(part)
      if (n < rig.plates) rig.rail.push(part)
    }),
  )
  for (const p of rig.parts)
    if (!rig.members.has(p))
      for (const l of build.mechanism(p.links[0])) {
        rig.members.add(l.part)
        rig.groups.add(l.group)
      }
  const found = (part: Part, n: number) => {
    if (part.kept) return
    over.set(part, [...(over.get(part) ?? []), n])
    rig.held.set(n, [...(rig.held.get(n) ?? []), part])
  }
  rig.studs.forEach((top, i) => {
    if (blocked.includes(i + 1)) return
    // What stands on the stud, and what hangs under it by studs of its own.
    index.near(top, 0.03, r => {
      if (r.type === 'tube' && r.dir.y < -0.99) found(r.link.part, i + 1)
    })
    index.near(_under.copy(top).setY(top.y - PLATE), 0.03, r => {
      if (r.type === 'stud' && r.dir.y > 0.99) found(r.link.part, i + 1)
    })
  })
  const count: Record<string, number> = {}
  rig.on = []
  for (const [part, studs] of over) {
    const { def } = part,
      { id } = def
    studs.sort((a, b) => a - b)
    if (
      !(id in spec.tray) ||
      studs.length !== def.w ||
      studs.at(-1)! - studs[0] !== def.w - 1 ||
      studs.some(n => rig.held.get(n)!.length > 1) ||
      (count[id] = (count[id] ?? 0) + 1) > spec.tray[id]
    )
      continue
    const { pos, quat } = build.worldPose(part.links[0])
    rig.on.push({ id, at: (studs[0] + studs.at(-1)!) / 2, part, def, color: part.color, pos, quat })
  }
  rig.on.sort((a, b) => a.at - b.at)
  rig.stray = [...rig.members].filter(p => !p.kept && !rig.on.some(o => o.part === p)).length
  rig.left = leftIn(spec, rig.on)
  Object.assign(rig, sums(spec, rig.on))
}
/** The same, if anything has been built since. */
export function fresh(build: BuildWorld, rig: Rig) {
  if (rig.seen !== build.revision) lookRig(build, rig)
  return rig
}

/** When the foot of the thing leaves the floor or comes down on it again, in seconds after the lever: what lies there is stirred up. */
export const touches = (outcome: Outcome, { center }: Pick<HoistSpec, 'center'>) =>
  ({
    short: center === undefined ? HEAVES.map(h => h.to - 0.02) : [0.3, 1.9],
    over: [0.05, 2.15],
    tilt: [0.35, 2.55],
    up: [0.15],
  })[outcome]
/** How long a play lasts, in seconds. */
export const lasts = (rig: Rig, outcome: Outcome) =>
  outcome === 'up' ? (rig.door?.seconds ?? 0) + LET_GO : LASTS[outcome]
/** Whether the lever has been pulled and it has not settled yet. */
export const playing = (rig: Rig, time: number) => !!rig.play && time - rig.play.at < lasts(rig, rig.play.outcome)
/** What the lever would do now. */
export const verdict = (rig: Rig) => judge(rig.spec, rig.on)

/**
 * Why a piece cannot go there, or nothing. It is asked of whatever would stand on the rail, hang under it or hold on to
 * anything of the rig: only pieces from its tray, as many as it has, square on free studs. `but` is the piece itself,
 * when it is only being moved.
 */
export function refusesOn(
  build: BuildWorld,
  rig: Rig,
  time: number,
  d: PartDef,
  pose: Pose,
  clip?: Link | null,
  but?: Part,
) {
  const { spec } = fresh(build, rig),
    hits = new Set<number>(),
    at = new Vector3(),
    dir = new Vector3()
  for (const c of d.connectors) {
    if (c.type !== 'tube' && c.type !== 'stud') continue
    dir.copy(c.dir).applyQuaternion(pose.quat)
    if (c.type === 'tube' ? dir.y > -0.99 : dir.y < 0.99) continue
    at.copy(c.pos).applyQuaternion(pose.quat).add(pose.pos)
    if (c.type === 'stud') at.y += PLATE
    rig.studs.forEach((top, i) => {
      if (top.distanceToSquared(at) < 9e-4) hits.add(i + 1)
    })
  }
  if (!hits.size) {
    const mine = (l: Link | null | undefined) => !!l && l.part !== but && rig.members.has(l.part),
      holds = mine(clip) || build.connections(d, pose, build.worldIndex).some(c => mine(c.link))
    return !holds ? '' : d.id in spec.tray ? ON_RAIL : NOT_TRAY
  }
  if (playing(rig, time)) return WAIT
  if (!(d.id in spec.tray)) return NOT_TRAY
  const studs = [...hits].sort((a, b) => a - b)
  if (studs.length !== d.w || studs.at(-1)! - studs[0] !== d.w - 1 || studs.some(n => spec.blocked?.includes(n)))
    return SQUARE
  if (studs.some(n => rig.held.get(n)?.some(p => p !== but))) return TAKEN
  const there = new Set([...rig.held.values()].flat().filter(p => p !== but && p.def === d))
  return there.size >= spec.tray[d.id] ? NO_MORE : ''
}

const DOWN = new Vector3(0, -1, 0),
  UP = new Vector3(0, 1, 0)
/**
 * Where a piece of its tray is meant to go, for somebody who points at the rig with one in hand. The rail is thin and
 * low: its top is what counts, whichever side of it the crosshair is on, and a piece that hangs goes on its underside,
 * which nobody could point at from above. Pointing at a piece that is on the rail means the rail beside it.
 */
export function aimOn(rig: Rig, d: PartDef, aim: Aim): Aim {
  const on = aim.link?.part,
    under = hangs(d)
  if (!on || !(d.id in rig.spec.tray) || !rig.rail.length) return aim
  if (!under && rig.rail.includes(on) && aim.normal.y > 0.5) return aim
  // The place on the middle line of the rail, and the plate of the rail that it is on.
  const along = (p: Vector3) => p.clone().sub(rig.studs[0]).dot(rig.right),
    to = Math.max(0, Math.min(along(rig.studs.at(-1)!), along(aim.point))),
    point = rig.studs[0].clone().addScaledVector(rig.right, to),
    past = (plate: Part) => Math.abs(along(plate.links[0].pos) - to) - (plate.def.w * STUD) / 2,
    [plate] = [...rig.rail].sort((a, b) => past(a) - past(b))
  if (under) point.y -= PLATE
  return {
    point,
    normal: (under ? DOWN : UP).clone(),
    distance: aim.distance,
    link: plate.links[0],
    ground: false,
    ...(under ? { beneath: true } : {}),
  }
}

/** What the lift on the rail comes to, in the words of its read-out: so much short, so much too many, or enough. */
export function liftSays(spec: HoistSpec, lift: number) {
  return lift < spec.load
    ? `${spec.load - lift} kg short`
    : lift > spec.most
      ? `${lift - spec.most} kg too many`
      : 'Enough lift'
}
/** How far the middle of the lift is from the weight, in the same words. Nothing for a hoist that does not care, or an empty rail. */
export function balanceSays(spec: HoistSpec, lift: number, off: number) {
  if (spec.center === undefined || !lift) return ''
  return level(spec, off) ? 'Level' : `${Math.abs(off).toFixed(1)} studs too far ${off > 0 ? 'right' : 'left'}`
}
/**
 * The kind that comes to hand next from its tray: the first that it has some left of, in the order of its file, and for
 * whoever holds one of them the kind after that, round again from the last. Nothing from a tray that is empty.
 */
export function nextKind({ spec, left }: Pick<Rig, 'spec' | 'left'>, held?: string): string | undefined {
  const kinds = Object.keys(spec.tray).filter(id => left[id] > 0)
  return kinds[(kinds.indexOf(held ?? '') + 1) % kinds.length]
}
/** Why the lever does nothing now, or what it does. */
export function tryLever(
  build: BuildWorld,
  rig: Rig,
  time: number,
  solved: boolean,
): { why: string; outcome?: Outcome } {
  fresh(build, rig)
  if (solved) return { why: RAISED }
  if (playing(rig, time)) return { why: WAIT }
  if (rig.stray) return { why: STRAY }
  return { why: '', outcome: verdict(rig) }
}

const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
/** Up over the first part of a play, held, and down again by its end: from 0 to 1 and back. */
const bump = (t: number, up: number, hold: number, end: number) =>
  t < hold ? smooth(t / up) : 1 - smooth((t - hold) / (end - hold))
/** How far a rig leans at rest: toward the side with less lift, and more the more lift there is. */
function leaning(rig: Rig, solved: boolean) {
  const { spec, lift, off } = rig
  if (solved || spec.center === undefined || !lift) return 0
  return (LEAN / (2 * rig.half)) * Math.max(-1, Math.min(1, off / 2)) * Math.min(1, lift / spec.load)
}
/** Moves its lean a little nearer to where it belongs. Whether it is still on the way. */
export function settle(rig: Rig, solved: boolean, dt: number) {
  const want = leaning(rig, solved)
  rig.lean += (want - rig.lean) * Math.min(1, dt * 5)
  if (Math.abs(want - rig.lean) < 1e-5) rig.lean = want
  return rig.lean !== want
}
/** The heavier a thing is, the less it is moved. */
const less = (load: number) => (500 / load) ** 0.2
const wave = (t: number, often: number) => Math.sin(t * often * 2 * Math.PI)
/** What is too heavy and has no light end is heaved up by one side and then the other, in radians, and dropped on its foot each time. */
const HEAVE = 0.13,
  HEAVES = [
    { from: 0.22, to: 0.98, way: 1 },
    { from: 0.98, to: 1.72, way: -1 },
    { from: 1.72, to: 2.12, way: 0.3 },
  ]
/** Slowly up, a shudder at the top where it will come no farther, and down as fast as it falls. */
function heaved(t: number) {
  const h = HEAVES.find(h => t >= h.from && t < h.to)
  if (!h) return 0
  const k = (t - h.from) / (h.to - h.from),
    up = k < 0.75 ? smooth(k / 0.6) : 1 - ((k - 0.75) / 0.25) ** 2,
    held = Math.max(0, 1 - Math.abs(k - 0.62) / 0.2)
  return h.way * HEAVE * up * (1 + 0.07 * held * wave(t, 9))
}
/** How high it jumps, in meters from where it stands. Its stops hold it there. */
export const jumpOf = ({ spec, sunk }: Pick<Rig, 'spec' | 'sunk'>) => sunk + JUMP * less(spec.load)
/** Up and into its stops, thrown back by them, and let down: 1 is where they stand, and a little more is into them. */
function jumped(t: number) {
  if (t < KNOCK) return (t / KNOCK) ** 1.4
  const since = t - KNOCK
  return (1 + 0.24 * Math.exp(-4.5 * since) * wave(since, 3)) * (1 - smooth((t - LET_DOWN) / (LASTS.over - LET_DOWN)))
}
/**
 * How the thing is drawn off its place while the lever is tried, and all that is fixed to it with it: meters up, and
 * radians about the line out of the rail through `pivot`, the right side up being more than nothing. It strains,
 * shudders and sags back, jumps against its stops and is let down, or one side comes up, binds and sinks back. A foot that stands lower
 * than the floor in front comes up that much more, so that what shows under it is the same. Rising is its door's.
 */
export function swayOf(rig: Rig, time: number) {
  const p = rig.play,
    { half, sunk, aside } = rig,
    t = p ? time - p.at : -1
  let rise = 0,
    tilt = rig.lean,
    shake = 0
  if (p && t >= 0 && p.outcome === 'short' && t < LASTS.short && rig.spec.center === undefined) tilt += heaved(t)
  else if (p && t >= 0 && p.outcome === 'short' && t < LASTS.short) {
    const k = bump(t, 0.5, 1.5, LASTS.short)
    rise =
      k * (sunk + STRAIN * less(rig.spec.load) * (0.7 + 0.3 * Math.min(1, p.lift / rig.spec.load)) + 0.012 * wave(t, 7))
    shake = (k * 0.04 * wave(t, 5.3)) / half
  } else if (p && t >= 0 && p.outcome === 'over' && t < LASTS.over) {
    rise = jumpOf(rig) * jumped(t)
    if (t > KNOCK) shake = ((0.07 * Math.exp(-3.6 * (t - KNOCK))) / half) * wave(t - KNOCK, 4.6)
  } else if (p && t >= 0 && p.outcome === 'tilt' && t < LASTS.tilt) {
    // It goes up by fits and starts, and judders where it binds.
    const k = bump(t, 0.9, 1.7, LASTS.tilt),
      bound = t > 0.8 ? 0.09 * Math.exp(-3 * (t - 0.8)) * wave(t - 0.8, 6) : 0.1 * k * (1 - k) * wave(t, 5)
    rise = sunk * k
    tilt += Math.sign(p.off) * Math.min(TIP, HIGH / (2 * half)) * k * (1 + bound)
  }
  // It tips about the weight, and comes up by as much as its low end would go down.
  return { rise: rise + Math.abs(tilt) * (half + Math.sign(tilt) * aside), tilt: tilt + shake }
}
/** How far it is into its stops now, in meters. */
export const pressed = (rig: Rig, time: number) =>
  rig.play?.outcome === 'over' ? Math.max(0, swayOf(rig, time).rise - jumpOf(rig) - Math.abs(rig.lean) * rig.half) : 0
/** How hard what lifts it pulls while a lever is tried, from 0 to about 1: balloons are drawn out and up by it, and tremble. */
export function tugOf(rig: Rig, time: number) {
  const p = rig.play,
    t = p ? time - p.at : -1
  if (!p || t < 0 || p.outcome === 'up' || t >= LASTS[p.outcome]) return 0
  // Too much lift slackens as the thing flies up after it, and hauls again once the stops hold that.
  if (p.outcome === 'over') return smooth(t / 0.12) * (1 - smooth((t - LET_DOWN) / 1)) * (0.3 + 0.12 * wave(t, 2.6))
  const k = p.outcome === 'short' ? bump(t, 0.28, 1.5, LASTS.short) : bump(t, 0.5, 1.7, LASTS.tilt)
  return k * (0.9 + 0.1 * wave(t, 4.3))
}
/** Whether it is drawn anywhere but where it stands: a play is on, its door is on the way, or it is still settling. */
export const stirs = (rig: Rig, time: number, settling: boolean) =>
  settling ||
  (!!rig.play && rig.play.outcome !== 'up' && time - rig.play.at < LASTS[rig.play.outcome]) ||
  (!!rig.door && rig.door.open > 0 && rig.door.open < 1)
/** How far its door has taken it from where it stands, in meters up. */
export const carried = (rig: Rig) => (rig.door ? footAt(rig.door) - rig.door.y : 0)
const _turn = new Quaternion(),
  _at = new Vector3()
/** Where something that is fixed to the rig is drawn, given where it stands: the pose of a body that stood at nothing. */
export function shift(rig: Rig, time: number, pos: Vector3, quat: Quaternion) {
  const { rise, tilt } = swayOf(rig, time)
  _turn.setFromAxisAngle(rig.out, tilt)
  quat.copy(_turn)
  pos.copy(rig.pivot).sub(_at.copy(rig.pivot).applyQuaternion(_turn))
  pos.y += rise + carried(rig)
}
