/**
 * The hoists of a world: what anybody may put on their rails, what their levers do, and where they are drawn while a
 * lever is tried. Whoever runs the world decides, and tells the others. The rules are in `hoist.ts`, and one rail as it
 * stands is in `rig.ts`.
 */
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Act, Actor, Done } from '../act.ts'
import type { Group, Link, Part, Pose, Told } from '../build.ts'
import { PART_BY_ID, type PartDef } from '../catalog.ts'
import type { Sim } from '../sim.ts'
import type { Aim, Snap } from '../snap.ts'
import { sums, type HoistSpec, type Outcome } from './hoist.ts'
import {
  aimOn,
  fresh,
  lookRig,
  playing,
  poseOn,
  refusesOn,
  settle,
  shift,
  stirs,
  tryLever,
  tugOf,
  WAIT,
  type Rig,
} from './rig.ts'

/** A hoist, as its world knows it. */
export interface Hoist {
  /** `<destination>/<puzzle>`. */
  key: string
  spec: HoistSpec
  /** The middle of its rail. */
  at: Vector3
  /** Whether it has been raised. */
  readonly solved: boolean
  rig: Rig
}
/** How far from its lever anybody can pull it, in meters, with room for lag. */
export const ARM = 2.2
const LAG = 3
const finite = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every(Number.isFinite)

export class Hoists {
  readonly list: readonly Hoist[]
  /** Hear that a lever has been pulled, and what it did. */
  readonly listeners: ((hoist: Hoist, outcome: Outcome) => void)[] = []
  private readonly sim: Sim
  /** The bodies of what is fixed to a hoist that is off its place now. */
  private readonly swaying = new Map<Group, Rig>()
  /** A lever is thin, and it is there: nobody walks through it until it has gone up with its hoist, if it does. */
  private readonly posts = new Map<Rig, RAPIER_NS.Collider>()

