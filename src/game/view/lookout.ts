import * as THREE from 'three'
import { CALL } from '../../core/lookout.ts'
import { smooth } from '../../core/noise.ts'
import type { Perch } from '../../core/rider.ts'
import { brace } from '../../render/tension.ts'
import type { Game } from '../game.ts'
import { REDUCED_MOTION } from './motion.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'eye' | 'fly' | 'input' | 'sim' | 'toolbox' | 'view' | 'yaw'>>

const _e = new THREE.Euler(0, 0, 0, 'YXZ')

/** A glance over the rail while waiting at the line. Never steer the player or change their aim. */
export class LookoutView {
  private weight = 0
  private passed = false
  private readonly last = new THREE.Vector3()
  private readonly facing = new THREE.Quaternion()
  /** The normal crosshair and touch hint would cover its mouth. */
  get watching() {
    return this.weight > 0.06
  }
  rest() {
    this.weight = 0
    this.passed = false
  }
  /** Narrow the field only after the view has cleared the rider and the rail. */
  field(normal: number, aspect: number) {
    const close = Math.max(25, Math.min(49, 16 / aspect))
    return normal + (close - normal) * smooth(0.18, 1, this.weight)
  }
  shot(g: Needs, look: THREE.Quaternion, dt: number) {
    const { sim, fly, input, view } = g,
      l = sim.worms.lookout,
      c = sim.character,
      p = c.pos
    if (REDUCED_MOTION || !l || fly || c.seat || c.perch || c.roost || g.toolbox.held || g.toolbox.kit) {
      this.rest()
      return
    }
    const w = l.called
    if (w?.call !== CALL.rising) {
      this.rest()
      return
    }
    const waiting =
      c.grounded &&
      !sim.input.x &&
      !sim.input.z &&
      !sim.input.jump &&
      !input.buttons.some(Boolean) &&
      Math.abs(p.y - l.line.y) < 0.55 &&
      Math.abs(p.x - l.line.x) < 2.7 &&
      Math.abs(p.z - l.line.z) < 5 &&
      g.clock - view.looked > 0.65 &&
      Math.cos(g.yaw) < -0.63
    if (this.weight && !waiting) this.passed = true
    if (this.passed || !waiting || (!this.weight && w.out > 22)) {
      this.weight = Math.max(0, this.weight - dt * 5.5)
    } else {
      // Look out past the light and hand the view back with more than two seconds to spare.
      const desire = smooth(0, 14, w.out) * (1 - smooth(34, 49, w.out))
      this.weight = Math.min(desire, this.weight + dt * 1.35)
      this.last.set(p.x, l.line.y + 4.8, l.line.z + 0.6)
      const h = w.head,
        dx = this.last.x - h.x - 4,
        dz = this.last.z - h.z
      this.facing.setFromEuler(
        _e.set(Math.atan2(l.base.y + 7.7 - this.last.y, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0),
      )
    }
    if (!this.weight) return
    g.eye.lerp(this.last, this.weight)
    look.slerp(this.facing, this.weight)
  }
}

/** Glance a little over the downhill shoulder during payout so both ropes clear the studs.
 * Letting go or looking around early blends back into the normal chase view. */
export class Winches {
  private angle = 0
  /** Ease above the studs, then restore the ordinary chase view as the rider starts steering. */
  aim(since: number) {
    return REDUCED_MOTION ? -0.3 : -0.24 - 0.17 * smooth(0, 0.26, since) + 0.11 * smooth(0.66, 1.68, since)
  }
  turn(p: Perch | null, dt: number) {
    if (REDUCED_MOTION || (!p && !this.angle)) return 0
    const target = p?.riding
      ? THREE.MathUtils.clamp(0.82 * p.angle, -0.2, 0.2) * smooth(0, 0.34, p.since) * (1 - smooth(0.68, 1.62, p.since))
      : 0
    this.angle += (target - this.angle) * (1 - Math.exp(-(target ? 13 : 5) * dt))
    if (!target && Math.abs(this.angle) < 0.0001) this.angle = 0
    return this.angle
  }
}

/** One small forward tug when both winches take the load. The normal frame supplies the starting pose every time. */
export function takeLoad(camera: THREE.PerspectiveCamera, since: number) {
  if (REDUCED_MOTION) return
  const k = brace(since)
  if (k) {
    camera.translateZ(-0.082 * k)
    camera.rotateX(-0.012 * k)
  }
}
