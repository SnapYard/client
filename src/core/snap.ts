import { Quaternion, Vector3 } from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { BuildWorld, Group, Link, Pose } from './build.ts'
import { NO_BUILDING } from './build/grid.ts'
import { tightBounds } from './build/shapes.ts'
import { glues, needsStuds, type PartDef } from './catalog.ts'
import { nearestAxis, type Orientation } from './orientation.ts'
import { center } from './snap/center.ts'
import { flush } from './snap/flush.ts'
import { toWorld } from './snap/frame.ts'
import { lie } from './snap/lie.ts'
import { meant } from './snap/meant.ts'
import { pointed } from './snap/pointed.ts'
import { afloat, refusal } from './snap/refusal.ts'
import { spots } from './snap/spots.ts'
import { coversTreads, extend } from './snap/stairs.ts'
import { solveWheel } from './snap/wheel.ts'
import { STUD } from './units.ts'

export interface Aim {
  point: Vector3
  normal: Vector3
  distance: number
  link: Link | null
  ground: boolean
  /** One of the island's own buildings, by place in its list, that stands whole. */
  building?: number
  /** An underside that stands for the top or the side pointed at: what hangs there goes wholly beneath it. */
  beneath?: boolean
}
export interface Snap {
  /** Pose in the frame of `group`, or in the world grid when group is null. */
  pose: Pose
  world: Pose
  group: Group | null
  clip: Link | 'ground' | null
  valid: boolean
  reason: string
  studs: number
  /** `none` where the piece is only shown, to say why it cannot go there. */
  action: 'place' | 'lift' | 'none'
}