  constructor(sim: Sim, list: readonly Hoist[]) {
    this.sim = sim
    this.list = list
    if (!list.length) return
    sim.build.listeners.push(e => this.heard(e))
    for (const { rig, spec } of list) {
      const { x, y, z } = rig.lever,
        // One with a dial has a broader foot.
        half = spec.looks ? 0.18 : 0.12,
        post = sim.physics.createCollider(
          sim.build.rapier.ColliderDesc.cuboid(half, 0.55, half).setTranslation(x, y + 0.55, z),
        )
      sim.terrain.solid.add(post.handle)
      this.posts.set(rig, post)
    }
  }
  of(key: string) {
    return this.list.find(h => h.key === key)
  }
  /** The hoist that a piece is on or is a piece of, while it has still to be raised. */
  rigOf(part: Part) {
    const { build } = this.sim
    return this.list.find(h => !h.solved && (fresh(build, h.rig).members.has(part) || h.rig.parts.has(part)))
  }
  /** Why a piece cannot go there, if that is on a hoist: `refusesOn` says what is asked. Nothing for anywhere else. */
  refuses(d: PartDef, pose: Pose, clip?: Link | null, but?: Part): string {
    const { build, time } = this.sim
    for (const h of this.list) {
      if (h.solved || h.at.distanceToSquared(pose.pos) > 900) continue
      const why = refusesOn(build, h.rig, time, d, pose, clip, but)
      if (why) return why
    }
    return ''
  }
  /** Where the piece in hand is meant to go, for one from the tray of the hoist that is pointed at: `aimOn` says where. */
  aim(d: PartDef, aim: Aim | null): Aim | null {
    const h = aim?.link && this.list.length ? this.rigOf(aim.link.part) : undefined
    return h && aim ? aimOn(h.rig, d, aim) : aim
  }
  /** The same place for a piece, refused where a hoist says no: shown, with the reason. */
  checked(d: PartDef, snap: Snap | null): Snap | null {
    if (!snap?.valid || snap.action !== 'place' || snap.group || !this.list.length) return snap
    const reason = this.refuses(d, snap.world, snap.clip === 'ground' ? null : snap.clip)
    return reason ? { ...snap, valid: false, reason } : snap
  }
  /** Why a piece on a rail has to stay for now: its lever has just been pulled. */
  private held(part: Part | undefined) {
    const h = part && this.rigOf(part)
    return h && playing(h.rig, this.sim.time) ? WAIT : ''
  }
  /**
   * What a hoist has to say to something that a player asks for: why not, or null when it is none of its business and
   * the world goes on as it always does. Only the lever is done here. Safe to give anything, from anyone.
   */
  ask(who: Actor, a: Act): Done | null {
    if (!this.list.length) return null
    const { build } = this.sim
    let why = ''
    if (a.do === 'pull') {
      const h = typeof a.rig === 'string' ? this.of(a.rig) : undefined
      if (!h || who.seat || who.pos.distanceTo(h.rig.lever) > ARM + (who.here ? 0.5 : LAG))
        return { why: 'That can’t be done from here' }
      const was = build.actor
      build.actor = who.id
      try {
        return { why: this.pull(h) }
      } finally {
        build.actor = was
      }
    }
    if (a.do === 'place') {
      // Rails are fixed, so what goes on one is asked for in the world's own grid.
      const d = PART_BY_ID.get(a.def)
      if (!d || a.group || !finite(a.pos, 3) || !finite(a.quat, 4)) return null
      const clip = Array.isArray(a.clip) ? build.parts.get(a.clip[0])?.links[a.clip[1]] : null
      why = this.refuses(d, { pos: new Vector3(...a.pos), quat: new Quaternion(...a.quat) }, clip)
    } else if (a.do === 'move') {
      const p = build.parts.get(a.id)
      if (!p || !finite(a.by, 3)) return null
      const pose = build.worldPose(p.links[0])
      pose.pos.add(new Vector3(...a.by))
      why = this.held(p) || this.refuses(p.def, pose, null, p)
    } else if (a.do === 'remove') why = this.held(build.parts.get(a.id))
    return why ? { why } : null
  }
  /**
   * Pulls a lever, for whoever runs the world: why it does nothing, or nothing once it has. Everybody is told what it
   * did. When the thing rises its puzzle is solved, and the rail and what lifted it leave the world with it.
   */
  pull(h: Hoist): string {
    const { build, terrain, time } = this.sim,
      { rig } = h,
      { why, outcome } = tryLever(build, rig, time, h.solved)
    if (!outcome) return why
    const up = outcome === 'up',
      gone = up ? [...rig.parts, ...rig.on.map(o => o.part)] : []
    if (up) terrain.solve([...terrain.solved, h.key])
    build.pulled({ type: 'pull', rig: h.key, outcome, on: rig.on.map(o => [o.id, o.color, o.at]) }, gone)
    return ''
  }
  /** A lever has been pulled, here or in the world that this one copies. What was on the rail then is what it plays with. */
  private heard(e: Told) {
    if (e.type !== 'pull') return
    const h = this.of(e.rig)
    if (!h) return
    const { rig } = h,
      { balloons } = this.sim.vehicles,
      left = [...rig.on],
      lifted = e.on.flatMap(([id, color, at]) => {
        const def = PART_BY_ID.get(id)
        if (!def) return []
        // As it stood here, if it did. A copy of the world may hear of the lever before it has seen the piece.
        const n = left.findIndex(o => o.id === id && o.at === at),
          [seen] = n < 0 ? [] : left.splice(n, 1),
          spread = seen && def.p ? balloons.get(seen.part.id)?.spread.clone() : undefined
        return [{ ...(seen ? { pos: seen.pos, quat: seen.quat } : poseOn(rig, def, at)), id, at, def, color, spread }]
      })
    rig.play = { outcome: e.outcome, at: this.sim.time, lifted, ...sums(h.spec, lifted) }
    if (e.outcome === 'up' && !h.spec.looks?.stands) this.posts.get(rig)?.setEnabled(false)
    for (const f of this.listeners) f(h, e.outcome)
  }
  /** Reads the rails again. Whoever runs the world lets the pieces on them stand as they do in use, though a rail is fixed: they lift nothing there. */
  look() {
    for (const { rig } of this.list) {
      lookRig(this.sim.build, rig)
      if (!this.sim.mirror) for (const { part } of rig.on) part.up = true
    }
  }
  /** Lets each hoist lean toward its heavy side, and notes which bodies are drawn off their places. */
  step(dt: number) {
    if (!this.list.length) return
    this.swaying.clear()
    for (const { rig, solved, spec } of this.list) {
      rig.moving = stirs(rig, this.sim.time, settle(rig, solved, dt))
      if (rig.moving || rig.lean || (rig.door?.open ?? 0) > 0) for (const g of rig.groups) this.swaying.set(g, rig)
      const post = this.posts.get(rig)!,
        there = !solved || !!spec.looks?.stands
      if (post.isEnabled() !== there) post.setEnabled(there)
    }
  }
  /** The bodies that are drawn somewhere else than a moment ago: whoever draws them has to look again. */
  *stirring() {
    for (const [g, rig] of this.swaying) if (rig.moving) yield g
  }
  /** How hard a balloon on a rail hauls at it, from 0 to about 1, while its lever is tried. */
  tug(g: Group) {
    const rig = this.swaying.get(g)
    return rig?.play ? tugOf(rig, this.sim.time) : 0
  }
  /** Where a body that is fixed to a hoist is drawn: with the thing that the hoist raises. Whether it is anywhere but where it stands. */
  drawn(g: Group, pos: Vector3, quat: Quaternion) {
    const rig = this.swaying.get(g)
    if (rig) shift(rig, this.sim.time, pos, quat)
    return !!rig
  }
}
