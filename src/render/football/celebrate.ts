import * as T from 'three'
import { team, touchdown, winner, clamp, type Field } from '../../core/football/field.ts'
import { grounded } from '../../core/football/low.ts'
import { rest } from '../../core/football/moments.ts'
import { neutral, type Stance } from './technique.ts'
import { COLORS } from './paint.ts'
import { grid, YARD } from './scale.ts'

const curve = (t: number, start: number, span: number) => T.MathUtils.smoothstep(t, start, start + span)
const jump = (t: number, at: number, span: number) => {
  const u = clamp((t - at) / span, 0, 1)
  return 4 * u * (1 - u)
}
const variety = (s: Field) => (s.snap + 3 * s.carrier + s.drive) % 4
export function danceTime(s: Field, stop: number) {
  const p = s.players[s.carrier]
  // Whoever scored on the ground gets up first.
  return stop - (s.hold || p.move === 'layout' ? 1.07 : grounded(p) ? 0.98 : 0.43)
}
/** Find a clear sightline from one shoulder. Give players on the goal
 * line the most weight, and prefer looking back across the field. */
export function openSide(s: Field) {
  const hero = s.players[s.carrier],
    f = s.picked ? -1 : 1
  let weight = hero.x * 0.027
  for (const d of s.players)
    if (d !== hero) {
      const x = d.x - hero.x,
        y = (d.y - hero.y) * f
      if (y > -0.35 && y < 7) weight += Math.sign(x) / (Math.hypot(x, y) + 0.01)
    }
  return weight > 0 ? -1 : 1
}
/** Get clear of the pile before switching from the catch or tackle animation.
 * The carrier stays on the same yard line throughout the broadcast. */
