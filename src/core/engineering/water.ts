import { Vector3 } from 'three'
import { PLATE, STEP, STUD } from '../units.ts'
import { NO_ROOFS } from '../calm.ts'
import { waterHeight } from '../water.ts'
import { Rig, finish, limit, tilt, type Physics } from './test-rig.ts'
import {
  ashoreTime,
  bearing,
  boardingTime,
  buoys,
  buoyRadius,
  cos,
  crossing,
  landing,
  late,
  pickup,
  quayX,
  sin,
} from './channel.ts'

export const radioX = (trim: number) => [STUD, -STUD, 0][trim]
export const tide = (t: number) => 8 * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - 0.7) / 7))))
const clampAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** The skipper controls only the helm and the screws. Brake into both berths
 * and turn clear of the raft before applying power for the run home. */
export class Rescue extends Rig {
  private passenger = false
  private turned = false
  private bow: boolean
  constructor(api: Physics, d: number[]) {
    super(api, 'rescue', d)
    this.bow = !!d[4]
    this.mass(116, 0, 0.43, -0.78, 1.1, 0.55, 0.6)
    this.body.recomputeMassPropertiesFromColliders()
    for (const { x, z } of buoys)
      this.world.createCollider(api.ColliderDesc.cylinder(0.86, buoyRadius).setTranslation(x, 0.44, z))
    this.world.createCollider(
      api.ColliderDesc.cuboid(landing.width / 2, 0.84, landing.depth / 2).setTranslation(
        landing.x,
        landing.y - 0.84,
        landing.z + landing.depth / 2,
      ),
    )
    this.world.createCollider(api.ColliderDesc.cuboid(2.16, 1.2, 11.38).setTranslation(quayX, 0.5, -2.015))
  }
  private settle() {
    const r = this.run
    this.move(0, 0, true)
    // A late or over-tilted return still gets Pip ashore, with no stars.
    if (r.stage) {
      if (r.t - r.time >= ashoreTime) finish(r, !r.note, Math.round(r.time / STEP) < 13.6 / STEP && r.peak < 8, r.note)
    } else {
      const v = this.body.linvel()
      r.measure = Math.hypot(r.x - pickup.x, r.z - pickup.z)
      if (r.t - r.time > 0.48 && (Math.hypot(v.x, v.z) < 0.25 || r.t - r.time > 2.4)) finish(r, false, false, r.note)
    }
  }
  step() {
    const { run: r, body: b } = this
    if (r.time) return this.settle()
    const berth = landing.z - (this.bow ? 3.36 : 2.92)
    const dx = (r.stage ? 0.28 : pickup.x) - r.x,
      dz = (r.stage ? berth : pickup.z) - r.z
    const dist = Math.hypot(dx, dz)
    const yaw = Math.atan2(-2 * (r.qx * r.qz + r.qy * r.qw), 1 - 2 * (r.qx ** 2 + r.qy ** 2))
    const { x: vx, z: vz } = b.linvel()
    const speed = Math.hypot(vx, vz)
    // Look ahead along the lane. Chasing a point astern after a wide turn
    // makes single-rudder boats accelerate past the jetty.
    const along = dx * sin + dz * cos,
      side = dx * cos - dz * sin
    const aim = Math.PI - bearing - Math.atan2(side, Math.max(4, Math.min(14, along)))
    let error = clampAngle((r.stage ? aim : Math.atan2(dx, -dz)) - yaw)
    if (r.stage && !this.turned) {
      if (error > 2) error -= Math.PI * 2
      if (Math.abs(error) < 0.84) this.turned = true
    }
    const steer = r.stage && along < 1.8 ? 0 : limit(1.86 * error + 0.37 * b.angvel().y)
    const left = r.stage ? Math.max(0, along) : dist
    const cruise = Math.min(13, Math.sqrt(2 * 7.3 * left), Math.max(0.45, left * 2.65))
    let gas = Math.min(1, Math.max(0.16, (cruise - speed) * 0.43))
    let stop = speed > cruise + 0.16
    if (r.t < 0.65) {
      gas = 0
      stop = false
    }
    if (r.stage && !this.turned) {
      gas = 0
      stop = speed > 1.2 && r.t - r.detail < 0.46
    }
    if (r.stage && along < 0.24) stop = true
    this.move(stop ? 0 : gas, steer, stop)
    const angle = tilt(r)
    r.peak = Math.max(r.peak, angle)
    r.measure = dist
    if (r.y < -0.17) r.note = 'The deck went under. Try longer floats or lighten the load.'
    else if (r.peak >= 12) r.note = 'The boat tilted too far. Balance the floats or shift weight to the bow.'
    r.progress = Math.max(r.progress, 0.5 * ((r.stage ? 2 : 1) - Math.min(1, r.measure / crossing)))
    // On a missed pickup, brake beside the raft instead of chasing a point astern.
    if (!r.stage) {
      if (!r.note && dist < 0.85 && speed < 2.6) {
        r.stage = 1
        r.detail = r.t
        r.measure = Math.hypot(0.28 - r.x, berth - r.z)
        r.progress = 0.5
      } else if (!r.note && along > 0.58) r.note = 'Missed the raft. Try twin rudders or a lighter bow.'
      if (r.note) r.time = r.t
    } else if (!this.passenger && r.t - r.detail >= boardingTime) {
      this.passenger = true
      this.mass(103, 0.78, 0.62, 0.53, 0.39, 1.13, 0.4)
      b.recomputeMassPropertiesFromColliders()
    } else if (this.passenger && speed < 0.38 && Math.abs(dx) < 1.6) {
      // Measure from the leading corner of the actual deck or pointed bow,
      // including its angle to the dock. Stop the clock before Pip hops off.
      const c = -Math.cos(yaw),
        s = Math.abs(Math.sin(yaw))
      const reach = STUD * Math.max(7 * c + 4 * s, this.bow ? 9.5 * c + 1.1 * s : 0)
      const gap = landing.z - r.z - reach
      if (c > 0.74 && gap >= 0 && gap < 0.95) {
        r.time = r.t
        r.measure = 0
        r.progress = 1
        if (!r.note && late(r.time))
          r.note = 'Pip is safe, but the boat arrived after 16 seconds. Try a faster turn or more thrust.'
      }
    }
    if (!r.time && (r.t >= 21 || Math.abs(r.x) > 39 || r.z < -60 || r.z > 9))
      finish(r, false, false, 'The crew missed the tide. Try another motor or more steering.')
  }
}

