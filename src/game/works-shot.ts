import { cranes } from '../core/engineering/freight.ts'
import { Vector3, MathUtils as math, type PerspectiveCamera } from 'three'
import { legs, generatorX } from '../core/engineering/air.ts'
import { workshopDoor } from '../core/engineering/crew.ts'
import { greet, station, floorOf } from '../core/engineering/layout.ts'
import { engineAt, wheelsAt, sailing, rolling } from '../core/engineering/rig.ts'
import { sites, point, SPAN, PANEL, type Job } from '../core/engineering/sites.ts'
import type { Run } from '../core/engineering/test-rig.ts'
import { radioX } from '../core/engineering/water.ts'
import type { Screen, Workbench } from '../ui/engineering.ts'
import type { Game } from './game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'eye' | 'figure' | 'sim' | 'stage' | 'works'>>

type XYZ = [number, number, number]
const ease = (a: number, b: number, x: number) => math.smoothstep(x, a, b)
/** Stud positions of the active parts on each jig, in test coordinates. */
function mount(j: Job, i: number, d: number[], side: number): XYZ {
  switch (j) {
    case 'bridge':
      return [0, 1.18, -(SPAN + (i + 0.5) * PANEL)]
    case 'egg':
    case 'lift': {
      const x = legs[i]
      if (j === 'lift') return x ? [x[0] * 1.63, 0.85, x[1] * 1.63] : [generatorX(d[4]), 2, 0]
      return x ? [x[0] * 0.63, 21.03, x[1] * 0.63] : [0, 24, 0]
    }
    case 'rescue':
      return (
        [
          [-1.08, 0.5, 0],
          [1.08, 0.5, 0],
          [0, 1.65, 2],
          [0.43, 0.77, 2.31],
          [0, 1.43, -1.9],
          [0, 0.5, 0],
        ] as XYZ[]
      )[i]
    case 'flood':
      return (
        [
          [-1.05, 0.42, 0],
          [1.05, 0.42, 0],
          [-0.35, 0.42, 0],
          [0.35, 0.42, 0],
          [radioX(d[4]), 1.8, -1.2],
          [-1.26, 1.32, -0.1],
        ] as XYZ[]
      )[i]
    default: {
      if (!i) return [0, 1.91, 0.35 * engineAt[d[0] || 1]]
      if (i <= 4) return [side * (i % 2 ? 0.56 : 1.17), 1.06, 0.35 * wheelsAt(i <= 2, d)]
      if (i === 5) return [0, 1.43, -2.32]
      if (i === 6) return [0, 1.84, 1.83]
      return [0, 2.53, 0.53]
    }
  }
}
const center = (j: Job): XYZ => {
  switch (j) {
    case 'bridge':
      return [0, 0.78, -(SPAN + PANEL * 3)]
    case 'egg':
      return [0, 22.84, 0]
    case 'lift':
      return [0, 1.39, 0]
    default:
      return [0, sailing(j) ? 1.03 : 1.44, 0]
  }
}
// A jig can be wider than it is long, or almost vertical. Frame all of its corners at the
// working angle. Fit the largest option so hovering a part never makes the camera jump.
function extent(j: Job): XYZ {
  if (j === 'bridge') return [2.47, 1.28, 6.32]
  if (j === 'egg') return [2.41, 2.67, 2.41]
  if (j === 'lift') return [2.06, 1.34, 2.06]
  return sailing(j) ? [1.52, 1.29, 2.54] : [1.31, 1.06, 2.36]
}
function distance(j: Job, ratio: number, yaw: number, pitch: number) {
  const [x, y, z] = extent(j)
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch)
  const half = Math.tan(math.degToRad(53 / 2))
  let result = 4
  // The most restrictive point on each of the four edges of the view.
  for (const side of [-1, 1]) {
    const across = side / (half * ratio * 0.824)
    const up = side / (half * (j === 'egg' ? 0.893 : 0.815))
    const horizontal = Math.abs(cp * sy + across * cy) * x + Math.abs(sp) * y + Math.abs(cp * cy - across * sy) * z
    const vertical = Math.abs(cp - up * sp) * (Math.abs(sy) * x + Math.abs(cy) * z) + Math.abs(sp + up * cp) * y
    result = Math.max(result, horizontal, vertical)
  }
  return result
}