export function greeting(s: Field, i: number, stop: number, yaw: number) {
  if (!touchdown(s) || s.phase !== 'dead') return yaw
  const hero = s.players[s.carrier],
    p = s.players[i]
  const look =
    i === s.carrier
      ? (s.picked ? Math.PI : 0) + (s.picked ? 1 : -1) * openSide(s) * 0.56
      : Math.atan2(p.x - hero.x, hero.y - p.y)
  const t = danceTime(s, stop)
  const f = curve(t, -0.07, 0.48)
  return yaw + Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)) * f
}
function mix(a: Stance, b: Stance, k: number) {
  for (const key of Object.keys(b) as (keyof Stance)[]) a[key] += (b[key] - a[key]) * k
}
function spike(a: Stance, t: number) {
  const back = curve(t, 0, 0.34),
    drive = curve(t, 0.37, 0.32),
    recover = curve(t, 0.72, 0.61)
  const load = back - drive,
    finish = drive - recover
  a.right = 1.22 + 2.32 * back - 3.95 * drive + 1.62 * recover
  a.left = 0.2 + 1.1 * back - 0.68 * drive + 1.96 * recover
  a.twist = -0.58 * load + 0.46 * finish
  a.lean = -0.23 * load + 0.76 * finish
  a.lift = 0.31 * jump(t, 0.11, 0.49)
  a.legL = 0.64 * load - 0.13 * finish
  a.legR = -0.54 * load - 0.71 * finish
  a.hip = 0.26 * finish
  a.wide = 0.24
  a.nod = 0.12 * load - 0.17 * finish
  a.spreadL = -0.39 - 0.7 * finish - 0.71 * recover
  a.spreadR = 0.13 + 1.09 * recover
  a.right += 1.48 * recover
  a.scan = 0.59 * Math.sin(t * 4) * recover
}
function surf(a: Stance, t: number) {
  const rock = Math.sin(t * 5)
  a.hip = 0.19 + rock * 0.05
  a.wide = 0.37
  a.twist = 0.63 * rock
  a.spreadL = -1.48
  a.spreadR = 1.56
  a.lean = 0.12 * rock
  a.tilt = 0.22 * rock
  a.nod = 0.16
  a.scan = 0.2 + 0.41 * Math.cos(t * 5)
  a.legL = 0.18
  a.legR = -0.26
  a.step = 0.14 * rock
}
function shuffle(a: Stance, t: number) {
  const beat = Math.sin(t * 9.25)
  a.lift = 0.16 * Math.abs(beat)
  a.legL = Math.max(0, beat) * 0.97
  a.legR = Math.max(0, -beat) * 0.97
  a.spreadL = -0.32
  a.spreadR = 0.31
  a.twist = -0.63 * beat
  a.tilt = 0.109 * beat
  a.left = 1.76 - beat
  a.right = 1.94 + beat
  a.nod = 0.15 * Math.cos(t * 18.5)
  a.wide = 0.16
  a.step = 0.18 * beat
}
function salute(a: Stance, t: number) {
  const launch = curve(t, 0.26, 0.29)
  const hop = jump(t, 0.33, 0.68)
  const stomp = jump(t, 1.01, 0.34)
  a.hip = 0.27 * (1 - launch) + 0.19 * stomp
  a.lift = 0.66 * hop
  a.lean = 0.14 - 0.24 * launch + stomp * 0.27
  a.right = 1.25 + 1.83 * launch
  a.left = 1.6 - 1.45 * launch + 1.31 * curve(t, 1.13, 0.34)
  a.crossL = -0.47
  a.spreadR = 0.22
  a.legR = hop * 0.92
  a.legL = -hop * 0.92
  a.nod = 0.36 * launch - 0.48 * curve(t, 1.1, 0.47)
  a.twist = 0.35 * hop
  a.wide = 0.14 + stomp * 0.16
}
export function celebrate(a: Stance, s: Field, i: number, stop: number) {
  const t = danceTime(s, stop)
  if (t <= 0) return
  const b = neutral()
  if (i === s.carrier) {
    if (variety(s) === 0) spike(b, t)
    else if (variety(s) === 1) salute(b, t)
    else if (variety(s) === 2) surf(b, t)
    else shuffle(b, t)
    if (s.tuck < 0) {
      const { left, right, crossL, crossR, spreadL, spreadR } = b
      b.left = right
      b.right = left
      b.crossL = -crossR
      b.crossR = -crossL
      b.spreadL = -spreadR
      b.spreadR = -spreadL
      b.twist *= -1
    }
  } else {
    const wave = Math.sin(t * 4.3 + i * 2.9)
    b.nod = -0.24
    b.lean = 0.21
    b.scan = 0.37 * wave
    if (i % 3 === 2) {
      b.wide = 0.19
      b.left = b.right = -0.31
      b.spreadL = -0.16
      b.spreadR = 0.16
      b.nod = -0.45
    } else if (i % 3 === 0) {
      b.spreadL = -0.59
      b.spreadR = 0.59
      b.right = b.left = 0.36
      b.tilt = 0.11 * wave
    }
  }
  mix(a, b, curve(t, 0, 0.26))
}
/** Start a spike at the glove transform on release. Each hop loses
 * vertical energy, with one last lateral kick from the point of the ball. */