/** The frame travels with the lock water. Apply the inertial load of its acceleration and waves from both inlet gates. */
export class Flood extends Rig {
  private wet = 0
  private rim: Vector3[] = []
  private sample = new Vector3()
  constructor(api: Physics, d: number[]) {
    super(api, 'flood', d)
    // Measure the actual deck edge against the same local waves as the floats.
    // The one-plate splash lip only covers the six studs under a fitted rail.
    for (const side of [-1, 1])
      for (const z of [-5.5, -3, -1, 1, 3.5, 5.5]) {
        const rail = d[5] >= (side === -1 ? 1 : 2) && z >= -4 && z <= 2
        this.rim.push(new Vector3(side * 3.5 * STUD, rail ? 2 * PLATE : PLATE, z * STUD))
      }
    this.mass(1230, radioX(d[4]), 0.61, -0.15, 1.04, 0.98, 1.53)
    this.mass(286, -0.26, 0.71, 0.63, 1, 1.2, 0.5)
    this.body.recomputeMassPropertiesFromColliders()
  }
  step() {
    const { run: r, body: b } = this
    const h = tide(r.t)
    const impulse = (tide(r.t + STEP) - 2 * h + tide(r.t - STEP)) / (STEP * STEP)
    const spray = Math.sin((r.t - 1) * 2.8) * Math.min(1, Math.max(0, r.t - 1)) * Math.min(1, Math.max(0, 8 - r.t))
    b.applyImpulseAtPoint(
      { x: 1200 * spray * STEP, y: -impulse * b.mass() * STEP, z: 0 },
      { x: r.x, y: r.y + 1.27, z: r.z },
      true,
    )
    this.move(0)
    r.detail = h
    r.progress = h / 8
    const angle = tilt(r)
    r.measure = Infinity
    const orientation = b.rotation()
    for (const local of this.rim) {
      const edge = this.sample.copy(local).applyQuaternion(orientation).add(r)
      r.measure = Math.min(r.measure, edge.y - waterHeight(edge.x, edge.z, r.t, NO_ROOFS))
    }
    if (r.t > 1.2) r.peak = Math.max(r.peak, angle)
    if (r.measure < -0.017) this.wet += STEP
    else this.wet = Math.max(0, this.wet - STEP * 0.67)
    if (angle > 43 || this.wet > 0.27 || r.y < -0.34) {
      r.peak = Math.max(r.peak, angle)
      finish(
        r,
        false,
        false,
        angle > 11
          ? 'The raft listed. Balance the radio between the floats.'
          : 'A wave flooded the deck. Try more buoyancy or splash rails.',
      )
    }
    if (r.t >= 8.2) finish(r, true, r.peak < 6)
  }
}