/** Test cameras keep clear of each site's gates, suspension cables, cliff walls and spectators. */
function tracking(j: Job, r: Run, aspect: number, result: boolean): [XYZ, XYZ] {
  const { x, y, z, progress: p } = r
  const fit = math.clamp(0.64 / aspect, 1, 1.21)
  const look = ease(0.42, 1.17, aspect)
  const h = y + floorOf(j) + (j === 'flood' ? r.detail : 0)
  if (result && j === 'rescue' && !r.pass && p < 0.2)
    return [
      [x - 7.35, 2.53, z + 3.05],
      [x, 0.79, z - 0.22],
    ]
  if (result && rolling(j) && (r.pass || (j === 'jump' && r.stage === 2 && Math.abs(r.x) < 3.3))) {
    const side = j === 'jump' || j === 'bridge' ? -1 : 1
    return [
      [x + 3.94 * side, h + 2.48, z - 5.92],
      [x, h + 0.71, z],
    ]
  }
  switch (j) {
    case 'egg': {
      // Stay clear of the gantry and show the entire canopy as it opens above the four feet.
      const range = (result ? (r.pass ? 0.91 : 0.69) : 1) * fit
      return [
        [x + 7.81 * range, h + 2.88, z + 5.48 * range],
        [x, h + 1.61 - (result && r.pass ? 0 : 0.65 * (1 - ease(0, 7, y))), z],
      ]
    }
    case 'lift':
      return [
        [x + 4.36 * fit, h + 3.1, z + 7.77 * fit],
        [x - 0.53, h + 1.17, z],
      ]
    case 'flood': {
      // On failure, look over the submerged edge rather than the high pontoon.
      if (result && !r.pass) {
        const lowX = r.qx * r.qy + r.qz * r.qw > 0 ? -1 : 1
        const lowZ = r.qy * r.qz - r.qx * r.qw > 0 ? -1 : 1
        return [
          [x + 4.68 * fit * lowX, h + 4.93, z + 2.42 * fit * lowZ],
          [x, h + 0.3, z],
        ]
      }
      return [
        [x + 6.29 * fit, h + 3.78, z - 2.52 * fit],
        [x, h + 0.37, z],
      ]
    }
    case 'rescue': {
      // Hold the horizon as Pip boards. Follow the boat around the turn,
      // then finish broadside so the step and both jumps stay in frame.
      const boarding = ease(0.29, 0.48, p)
      const since = r.stage ? r.t - r.detail : 0
      const pip = boarding * (1 - ease(1, 2.6, since))
      const approach = ease(0.78, 1, p)
      // Keep both stern motors and Pip's landing in the portrait shot.
      const dock = result && aspect < 1.16 ? 1.1 : 1.39
      const view = 1 - ease(0.12, 0.32, p)
      const a = 0.88 - 0.63 * view - 0.77 * boarding - 2.34 * ease(1.2, 4.56, since) + 0.67 * approach
      const back = (7.47 + pip * 0.74 + 0.48 * approach + 0.62 * view) * fit
      return [
        [x + Math.sin(a) * back, 4.47 + pip * 0.84 - 1.32 * view, z + Math.cos(a) * back],
        [
          x + 1.31 * pip - 1.65 * view,
          1.06 + 0.32 * approach + 0.87 * view,
          z - 2.42 * view - 1.34 * (1 - boarding) - 0.64 * pip + dock * approach,
        ],
      ]
    }
    case 'bridge': {
      const dist = math.clamp(z, -36, 0)
      const reveal = ease(4, 14, -dist)
      const fall = ease(0.4, 8, -y)
      const bank = Math.max(-25.1, dist - 4.43 + reveal * 5.54)
      return [
        [-(5.14 + 4.3 * reveal - fall * 1.4) * fit, 5.9 + Math.min(0, h) * 0.84, math.lerp(bank, -24.5, fall)],
        [x, Math.max(0.36 - sites.bridge.y, h + 0.32), z - 1 + fall],
      ]
    }
    case 'jump': {
      const fly = ease(0.26, 0.51, p)
      const land = ease(0.71, 0.95, p)
      const high = Math.max(0.62, h)
      const drop = Math.min(0, h)
      const width = (4.12 + fly * 9.26 - 11.48 * land) * Math.min(fit, 1.32)
      return [
        [
          x - width,
          high + 3.93 + 1.16 * fly - 2.18 * land + drop * 0.64,
          z + (3.18 + ease(0.08, 0.28, p) * 2.06 + land * 1.73) * fit,
        ],
        [x, high + 0.5 + drop, z - 0.18 - 1.58 * look],
      ]
    }
    case 'delivery': {
      // Move behind Rivet as the cart climbs. Keep the camera inside the
      // workshop roof line even when a portrait screen needs a wider shot.
      const approach = ease(0.52, 1, p)
      return [
        [x + 5.1 - 3.84 * approach, h + 3.66 - 1.03 * approach, z + (4.47 + 2.71 * approach) * fit],
        [x, h + 0.4, z - 0.18 - look * 1.39],
      ]
    }
    case 'climb':
    case 'derby': {
      const hill = j === 'climb'
      const approach = ease(hill ? 0.81 : 0.78, 1, p)
      return [
        [
          x + ((hill ? 6.04 : 5.65) - (hill ? 2.69 : 4.46) * approach) * fit,
          h + 3.51 - approach * 0.88,
          z + (hill ? 3.29 : 3.84) + (hill ? 1.46 : 3.34) * approach,
        ],
        [x, h + (hill ? 0.46 : 0.38), z - 0.18 - look * (hill ? 0.65 : 1.44)],
      ]
    }
  }
}