export class Spike {
  private snap = -1
  private readonly from = new T.Vector3()
  private readonly heading = new T.Vector3()
  update(s: Field, h: number, ball: T.Object3D, shadow: T.Mesh, yaw: number) {
    if (!touchdown(s) || s.phase !== 'dead' || variety(s) !== 0) {
      this.snap = -1
      return
    }
    const dt = danceTime(s, rest(s) - s.left) - 0.552
    if (dt < 0) {
      this.snap = -1
      return
    }
    if (this.snap !== s.snap) {
      this.snap = s.snap
      this.from.copy(ball.position)
      this.heading.set(0.47 * s.tuck, 0, -1).applyAxisAngle(axis, yaw)
    }
    const z = Math.max(0, this.from.y - h - 0.145)
    const ground = (Math.sqrt(49 + 19.62 * z) - 7) / 9.81
    let y = z - 7 * dt - 4.905 * dt * dt,
      left = dt - ground,
      up = 5.06
    for (let j = 0; j < 5 && left > 0; j++) {
      y = up * left - 4.905 * left * left
      left -= (2 * up) / 9.81
      up *= 0.52
    }
    const t = Math.min(dt, 2.23)
    ball.position.copy(this.from).addScaledVector(this.heading, (1 - Math.exp(-t * 0.97)) * 2.04)
    ball.position.y = h + 0.145 + Math.max(0, y)
    ball.rotation.set(0.3 + t * 8, yaw + t * 2.97, t * 10.6)
    shadow.position.set(ball.position.x, h + 0.035, ball.position.z)
    shadow.visible = true
  }
}
const axis = new T.Vector3(0, 1, 0)
const random = (i: number) => {
  const a = Math.sin(i * 721.83 + 923.04) * 19852
  return a - Math.floor(a)
}
const bead = new T.Object3D()
/** One draw call for the two corner cannons. Ballistic launch, air drag,
 * flutter, then a softer fall as the paper loses speed. */
export class Streamers {
  private readonly paper = new T.InstancedMesh(
    new T.PlaneGeometry(0.065, 0.146),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    316,
  )
  private last = -1
  private end = -1
  private age = 0
  constructor(scene: T.Object3D) {
    this.paper.frustumCulled = false
    scene.add(this.paper)
  }
  update(s: Field, h: number, dt: number, still: boolean) {
    const final = s.phase === 'over',
      score = s.phase === 'dead' && touchdown(s)
    this.paper.visible = false
    if (still || (!score && !final)) return
    const side = final ? winner(s) : team(s.carrier)
    const p = s.players[s.carrier],
      x = final ? 0 : p.x * YARD,
      z = final ? -2.59 : grid(p.y)
    if (final) {
      if (this.end !== s.snap) {
        this.age = 0
        this.end = s.snap
      }
      this.age += dt
    }
    const t = final ? this.age : rest(s) - s.left - 0.64
    if (t < 0 || t > 5.3) return
    if (side !== this.last) {
      const tint = [COLORS[side][1], '#ffd441', '#fffcee', COLORS[side][0]]
      for (let n = 0; n < this.paper.instanceMatrix.count; n++) this.paper.setColorAt(n, new T.Color(tint[n % 4]))
      this.paper.instanceColor!.needsUpdate = true
      this.last = side
    }
    const f = final ? 1 : s.picked ? -1 : 1
    let num = 0
    for (let n = 0; n < this.paper.instanceMatrix.count; n++) {
      const a = t - random(n) * 0.46
      if (a < 0) continue
      const sign = n % 2 ? 1 : -1
      const fall = 4.1 + random(n + 401) * 4.95
      const bend = 1 - Math.exp(-a * 1.62)
      const drift = Math.sin(n * 3.33 + a * 4.1)
      const y = final ? 7.12 + fall * 0.76 - 3.35 * a + drift * 0.24 : 0.19 + fall * bend - a * 2.28 + drift * 0.24
      if (y < 0.05) continue
      const dx = final ? sign * random(n + 802) * 10.8 : sign * (5.3 - (random(n + 802) * 8.11 + 1.73) * bend)
      const dz = final ? random(n + 9) * 7.45 - 3.32 : 0.75 + random(n + 9) * 3.9
      bead.position.set(x + dx + drift * 0.27, h + y, z + f * dz)
      bead.rotation.set(a * 7.4 + 9 * n, 2 * n + a * 6.47, n * 3.7 + a * 5.6)
      bead.scale.setScalar((0.54 + random(n + 100) * 0.56) * Math.min(1, y * 3))
      bead.updateMatrix()
      this.paper.setMatrixAt(num++, bead.matrix)
    }
    this.paper.count = num
    this.paper.visible = num > 0
    this.paper.instanceMatrix.needsUpdate = true
  }
}
