import type Rapier from '@dimforge/rapier3d-compat'
import { GRAVITY, STEP } from '../units.ts'
import {
  type Job,
  type Profile,
  jump,
  landing,
  jumpEnd,
  sites,
  climb,
  ridgeRibs,
  targets,
  SPAN,
  PANEL,
  GAP,
  level,
} from './sites.ts'
import { Barricade } from './barricade.ts'
import { Rig, finish, tilt, type Physics } from './test-rig.ts'

export const finishAt = { delivery: 18, jump: 88, bridge: 36, climb: 73, derby: 55 }
export type RoadJob = keyof typeof finishAt
const flat: Profile = [
  [-10, 0],
  [70, 0],
]
export function courses(job: Job): Profile[] {
  if (job === 'delivery') {
    // A short run-up, two ease-in sections and a six-meter climb. The rear
    // wheels can lose traction here if all the weight is over the front axle.
    const rise = 0.83
    return [
      [
        [-11, 0],
        [3, 0],
        [4.5, 0.75 * rise],
        [9, 5.25 * rise],
        [10.5, 6 * rise],
        [25, 6 * rise],
      ],
    ]
  }
  if (job === 'jump')
    return [
      jump,
      landing,
      [
        [landing.at(-1)![0], 0],
        [jumpEnd, 0],
      ],
    ]
  if (job === 'climb') return [climb]
  if (job === 'bridge')
    return [
      [
        [-8, 0],
        [SPAN, 0],
      ],
      [
        [SPAN + GAP, 0],
        [49, 0],
      ],
    ]
  return [flat]
}
/** The truck is a moving pair of loads. Compute peak positive bending moment at each bay center from the reaction at the near abutment. */
export function stresses(distance: number, mass: number, rearShare: number, d: number[]) {
  const loads = [
    [distance - SPAN + 1.4, 1 - rearShare],
    [distance - SPAN - 1.4, rearShare],
  ].filter(([x]) => x > 0 && x < GAP)
  const force = (mass * GRAVITY) / 1000
  return d.map((kind, i) => {
    const x = (i + 0.5) * PANEL
    let moment = 0
    for (const [at, share] of loads) moment += share * force * ((x * (GAP - at)) / GAP - Math.max(0, x - at))
    // The top chords of adjacent trusses also brace this beam against bending.
    const braced = Number(d[i - 1] === 3) + Number(d[i + 1] === 3)
    return moment / ([1, 20, 50, 60][kind] * (1 + 0.082 * braced))
  })
}

