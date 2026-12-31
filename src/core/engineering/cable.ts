import { Euler, Quaternion, Vector3 } from 'three'
import type { Plan } from './layout.ts'
import { climb, level, sites } from './sites.ts'

// The east line runs uphill. The cabin hangers always pass outside the support rollers.
export const lineX = sites.climb.x + 11.9
export const returnRadius = 2.8
const headroom = 13.25
export const valley = 4,
  summit = 80
export const highLine = (d: number) => sites.climb.y + level(climb, d) + headroom
export const masts = [32, 59]
const bends = [valley, 9, ...masts, 76, summit]
const grade = [0, 0, 0.334, 0.234, 0, 0]

// Fit a continuous tangent through the rollers. Leave a level lead into each bullwheel.
function height(d: number) {
  let i = 0
  while (i < bends.length - 2 && bends[i + 1] < d) i++
  const a = bends[i],
    b = bends[i + 1],
    u = (d - a) / (b - a),
    v = 1 - u
  const y = highLine(a) + (highLine(b) - highLine(a)) * u * u * (1 + 2 * v)
  return y + u * v * (b - a) * (grade[i] * v - grade[i + 1] * u)
}

// Sample once in meters. The same segments are drawn, measured for speed and followed by each grip.
const cable = Array.from({ length: summit - valley + 1 }, (_, i) => height(i + valley))
const lengths = [0]
for (let n = 1; n < cable.length; n++) lengths.push(lengths[n - 1] + Math.hypot(1, cable[n] - cable[n - 1]))
const length = lengths[lengths.length - 1]

export const mastAngle = (d: number) => Math.atan(grade[bends.indexOf(d)])

export function ropeway(p: Plan) {
  const { x, z } = sites.climb
  p.add('Lodge', x - 12, highLine(75) - headroom, z - 76, 0.37, [0, 3.14, 0, 9.81, 6.85, 6.91])
  for (const d of [valley, summit]) {
    const top = d === summit,
      h = highLine(d) - headroom
    p.add(top ? 'Summit' : 'Valley', lineX, h, z - d, top ? Math.PI : 0, [0, 7.759, 0, 10.638, 0.492, 9.874])
    p.solid(lineX, h + 15.064, z - d, 11.2, 1.24, 10.18)
    for (const s of [-1, 1])
      for (const f of [-1, 1]) p.solid(lineX + s * 4.975, h + 7.25, z - d + 4.428 * f, 0.583, 14.5, 0.586)
    p.solid(lineX, h + 6.542, z - d, 1.81, 13.08, 1.76)
  }
  for (const d of masts) {
    p.add('Pylon', lineX, highLine(d) - headroom, z - d, 0, [0, 6.5, 0, 1.05, 13, 1.05])
    const roller = p.add('Yoke', lineX, highLine(d), z - d)
    roller.pitch = mastAngle(d)
  }
  for (let n = 1; n < cable.length; n++) {
    const y = cable[n - 1],
      diff = cable[n] - y
    for (const s of [-1, 1]) {
      const c = p.add('Cable', lineX + s * returnRadius, y + diff * 0.5, z - valley - n + 0.5)
      c.pitch = Math.atan(diff)
      c.size[2] = lengths[n] - lengths[n - 1] + 0.012
    }
  }
}

const run = 16,
  bend = 5,
  half = run + bend
export const lap = 2 * half,
  cabinCount = 6
const slow = (Math.PI * returnRadius) / bend,
  ramp = 3
export const lineSpeed = (length - slow * ramp) / (run - ramp)
// Ease the grip out of the slow terminal conveyor, then onto the haul rope.
function travel(t: number): number {
  if (t > run / 2) return length - travel(run - t)
  if (t >= ramp) return lineSpeed * t - (lineSpeed - slow) * ramp * 0.5
  const u = t / ramp
  return slow * t + (lineSpeed - slow) * ramp * u * u * u * (1 - 0.5 * u)
}

const orientation = new Euler()
export class Cabin {
  readonly grip = new Vector3()
  readonly center = new Vector3()
  readonly rotation = new Quaternion()
  pitch = 0
  yaw = 0
  advance(time: number) {
    const phase = time % lap,
      back = phase >= half,
      t = phase % half
    const turn = back ? Math.PI : 0
    let swing = 0,
      lean = 0
    if (t < run) {
      const s = back ? length - travel(t) : travel(t)
      let i = 0
      while (i < cable.length - 2 && lengths[i + 1] < s) i++
      const u = (s - lengths[i]) / (lengths[i + 1] - lengths[i])
      const dy = cable[i + 1] - cable[i]
      this.yaw = turn
      this.pitch = Math.atan(back ? -dy : dy)
      this.grip.set(lineX + (back ? -returnRadius : returnRadius), cable[i] + u * dy, sites.climb.z - valley - i - u)
      // Inertia at the two speed changes. The cabin, unlike the grip, stays plumb on grades.
      const a = Math.min(t, run - t) / ramp
      if (a < 1) swing = (t < run / 2 ? 1 : -1) * a * (1 - a) * 0.221
    } else {
      const u = (t - run) / bend,
        angle = turn + Math.PI * u
      this.pitch = 0
      this.yaw = angle
      const d = back ? valley : summit
      this.grip.set(
        lineX + returnRadius * Math.cos(angle),
        highLine(d),
        sites.climb.z - d - returnRadius * Math.sin(angle),
      )
      lean = 0.059 * Math.sin(Math.PI * u)
    }
    this.rotation.setFromEuler(orientation.set(-swing, this.yaw, lean, 'YXZ'))
    this.center.set(0, -3.611, 0).applyQuaternion(this.rotation).add(this.grip)
  }
}

export class Ropeway {
  readonly cars = Array.from({ length: cabinCount }, () => new Cabin())
  wheel = 0
  rollers = 0
  step(t: number) {
    for (let i = 0; i < this.cars.length; i++) this.cars[i].advance(Math.max(0, t) + (i * lap) / cabinCount)
    this.wheel = (t * lineSpeed) / returnRadius
    this.rollers = (t * lineSpeed) / 0.281
  }
}
