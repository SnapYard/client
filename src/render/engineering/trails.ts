import { Color, Vector3 } from 'three'
import { legs } from '../../core/engineering/air.ts'
import { rolling, wheelsAt } from '../../core/engineering/rig.ts'
import { sites, type Job, SPAN, PANEL } from '../../core/engineering/sites.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import { NO_ROOFS } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import type { Effects } from '../effects.ts'
import type { Workpiece } from './workpiece.ts'

const dust = new Color(0xe6b578),
  foam = new Color(0xc7faff),
  charge = new Color(0x67ffe7),
  smoke = new Color(0xd8e8e7)
const _p = new Vector3(),
  _v = new Vector3(),
  _d = new Vector3()
function on(b: Workpiece, x: number, y: number, z: number) {
  return _p
    .set(x, y, z)
    .applyQuaternion(b.load.quaternion)
    .add(b.load.position)
    .applyQuaternion(b.root.quaternion)
    .add(b.root.position)
}

/** Follow the measured chassis and its yaw. Drops and wheel dust stay in the world behind it. */
function spray(b: Workpiece, r: Run, t: number, e: Effects, ripple: boolean) {
  const speed = Math.min(1, Math.abs(r.speed) * 0.095)
  if (speed < 0.1) return
  for (const s of [-1, 1]) {
    const p = on(b, s * 1.247, -0.37, 1.648)
    p.y = waterHeight(p.x, p.z, t, NO_ROOFS) + 0.119
    if (ripple) e.splash(p, t, 'ripple')
    for (let i = 0; i < 4; i++) {
      _v.set(s * (0.53 + 3 * Math.random()), 0.41 + Math.random() * 1.81, 1.2 + 2.3 * Math.random())
      _v.applyQuaternion(b.load.quaternion).applyQuaternion(b.root.quaternion)
      e.mote(p, _v, foam, 0.22 * speed, 0.38)
    }
    const q = on(b, s * 1.15, -0.36, -1.53)
    q.y = waterHeight(q.x, q.z, t, NO_ROOFS) + 0.148
    e.puff(q, 2, 1.28, foam, 0.23 * speed, 1.17 * speed)
  }
}

function current(b: Workpiece, r: Run, d: number[], e: Effects) {
  for (const [i, [x, z]] of legs.entries()) {
    if (!d[i]) continue
    for (let n = 0; n < 4; n++) {
      const rad = d[i] === 2 ? 0.405 : 0.216
      const a = r.t * 6.33 + n * Math.PI * 0.5 + i
      const grounded = r.y < 0.4
      const reach = grounded ? 0.62 : rad
      const pos = on(b, x * 1.63 + Math.cos(a) * reach, grounded ? 0.42 : -0.026, z * 1.63 + Math.sin(a) * reach)
      if (grounded) _v.set(Math.cos(a) * 1.92, 0.94, Math.sin(a) * 1.92)
      else _v.set(Math.cos(a) * 0.4, -1.82 - r.detail * 3.61, Math.sin(a) * 0.4)
      _v.applyQuaternion(b.load.quaternion)
      e.mote(pos, _v, charge, rad * 0.45, 0.27)
    }
  }
}

function scatter(b: Workpiece, r: Run, e: Effects) {
  const j = b.job
  if ((j === 'jump' && r.stage === 2) || j === 'egg') {
    e.puff(on(b, 0, j === 'egg' ? -r.y : -0.5, 0), 16, 3.1, j === 'egg' ? smoke : dust, 0.48, 0.88)
  } else if (j === 'lift') {
    e.puff(on(b, 0, -r.y, 0), 28, 3.5, dust, 0.51, 1.76)
  } else if (j === 'bridge') {
    const p = _p
      .set(0, 0, -(SPAN + (r.stage - 0.5) * PANEL))
      .applyQuaternion(b.root.quaternion)
      .add(sites.bridge)
    e.puff(p, 10, 2.71, dust, 0.51, 1.6)
    e.sparks(p, 32)
  } else if (j === 'derby') {
    const p = on(b, 0, 0.46, -2.58)
    e.puff(p, 12, 3.9, dust, 0.64, 1.7)
    e.sparks(p, 41, _d.set(0, 1, -4))
  }
}

export class Trails {
  private stage = 0
  private age = -1
  private burst = false
  private interval = 0
  private ripple = 0
  private splash = false
  update(b: Workpiece, r: Run | null, d: number[], time: number, eye: Vector3, e: Effects) {
    if (!r || r.t < this.age) {
      this.stage = 0
      this.age = -1
      this.interval = 0
      this.ripple = 0
      this.splash = false
      this.burst = false
    }
    if (!r || r.t === this.age) return
    const j: Job = b.job
    this.age = r.t
    const spot = on(b, 0, 0, 0)
    const close = eye.distanceToSquared(spot) < 64 ** 2
    if (r.stage !== this.stage) {
      if (close && r.stage) scatter(b, r, e)
      this.stage = r.stage
    }
    if (!close) return
    if (!this.splash && (j === 'bridge' || j === 'jump') && r.y + sites[j].y < 0.48) {
      this.splash = true
      for (const x of [-1, 0, 1]) e.splash(on(b, x, 0, 0), time, 'plunge')
    }
    if (!this.burst && (r.done || (j === 'egg' && r.note))) {
      this.burst = true
      if (r.pass) {
        for (const side of [-1, 1]) e.sparks(on(b, side * 1.68, 0.31, 0), 26, _d.set(side * 0.27, 1.4, 0))
      } else if (j === 'egg') e.puff(on(b, 0, 0.5, 0), 16, 1.46, dust, 0.27, 2.7)
    }
    if (r.t < this.interval || r.done) return
    this.interval = r.t + 0.044
    if (j === 'rescue') {
      spray(b, r, time, e, r.t >= this.ripple)
      if (r.t >= this.ripple) this.ripple = r.t + 0.19
    }
    if (j === 'lift' && r.detail > 0.08) current(b, r, d, e)
    if (rolling(j) && r.tires && r.contact && r.load > 0) {
      const z = j === 'delivery' || j === 'bridge' ? 1.4 : wheelsAt(false, d) * 0.35
      for (const side of [-1, 1]) {
        const slip = r.tires[side < 0 ? 11 : 15]
        if (slip > 0.58 && r.speed < 6)
          e.puff(on(b, side * 0.94, -0.47, z), 1, 0.54, smoke, Math.min(0.29, 0.093 * slip), 0.49)
      }
    }
  }
}