function pave(rig: Rig, profile: Profile) {
  const v: number[] = [],
    index: number[] = []
  for (const [i, [d, y]] of profile.entries()) {
    const j = 2 * i
    v.push(-4, y, -d, 4, y, -d)
    if (i) index.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  rig.world.createCollider(
    rig.api.ColliderDesc.trimesh(
      new Float32Array(v),
      new Uint32Array(index),
      rig.api.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED,
    ).setFriction(0.88),
  )
}
/** Work in the track's frame. Carry the same rail up each slope so an
 * out-of-balance climber can't drop through the bank beside the asphalt. */
export const runout = (j: 'jump' | 'climb'): Profile =>
  j === 'climb'
    ? climb
    : [
        [landing[0][0], 0],
        [jumpEnd, 0],
      ]
export const tireSetback = 1.18
function rails(rig: Rig, course: Profile) {
  const [end, y] = course.at(-1)!
  rig.world.createCollider(rig.api.ColliderDesc.cuboid(4.3, 0.58, 0.87).setTranslation(0, y + 0.54, tireSetback - end))
  for (let i = 1; i < course.length; i++) {
    const [a, h] = course[i - 1],
      [b, k] = course[i]
    const angle = 0.5 * Math.atan2(k - h, b - a)
    // The verge sits 40 cm below the road. Even a cart that vaults the
    // barrier should land on rock, not drop through the island.
    rig.world.createCollider(
      rig.api.ColliderDesc.cuboid(11, 0.2, Math.hypot(k - h, b - a) / 2 + 0.03)
        .setTranslation(0, (h + k) / 2 - 0.6, -(a + b) / 2)
        .setRotation({ x: Math.sin(angle), y: 0, z: 0, w: Math.cos(angle) })
        .setFriction(0.85),
    )
    for (const side of [-1, 1])
      rig.world.createCollider(
        rig.api.ColliderDesc.cuboid(0.15, 0.84, Math.hypot(k - h, b - a) / 2 + 0.12)
          .setTranslation(side * 4.29, (h + k) / 2 + 0.54, -(a + b) / 2)
          .setRotation({ x: Math.sin(angle), y: 0, z: 0, w: Math.cos(angle) })
          .setFriction(0.24),
      )
  }
}

/** Once the first joint fails the loaded section falls in the same world as the truck. */
class BrokenSpan {
  private pieces: Rapier.RigidBody[] = []
  constructor(rig: Rig, decks: Rapier.Collider[], design: number[]) {
    const { api, world, run: r } = rig
    // The two stone footings stand under the ends of the bridge. Keep the
    // loose panels, wheels and truck out of the banks once the joints fail.
    for (const edge of [SPAN - 0.76, SPAN + GAP + 0.76])
      world.createCollider(api.ColliderDesc.cuboid(4.02, 6.96, 1.44).setTranslation(0, -7.33, -edge))
    for (const [i, deck] of decks.entries()) {
      if (Math.abs(i - r.stage + 1) > 1) continue
      const pos = deck.translation()
      world.removeCollider(deck, false)
      const b = world.createRigidBody(api.RigidBodyDesc.dynamic().setTranslation(pos.x, 0, pos.z).setCcdEnabled(true))
      world.createCollider(
        api.ColliderDesc.cuboid(2.1, 0.152, PANEL * 0.49)
          .setTranslation(0, -0.157, 0)
          .setMass([0, 114, 188, 243][design[i]])
          .setFriction(0.78),
        b,
      )
      if (design[i] === 3)
        for (const side of [-1, 1])
          world.createCollider(
            api.ColliderDesc.cuboid(0.09, 0.65, 1)
              .setTranslation(side * 2.05, 0.6, 0)
              .setMass(24),
            b,
          )
      this.pieces.push(b)
    }
    this.record(r)
  }
  record(r: Rig['run']) {
    const panels: number[] = []
    for (const body of this.pieces) {
      const v = body.translation(),
        q = body.rotation()
      panels.push(v.x, v.y, v.z, q.x, q.y, q.z, q.w)
    }
    r.panels = panels
  }
  float() {
    // Tire contact adds a reaction to each dynamic panel. Rapier keeps
    // user forces between steps, even after a wheel has left the deck.
    for (const b of this.pieces) {
      b.resetForces(false)
      b.resetTorques(false)
      cushion(b)
    }
  }
}

// Both canyon roads start 40 cm above the lip.
const waterLine = -sites.bridge.y - 0.4
function cushion(b: Rapier.RigidBody) {
  const depth = Math.min(1, (waterLine + 0.72 - b.translation().y) * 1.4)
  if (depth <= 0) return
  const v = b.linvel(),
    weight = depth * b.mass() * STEP
  b.applyImpulse({ x: -4 * v.x * weight, y: (14 - 15 * v.y) * weight, z: -4 * v.z * weight }, true)
  b.setAngularDamping(4)
}

export class RoadTest extends Rig {
  private job: RoadJob
  private design: number[]
  private decks: Rapier.Collider[] = []
  private grounded = 0
  private guard = false
  private span?: BrokenSpan
  private wet = 0
  readonly walls: Barricade[] = []
  private coast = 0
  private touchdown = 0
  private vertical: number[] = []
  private endAt = 0
  private won = false
  private good = false
  constructor(api: Physics, j: RoadJob, d: number[]) {
    super(api, j, d)
    this.job = j
    this.design = d
    for (const section of courses(j)) pave(this, section)
    const cube = (d: number, y: number, w: number, h: number, depth: number) =>
      this.world.createCollider(api.ColliderDesc.cuboid(w / 2, h / 2, depth / 2).setTranslation(0, y, -d))
    if (j === 'bridge') {
      for (let i = 0; i < 6; i++) this.decks.push(cube(SPAN + (i + 0.5) * PANEL, -0.16, 4.24, 0.32, PANEL))
    }
    if (j === 'derby') for (const i of targets.keys()) this.walls.push(new Barricade(this, i))
    if (j === 'climb')
      for (const [i, p] of ridgeRibs.entries()) {
        const h = 0.032 + 0.006 * i
        cube(p, level(climb, p) + h / 2 - 0.08, 7, h + 0.16, 0.31)
      }
  }
  private end(pass: boolean, bonus: boolean, note = '', linger = 0.45) {
    if (this.endAt) return
    this.endAt = this.run.t + linger
    this.run.time = this.run.t
    this.won = pass
    this.good = bonus
    this.run.note = note
    if (pass && this.job === 'climb') this.run.detail = this.run.speed
    if (pass && this.job === 'derby') this.run.measure = this.run.speed
  }
  step() {
    const { job: j, run: r, body: b, machine: m } = this
    const started = r.t > 0.48
    let gas = started ? 1 : 0
    if (j === 'bridge' && r.speed > 6) gas = 0.06
    if (j === 'climb' && r.speed > 13) gas = 0.3
    const stop = !!this.endAt
    const steer = -r.x * 0.38 - b.linvel().x * 0.1 + 2.3 * r.qy
    // Give the tires room to travel without constructing the entire bank for
    // every test. Wake the rail ahead of a possible contact, including skids.
    if ((j === 'climb' || j === 'jump') && !this.guard && (Math.abs(r.x) > 1.12 || -r.z > finishAt[j] + 5)) {
      this.guard = true
      rails(this, runout(j))
    }
    this.span?.float()
    if (this.span || j === 'jump') cushion(b)
    for (const wall of this.walls) wall.before()
    // Reverse input at speed is the service brake with anti-lock. The handbrake
    // locks the rear axle and can spin a good landing into the fence.
    const brake = stop && (j === 'jump' || j === 'climb' || j === 'derby') && m.speed > 1.55
    const noseDown =
      brake &&
      j === 'jump' &&
      2 * (r.qx * r.qw - r.qy * r.qz) < -0.16 &&
      !m.wheels.some(w => w.center.z > 0 && w.contact)
    this.move(stop ? (brake && !noseDown ? -1 : 0) : gas, steer, stop && !brake)
    if (this.walls.length) r.walls = this.walls.map(w => w.after())
    this.span?.record(r)
    const d = -r.z,
      feet = m.wheels.filter(w => w.contact).length
    const angle = tilt(r)
    if (stop) {
      // The timed result is final. Keep the brakes, debris and camera running until the motion settles.
      // A nose-first rollover can miss tire touchdown altogether.
      if (j === 'jump' && r.stage === 1) r.peak = Math.max(r.peak, angle)
      const v = b.linvel(),
        w = b.angvel()
      const settled =
        Math.hypot(v.x, v.y, v.z) < (this.span ? 0.29 : 0.08) && Math.hypot(w.x, w.y, w.z) < (this.span ? 0.4 : 0.14)
      if (r.y < waterLine + 0.43 && !this.wet) this.wet = r.t
      const landed = this.wet ? r.t - this.wet > 0.56 : settled && (!this.span || r.t - r.time > 2.16)
      if ((r.t >= this.endAt && landed) || r.t > r.time + 7.2) {
        r.speed = -v.z
        finish(r, this.won, this.good, r.note)
      }
      return
    }
    r.progress = Math.max(r.progress, Math.min(1, d / finishAt[j]))
    if (j === 'delivery') {
      r.measure = r.speed
      if (d >= finishAt.delivery && feet >= 2 && angle < 29 && Math.round(r.t / STEP) <= 10 / STEP)
        this.end(true, Math.round(r.t / STEP) < 5.7 / STEP)
      else if (angle > 76 || r.y < -1.6 || Math.abs(r.x) > 3.95)
        this.end(false, false, 'The cart tipped. Keep the load low and balanced between the wheels.')
      else if (r.progress * finishAt.delivery - d > 0.85)
        this.end(false, false, 'Lost grip on the hill. Move a parcel over the back wheels.')
      else if (Math.round(r.t / STEP) >= 10 / STEP)
        this.end(false, false, 'Time ran out. Move a parcel back to give the drive wheels more grip.')
      return
    }
    if (j === 'bridge') this.bridge(d)
    if (j === 'jump') this.air(d, feet, angle)
    if (j === 'derby') this.derby(d)
    if (j === 'climb') {
      r.measure = Math.max(0, r.y - 0.65)
      if (d >= finishAt[j] && feet >= 2 && angle < 29) this.end(true, Math.round(r.t / STEP) < 12.5 / STEP)
    }
    if (!this.span) {
      if (d > 5 && r.speed < 0.72) this.coast++
      else this.coast = 0
      if (angle > 76) this.end(false, false, 'The truck tipped. Lower the center of mass or widen the wheelbase.')
      if (Math.abs(r.x) > 3.95 || r.y < -1.6)
        this.end(
          false,
          false,
          j === 'jump'
            ? 'Short of the landing. Try more rear grip or less weight.'
            : 'The vehicle went off course. Check the wheel sizes.',
        )
      if (this.coast > 180 || r.t > 22)
        this.end(
          false,
          false,
          j === 'climb'
            ? 'Lost traction. Try a rigid axle or grippier tires.'
            : 'Ran out of momentum. Try moving the engine rearward.',
        )
    }
  }
  private air(distance: number, feet: number, angle: number) {
    const r = this.run
    if (distance < 48) {
      r.measure = Math.max(r.measure, r.speed)
      return
    }
    if (!feet && distance > 50 && !this.touchdown) r.stage = 1
    // Record the acceleration of the chassis across the contact step itself.
    // A 33 ms accelerometer window rejects solver spikes. At rest it reads 1 g.
    const vy = this.body.linvel().y
    this.vertical.push(vy)
    const previous = this.vertical.length > 4 ? this.vertical.shift() : undefined
    if (distance > 60 && (r.stage === 1 || r.stage === 2) && previous !== undefined)
      r.detail = Math.max(r.detail, 1 + (vy - previous) / (4 * STEP * GRAVITY))
    if (distance > 61.2 && feet && r.stage === 1) {
      this.touchdown = r.t
      r.stage = 2
      r.peak = angle
    }
    if (r.stage === 2) {
      if (r.t - this.touchdown > 0.19 && (r.peak > 32 || r.detail > 34))
        this.end(
          false,
          false,
          r.peak > 32
            ? 'Landed at a steep angle. Change the engine position.'
            : 'Hard landing. Try different springs or shift the engine to spread the impact.',
        )

      if (feet >= 3 && angle < 18) this.grounded++
      else this.grounded = 0
      if (this.grounded > 22 && distance >= finishAt.jump) this.end(true, r.peak < 15 && r.detail < 19)
    }
    if (distance > 92) this.end(false, false, 'The landing was unstable. Balance the front and back wheels.')
  }
  private bridge(distance: number) {
    const r = this.run,
      b = this.body
    const stress = stresses(distance, b.mass(), 0.5 + b.localCom().z / 2.8, this.design)
    // Preserve the first overload, even when it is a fraction of a percent.
    r.bays = stress.map(v => (v > 1 ? Math.ceil(v * 100) : Math.max(0, Math.round(v * 100))))
    const peaks = r.peaks
    if (!peaks || r.bays.some((v, i) => v > peaks[i])) r.peaks = r.bays.map((v, i) => Math.max(v, peaks?.[i] ?? 0))
    r.measure = Math.max(...stress)
    r.peak = Math.max(r.measure, r.peak)
    if (r.measure > 1) {
      r.detail = r.t
      r.stage = stress.indexOf(r.measure) + 1
      this.span = new BrokenSpan(this, this.decks, this.design)
      this.end(false, false, 'Bay ' + r.stage + ' overloaded. Strengthen the bays with the highest calculated stress.')
    } else if (distance >= finishAt.bridge) this.end(true, r.peak < 0.9)
  }
  private derby(d: number) {
    const r = this.run
    if (this.walls[r.stage]?.stopped)
      this.end(
        false,
        false,
        'Wall ' + (r.stage + 1) + ' held. Try a different nose or get more speed before the hit.',
        0.5,
      )
    else if (d >= finishAt.derby && r.stage === this.walls.length) this.end(true, Math.round(r.t / STEP) < 8 / STEP)
  }
}
