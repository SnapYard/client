import { Quaternion, Vector3 } from 'three'
import type { Link, Part, Pose } from './build.ts'
import { KEPT } from './build/grid.ts'
import type { Sim } from './sim.ts'
import { colorIndex } from './catalog.ts'
import type { Machine } from './vehicle.ts'
import { STEP, STUD } from './units.ts'
import { nearestSquareYaw } from './orientation.ts'

export const FINISHES = [
  'Red',
  'Orange',
  'Yellow',
  'Lime',
  'Teal',
  'Sky',
  'Blue',
  'Purple',
  'Pink',
  'White',
  'Black',
].map(colorIndex)
export interface Visit {
  raised: boolean
  color: number | null
}

/** The main paint color of a two-tone vehicle, independent of which panel was attached first. */
function bodyColor(parts: Iterable<Part>) {
  const counts = new Map<number, number>()
  let best: number | null = null,
    most = 0
  for (const p of parts) {
    if (!p.def.bodywork) continue
    const n = (counts.get(p.color) ?? 0) + 1
    counts.set(p.color, n)
    if (n > most || (n === most && best !== null && p.color < best)) {
      most = n
      best = p.color
    }
  }
  return best
}

interface Shutter {
  link: Link
  amount: number
  until: number
  target: boolean
  body: number
}

const local = new Vector3(),
  up = new Vector3(0, 1, 0),
  inverse = new Quaternion()
const pose = { pos: new Vector3(), quat: new Quaternion() }
const projected = new Vector3()

/** Automatic doors belong to the pieces, even when a player builds a new garage somewhere else. */
export class Garage {
  readonly sim: Sim
  private revision = -1
  private shutters = new Map<Part, Shutter>()
  private benches: Part[] = []
  private nextScan = 0
  revisionOfDoors = 0

  constructor(sim: Sim) {
    this.sim = sim
  }

  private find() {
    const b = this.sim.build
    if (this.revision === b.revision) return
    this.revision = b.revision
    const doors = new Map<Part, Shutter>()
    this.benches = []
    for (const p of b.parts.values()) {
      if (p.def.shutter)
        doors.set(p, this.shutters.get(p) ?? { link: p.links[0], amount: 0, until: -1, target: false, body: -1 })
      if (p.def.workshop) this.benches.push(p)
    }
    this.shutters = doors
    this.nextScan = 0
  }

  opening(part: Part) {
    return this.shutters.get(part)?.amount ?? 0
  }

  /** The map and the controls follow the benches, including ones built by players. */
  stations() {
    this.find()
    return this.benches.flatMap(p => this.spot(p)?.pos ?? [])
  }

  visit(m: Machine): Visit | null {
    if (!m.seat || !this.bay(m.seat)) return null
    for (const p of m.parts) if (p.def.jack) return { raised: true, color: bodyColor(m.parts) }
    return { raised: false, color: null }
  }

  /** Work in the door's frame, so turning or moving a garage also turns its sensors. */
  private approaching(l: Link) {
    const s = this.sim,
      { pos, quat } = s.build.worldPose(l, pose)
    inverse.copy(quat).invert()
    const close = (p: Vector3, range: number) => {
      local.copy(p).sub(pos).applyQuaternion(inverse)
      return Math.abs(local.x) < 3.65 && local.y > -1 && local.y < 3.3 && Math.abs(local.z) < range
    }
    if (close(s.character.pos, s.character.seat ? 6 : 3.2)) return true
    for (const o of s.others.values()) if (close(o.pos, o.seat ? 6 : 3.2)) return true
    for (const m of s.vehicles.machines) {
      if (!m.seat || m.seat.links[0].group.fixed) continue
      const seat = m.seat.links[0],
        at = s.build.worldPose(seat).pos
      if (close(at, 4.6)) return true
      const v = seat.group.body.linvel()
      projected.set(v.x, v.y, v.z).multiplyScalar(0.72).add(at)
      if (close(projected, 4.6)) return true
    }
    return false
  }

  /** Test the whole doorway before closing. Also protects loose bricks without a driver. */
  private blocked(l: Link, fresh = false) {
    const s = this.sim,
      { pos, quat } = s.build.worldPose(l, pose)
    const door = s.build.queryShapes(l.part.def)[0]
    local.copy(door.pos).applyQuaternion(quat).add(pos)
    // Right after loading, the broad phase has yet to see the parked car.
    if (fresh) {
      for (const p of s.build.parts.values())
        if (p !== l.part)
          for (const part of p.links)
            for (const c of part.colliders) if (!c.isSensor() && c.intersectsShape(door.shape, local, quat)) return true
      return false
    }
    return !!s.physics.intersectionWithShape(
      local,
      quat,
      door.shape,
      undefined,
      undefined,
      undefined,
      undefined,
      c => !c.isSensor() && s.build.byCollider.get(c.handle)?.part !== l.part,
    )
  }

  private slide(d: Shutter) {
    const l = d.link,
      c = l.colliders[0],
      panel = l.part.def.shapes[0]
    if (panel.kind !== 'box' || !c) return
    const [x, y, z] = panel.half
    const half = Math.max(0.005, y * (1 - d.amount))
    c.setHalfExtents({ x, y: half, z })
    local
      .set(0, y * 2 - half, 0)
      .applyQuaternion(l.quat)
      .add(l.pos)
    c.setTranslationWrtParent(local)
    d.body = c.handle
  }