export class WorksShot {
  private game: Needs
  private desk: Workbench
  private turn = 0
  private pitch = 0.38
  private scale = 1
  private origin = new Vector3()
  private target = new Vector3()
  private aim = new Vector3()
  private previous = ''
  private adjusted = false
  private smooth = false
  private marker = new Vector3()
  private offset = new Vector3()
  private manual = false
  private bearing = 0
  private elevation = 0
  private range = 7
  constructor(game: Needs, desk: Workbench) {
    this.game = game
    this.desk = desk
  }
  reset(j: Job) {
    this.turn =
      j === 'bridge'
        ? 1.55
        : j === 'jump' || j === 'derby'
          ? 2.24
          : j === 'lift'
            ? 0.64
            : j === 'climb'
              ? -1.21
              : j === 'rescue'
                ? -0.77
                : 0.77
    this.pitch = j === 'bridge' ? 0.48 : j === 'egg' ? 0.17 : 0.396
    this.scale = 1
  }
  follow() {
    this.manual = false
  }
  /** Start exactly where the tracking shot was, then hold the chosen bearing through the rest of the run. */
  private takeOver() {
    if (this.manual) return
    this.manual = true
    const v = this.offset.subVectors(this.game.eye, this.aim)
    this.bearing = Math.atan2(v.x, v.z)
    this.range = math.clamp(v.length(), 3.8, 22)
    this.elevation = math.clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), 0.08, 1.47)
  }
  orbit(x: number, y: number, watch = false) {
    if (watch) {
      this.takeOver()
      this.bearing -= x * 0.009
      this.elevation = math.clamp(this.elevation + y * 0.006, 0.08, 1.47)
      return
    }
    this.turn -= x * 0.009
    this.pitch = math.clamp(this.pitch + y * 0.006, 0.064, 1.43)
  }
  zoom(v: number, watch = false) {
    if (watch) {
      this.takeOver()
      this.range = math.clamp(this.range * Math.exp(v), 3.8, 22)
      return
    }
    this.scale = math.clamp(this.scale * Math.exp(v), 0.5, 1.42)
  }
  release() {
    if (this.game.works) this.game.works.sight = null
    const c = this.game.stage.camera
    if (this.adjusted) {
      c.clearViewOffset()
      this.game.stage.csm.updateFrustums()
      this.adjusted = false
    }
    this.previous = ''
  }
  private meeting(job: Job | null, s: number) {
    const at = job ? greet(job) : workshopDoor
    this.target.copy(at)
    this.target.y += 1.05
    const angle = job ? station(job).yaw + 0.235 : 0.167
    const award = !job && this.game.sim.engineering!.complete
    if (award) this.target.x += 0.77
    const r = s * (award ? 4.48 : job ? 3.02 : 3.21)
    this.origin.set(this.target.x + Math.sin(angle) * r, at.y + 1.39 + 0.074 * r, at.z + Math.cos(angle) * r)
  }
  private assembly(job: Job, ratio: number) {
    const site = sites[job]
    const r = this.scale * distance(job, ratio, this.turn, this.pitch)
    this.target.copy(point(site, ...center(job)))
    const t = site.yaw + this.turn
    this.origin
      .set(Math.sin(t) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(t) * Math.cos(this.pitch))
      .multiplyScalar(r)
      .add(this.target)
  }
  private dock(index: number, ratio: number) {
    const d = cranes[index],
      p = sites.lift,
      side = Math.sign(d.x)
    const scale = Math.max(1, (index === 0 ? 0.92 : 1.05) / ratio)
    // Look back at the yard from across the inlet. Bay three would be
    // behind the tower from the controller's normal viewpoint.
    this.target.set(p.x + d.x + side * 2.34, p.y + 10.52, p.z + (index === 0 ? -13 : -10.3))
    if (index === 0) this.origin.set(-24, 22.1, -25.2)
    else this.origin.set(28.4, 18.76, -20.2)
    this.origin.multiplyScalar(scale).add(this.target)
  }
  private labels(index: number, c: PerspectiveCamera) {
    c.updateMatrixWorld()
    const p = sites.lift
    for (const [i, b] of cranes[index].bays.entries()) {
      this.marker.set(p.x + b.x, p.y + b.y * (i === 2 ? 0.88 : 0.69), p.z + b.z).project(c)
      this.desk.dispatch?.place(i, ((1 + this.marker.x) * innerWidth) / 2, ((1 - this.marker.y) * innerHeight) / 2)
    }
  }
  camera(c: PerspectiveCamera, dt: number, scene: Screen, j: Job, index: number) {
    if (scene === 'roam' || scene === 'chart') {
      this.release()
      return false
    }
    const g = this.game
    const full = scene === 'run' || scene === 'review'
    const { x, y, w, h } = full ? { x: 0, y: 0, w: innerWidth, h: innerHeight } : this.desk.framing
    const s = innerHeight / h,
      ratio = w / h
    // Keep a fixed viewpoint when a phone stacks the controls below the shot.
    const field = full ? math.clamp(0.78 / ratio, 1, 1.61) : s
    const fov = 2 * math.radToDeg(Math.atan(Math.tan(math.degToRad(53 / 2)) * field))
    const left = Math.round((innerWidth - w) / 2 - x),
      top = Math.round((innerHeight - h) / 2 - y)
    if (
      !this.adjusted ||
      Math.abs(c.fov - fov) > 0.1 ||
      !c.view ||
      c.view.fullWidth !== innerWidth ||
      c.view.fullHeight !== innerHeight ||
      c.view.offsetX !== left ||
      c.view.offsetY !== top
    ) {
      this.adjusted = true
      c.fov = fov
      c.setViewOffset(innerWidth, innerHeight, left, top, innerWidth, innerHeight)
      g.stage.csm.updateFrustums()
    }
    if (scene === 'welcome' || scene === 'brief') this.meeting(scene === 'brief' ? j : null, 1)
    else if (scene === 'edit') this.assembly(j, ratio)
    else if (scene === 'dispatch') this.dock(index, ratio)
    else {
      const r = g.works!.review ?? g.sim.engineering!.shown(j)!
      const [from, at] = tracking(j, r, ratio, scene === 'result')
      this.target.copy(point(sites[j], ...at))
      this.origin.copy(point(sites[j], ...from))
      // Frame the whole build above the result card, even in a narrow portrait view.
      if (scene === 'result' && ratio < 1.05)
        this.origin
          .sub(this.target)
          .multiplyScalar(Math.min(1.6, 1.05 / ratio))
          .add(this.target)
      if (full && this.manual) {
        const height = r.y + floorOf(j) + (j === 'flood' ? r.detail : 0)
        const aim = j === 'egg' || j === 'lift' ? 1.32 : 0.52
        this.target.copy(point(sites[j], r.x, height + aim, r.z))
        this.origin.setFromSphericalCoords(this.range, Math.PI / 2 - this.elevation, this.bearing).add(this.target)
      }
    }
    const id = scene + j
    this.smooth = this.previous === id && scene === 'run'
    this.previous = id
    const damping = this.smooth ? 1 - Math.exp(-dt * 17) : 1
    g.eye.lerp(this.origin, damping)
    this.aim.lerp(this.target, damping)
    // The hillside climbs underneath a low, forward-looking shot.
    if (this.manual || scene === 'edit') g.eye.y = Math.max(g.eye.y, g.sim.terrain.heightAt(g.eye.x, g.eye.z) + 0.47)
    g.works!.sight = full || scene === 'edit' || scene === 'result' ? this.aim : null
    c.position.copy(g.eye)
    c.lookAt(this.aim)
    g.figure.root.visible = false
    if (scene === 'dispatch') this.labels(index, c)
    if (scene === 'edit') {
      c.updateMatrixWorld()
      const d = g.works!.preview ?? g.sim.engineering!.at(j).design
      const side = Math.sign(Math.sin(this.turn)) || 1
      for (let n = 0; n < d.length; n++) {
        const i = (n + index) % d.length
        this.marker.copy(point(sites[j], ...mount(j, i, d, side))).project(c)
        const sx = (1 + this.marker.x) * innerWidth * 0.5,
          sy = (1 - this.marker.y) * innerHeight * 0.5
        this.desk.studs.place(i, sx, sy, this.desk.framing)
      }
    }
    return true
  }
}