/** Finds where a piece goes that somebody points somewhere with. Each step of it is a file in snap/. */
export class Snapper {
  private last = new Vector3(1e9, 0, 0)
  readonly build: BuildWorld
  private readonly ray: RAPIER_NS.Ray
  constructor(build: BuildWorld) {
    this.build = build
    this.ray = new build.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 })
  }

  /** What a line of sight meets first: `snap/pointed.ts`. */
  aim(origin: Vector3, dir: Vector3, reach: number, ignore?: (c: RAPIER_NS.Collider) => boolean): Aim | null {
    return pointed(this.build, this.ray, origin, dir, reach, ignore)
  }

  solve(
    d: PartDef,
    orientation: Orientation,
    aim: Aim | null,
    origin: Vector3,
    dir: Vector3,
    reach: number,
    ignore?: (c: RAPIER_NS.Collider) => boolean,
  ): Snap | null {
    if (d.wheel) {
      const snap = solveWheel(this.build, d, origin, dir, Math.min(reach, (aim?.distance ?? reach) + 1.2), ignore)
      if (snap) return snap
    }
    const b = this.build,
      bush = aim?.building !== undefined && !!b.terrain?.bushes.has(aim.building)
    // Water, a pier, a rock: nothing can be built on them, and the piece is shown there to say so.
    if (!aim || (!aim.link && !aim.ground && !(bush && aim.normal.y > 0.9))) {
      const why = !aim ? 'Nothing to hold on to here' : bush ? 'Build on top of the bush' : 'You can’t build on this'
      return refusal(d, orientation.quaternion(), aim ?? afloat(b, origin, dir, reach), why)
    }
    // An axle pointed at the top of what a jack holds up belongs beneath it at that spot, where there is room.
    if (d.axle && aim.link && aim.normal.y > 0.9 && !aim.link.part.def.jack && b.jacksOf(aim.link).length) {
      const beneath = this.fit(d, orientation, aim, bush, ignore, true)
      if (beneath?.valid && beneath.studs) return beneath
    }
    return this.fit(d, orientation, aim, bush, ignore)
  }

  /** Where the piece goes on the ground or on the piece pointed at: on the studs closest to there, or else flush against it. */
  private fit(
    d: PartDef,
    orientation: Orientation,
    aim: Aim,
    bush: boolean,
    ignore?: (c: RAPIER_NS.Collider) => boolean,
    beneath = false,
  ): Snap | null {
    const b = this.build
    const group = aim.link && !b.onGrid(aim.link.group) ? aim.link.group : null
    const p = aim.point.clone(),
      n = aim.normal.clone()
    if (group) {
      const t = group.body.translation(),
        r = group.body.rotation(),
        inv = new Quaternion(r.x, r.y, r.z, r.w).invert()
      p.sub(t as Vector3).applyQuaternion(inv)
      n.applyQuaternion(inv)
    }
    const flat = nearestAxis(n)
    if (aim.ground && n.y > 0.7) flat.set(0, 1, 0)
    const { targets, quat } = spots(b, d, orientation, aim, p, flat, bush, beneath)
    targets.sort((a, c) => a.d - c.d)

    const bounds = tightBounds(d, quat)
    const center = bounds.min.clone().add(bounds.max).multiplyScalar(0.5)
    // A flight of stairs goes by its bottom step, so that is what lands where you point.
    if (d.mesh === 'stairs' && flat.y > 0.9) {
      const foot = d.connectors.filter(c => c.type === 'tube' && c.pos.y === 0)
      center.set(0, 0, 0)
      for (const c of foot) center.add(c.pos)
      center.divideScalar(foot.length).applyQuaternion(quat)
    }
    const candidates: { pos: Vector3; score: number }[] = []
    const seen = new Set<string>()
    const dirNow = new Vector3(),
      at = new Vector3()
    for (const t of targets.slice(0, 5))
      for (const c of d.connectors) {
        if (c.type !== (t.type === 'stud' ? 'tube' : 'stud')) continue
        if (dirNow.copy(c.dir).applyQuaternion(quat).dot(flat) > -0.99) continue
        const pos = t.pos.clone().sub(at.copy(c.pos).applyQuaternion(quat))
        const k = `${Math.round(pos.x * 50)},${Math.round(pos.y * 50)},${Math.round(pos.z * 50)}`
        if (seen.has(k)) continue
        seen.add(k)
        const off = pos.clone().add(center).sub(p)
        off.addScaledVector(flat, -off.dot(flat))
        candidates.push({
          pos,
          score:
            off.length() +
            (aim.link && flat.y > 0.9 && coversTreads(d, bounds, pos, aim.link) ? 10 : 0) -
            (pos.distanceToSquared(this.last) < 1e-4 ? 0.05 : 0),
        })
      }
    candidates.sort((a, c) => a.score - c.score)
    const finish = (pos: Vector3, clip: Snap['clip'], reason = ''): Snap => {
      const pose = { pos, quat },
        world = toWorld(pose, group)
      const studs = b
        .connections(d, pose, group ? group.index : b.worldIndex)
        .reduce((s, c) => s + c.studs, group ? 0 : b.groundStuds(d, pose))
      if (!reason && b.barred(d, pose, group)) reason = NO_BUILDING
      if (!reason && !studs && (!clip || (!b.rules.clips && !d.jack))) reason = 'No studs line up here'
      if (!reason && d.wheel) reason = 'Wheels go on an axle'
      if (!reason && !studs && aim.link && !glues(d, aim.link.part.def))
        reason = needsStuds(d) ? 'This needs studs to hold on to' : 'Nothing sticks to this'
      if (!reason && b.overlaps(d, world, ignore)) reason = 'Something is in the way'
      return { pose, world, group, clip: studs ? null : clip, valid: !reason, reason, studs, action: 'place' }
    }
    let first: Snap | null = null
    for (const c of candidates.slice(0, 12)) {
      if (first && c.score > candidates[0].score + STUD * 1.05) break
      const snap = finish(c.pos, null)
      if (snap.valid) {
        this.last.copy(c.pos)
        return snap
      }
      first ??= snap
    }

    if (bush) return first

    // No matching studs: sit flush against the surface, lined up with the grid.
    const pos = flush(b, orientation, aim, p, flat, quat, bounds)
    const laid = finish(pos, aim.link ?? 'ground', aim.ground && flat.y < 0.5 ? 'Build on top of the ground' : '')
    // On something round the piece may miss it by a gap: then it holds on to whatever else it touches, if anything.
    if (laid.valid && laid.clip && aim.link) {
      const on = aim.link,
        others = (c: RAPIER_NS.Collider) => !!ignore?.(c) || b.byCollider.get(c.handle) !== on
      laid.clip = b.support(d, laid.world, group, others) ?? b.support(d, laid.world, group, ignore)
      if (!laid.clip) Object.assign(laid, { valid: false, reason: 'Nothing to hold on to here' })
    }
    if (laid.valid || !first) {
      this.last.copy(pos)
      return laid
    }
    return first
  }

  /** What somebody means who points here with this piece: `snap/meant.ts`. */
  meant(
    d: PartDef,
    origin: Vector3,
    dir: Vector3,
    reach: number,
    aim: Aim | null,
    ignore?: (c: RAPIER_NS.Collider) => boolean,
    flat?: boolean,
  ): Aim | null {
    return meant(this, d, origin, dir, reach, aim, ignore, flat)
  }
  /** The piece in the middle of the face of the one aimed at: `snap/center.ts`. */
  center(
    d: PartDef,
    orientation: Orientation,
    aim: Aim,
    now: Snap | null,
    ignore?: (c: RAPIER_NS.Collider) => boolean,
  ): Snap | null {
    return center(this, d, orientation, aim, now, ignore)
  }

  /** The next piece of the staircase aimed at, or null if the two do not chain: `snap/stairs.ts`. */
  extend(d: PartDef, aim: Aim, ignore?: (c: RAPIER_NS.Collider) => boolean): Snap | null {
    return extend(this, d, aim, ignore)
  }

  /** How the studs lie that a placement holds on to, for stepping along them: `snap/lie.ts`. */
  lie(d: PartDef, at: Pick<Snap, 'pose' | 'group' | 'clip'>) {
    return lie(this.build, d, at)
  }

  /** The same placement moved along the build's grid, checked again where it now stands. */
  shifted(d: PartDef, from: Snap, by: Vector3, ignore?: (c: RAPIER_NS.Collider) => boolean): Snap {
    const b = this.build,
      { group } = from,
      pose = { pos: from.pose.pos.clone().add(by), quat: from.pose.quat },
      world = toWorld(pose, group)
    const studs = b
      .connections(d, pose, group ? group.index : b.worldIndex)
      .reduce((s, c) => s + c.studs, group ? 0 : b.groundStuds(d, pose))
    const clip = !studs && (b.rules.clips || d.jack) ? b.support(d, world, group, ignore) : null
    const reason = b.barred(d, pose, group)
      ? NO_BUILDING
      : b.overlaps(d, world, ignore)
        ? 'Something is in the way'
        : studs || clip
          ? ''
          : 'Nothing to hold on to here'
    return { pose, world, group, clip, valid: !reason, reason, studs, action: 'place' }
  }
}