  step() {
    this.find()
    const now = this.sim.time,
      scan = now >= this.nextScan
    if (scan) this.nextScan = now + 0.05
    for (const door of this.shutters.values()) {
      const l = door.link,
        c = l.colliders[0]
      if (!c) continue
      if (door.body === -1 && l.group.fixed && this.blocked(l, true)) {
        door.amount = 1
        door.until = now + 1.4
      }
      if (scan) {
        if (l.group.fixed && this.approaching(l)) door.until = now + 1.4
        door.target = l.group.fixed && (now < door.until || this.blocked(l))
      }
      const before = door.amount
      door.amount = door.target ? Math.min(1, before + STEP / 0.68) : Math.max(0, before - STEP / 1.1)
      if (before !== door.amount || door.body !== c.handle) {
        this.slide(door)
        this.revisionOfDoors++
      }
    }
  }

  /** The center of the jack, eight studs out from a level bench, facing back out of the bay. */
  spot(bench: Part): Pose | null {
    const l = bench.links[0]
    if (!bench.def.workshop || !l.group.fixed || this.sim.build.parts.get(bench.id) !== bench) return null
    const { pos, quat } = this.sim.build.worldPose(l)
    if (local.copy(up).applyQuaternion(quat).y < 0.999) return null
    const facing = nearestSquareYaw(quat)
    if (facing.angleTo(quat) > 0.01) return null
    pos.add(local.set(0, 0, -8 * STUD).applyQuaternion(facing))
    return { pos, quat: facing }
  }

  /** An open roller still has a frame. Work in bench coordinates for player-built bays too. */
  doorway(bay: Pose) {
    this.find()
    const toLocal = bay.quat.clone().invert()
    let closest = 5,
      result = null
    for (const [p, shutter] of this.shutters) {
      const panel = p.def.shapes[0]
      if (panel.kind !== 'box') continue
      const { pos, quat } = this.sim.build.worldPose(shutter.link)
      pos.sub(bay.pos).applyQuaternion(toLocal)
      if (Math.abs(pos.x) > panel.half[0] || pos.z >= 0 || -pos.z >= closest || Math.abs(pos.y) > 0.5) continue
      const normal = new Vector3(0, 0, 1).applyQuaternion(quat).applyQuaternion(toLocal)
      if (Math.abs(normal.z) < 0.99) continue
      closest = -pos.z
      result = { halfWidth: panel.half[0], height: pos.y + panel.pos[1] + panel.half[1], offset: pos.x }
    }
    return result
  }

  /** Operate a bench from the driver's seat. Repeat the check here on the owner's computer. */
  service(seat: Part, bench: Part, action: 'repair' | 'lower' | 'paint') {
    const b = this.sim.build,
      link = seat.links[0]
    if (this.bay(seat) !== bench) return 'Pull up to a repair bench'
    if (action === 'repair') {
      if (link.group.fixed) return 'The car is already raised'
      const v = link.group.body.linvel()
      if (Math.hypot(v.x, v.y, v.z) > 1.2) return 'Brake to a stop first'
      const at = this.spot(bench)!
      const why = b.hoist(link, colorIndex('Yellow'), at)
      return why && (why === KEPT ? why : 'Clear the bay or use a smaller vehicle')
    }
    if (!link.group.fixed || !b.jacksOf(link).length) return 'Raise the car first'
    if (action === 'lower') return b.release(link) ? '' : 'The lift is gone'
    if (action !== 'paint') return 'Choose a garage tool'
    const panels = Array.from(b.mechanism(link), l => l.part).filter(p => p.def.bodywork && !p.kept)
    const color = bodyColor(panels)
    if (color === null) return 'Fit some body panels to paint'
    const next = FINISHES.indexOf(color) + 1
    for (const p of panels) p.color = FINISHES[next % FINISHES.length]
    b.revision++
    return ''
  }

  /** A driver can call the lift from the threshold, but not from behind the workbench. */
  bay(seat: Part) {
    if (!seat.def.seat || this.sim.build.parts.get(seat.id) !== seat) return null
    return this.at(this.sim.build.worldPose(seat.links[0], pose).pos, 3.6)
  }

  parked(bench: Part) {
    for (const m of this.sim.vehicles.machines) if (m.seat && this.bay(m.seat) === bench) return m.seat
    return null
  }

  /** Leave space for the hood and both wheels when a car appears. */
  clearOfLift(bench: Part, point: Vector3) {
    const bay = this.spot(bench)
    if (!bay) return false
    local.copy(point).sub(bay.pos).applyQuaternion(inverse.copy(bay.quat).invert())
    return Math.abs(local.x) >= 1.7 || local.z <= -2.85
  }

  at(at: Vector3, reach = 4.5) {
    this.find()
    let best: Part | null = null,
      nearest = Infinity
    for (const p of this.benches) {
      const bay = this.spot(p)
      if (!bay) continue
      local.copy(at).sub(bay.pos).applyQuaternion(inverse.copy(bay.quat).invert())
      if (Math.abs(local.x) > 2.54 || local.y < -0.3 || local.y > 2.55 || local.z > 2.3 || local.z < -reach) continue
      if (local.lengthSq() < nearest) {
        best = p
        nearest = local.lengthSq()
      }
    }
    return best
  }
}
