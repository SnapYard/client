import * as THREE from 'three'
import { def, STEERING, extras } from '../../core/catalog.ts'
import { FIN, SCREW } from '../../core/catalog/marine.ts'
import { type Fit, tireKey, wheelsAt } from '../../core/engineering/rig.ts'
import { wheelSlot, type Run } from '../../core/engineering/test-rig.ts'
import type { Foundry } from './foundry.ts'

const up = new THREE.Vector3(0, 1, 0),
  shaft = new THREE.Vector3(0, 0, 1)
const column = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), (STEERING.tilt * Math.PI) / 180)
type Animate = (r: Run) => void
/** The windshields of the workshop's cars are drawn lower than a player's own, for the bar on top to run below the smiles of their
 * drivers, and a little farther ahead, clear of the hands on the wheel. */
const WINDSHIELD = { height: 0.85, ahead: 0.06 }
/** The big engine of the bridge's courier stands between its headlights and wheel arches, which are as wide as its base. It is drawn
 * this much slimmer, so that the base ends inside them. */
const SLIM = 0.96

/** Link 0 is the fixed shell. Moving links use the same axles and pivots as free-build. */
export class Linkages {
  private on: Animate[] = []
  fit(k: Foundry, root: THREE.Group, f: Fit) {
    const o = k.part(root, f),
      d = def(f[0])
    if (f[0] === 'rally-screen') {
      o.scale.y = WINDSHIELD.height
      o.position.z -= WINDSHIELD.ahead
    }
    if (f[0] === 'engine-v8') o.scale.set(SLIM, 1, SLIM)
    for (let i = 0; i < extras(d); i++) {
      const bit = k.part(o, [f[0], f[1], 0, 0, 0], i + 1)
      bit.userData.moving = true
      if (d.axle && d.p) {
        const { springBase: base, springTop: top } = d.p
        const slot = wheelSlot(f[4] < 0, i < 2 ? -1 : 1)
        this.on.push(r => {
          const lift = r.tires?.[slot] ?? (f[4] < 0 ? r.front : r.back)
          if (i % 2) {
            const squeeze = lift / (top - base)
            bit.scale.y = 1 - squeeze
            bit.position.y = top * squeeze
          } else bit.position.y = lift
        })
      } else if (d.seat || d.marine) {
        const pivot = d.seat ? STEERING : d.marine === 'rudder' ? FIN : SCREW
        const axis = d.seat ? column : d.marine === 'rudder' ? up : shaft
        const center = new THREE.Vector3(0, pivot.y, pivot.z)
        this.on.push(r => {
          bit.quaternion.setFromAxisAngle(
            axis,
            d.seat ? -r.steer * 1.3 : d.marine === 'rudder' ? r.steer * 0.62 : r.roll * 2.8,
          )
          bit.position.copy(center).applyQuaternion(bit.quaternion).negate().add(center)
        })
      }
    }
  }
  wheels(k: Foundry, root: THREE.Group, d: number[]) {
    for (const front of [true, false]) {
      const id = tireKey(d[front ? 2 : 4])
      if (!id) continue
      for (const side of [-1, 1]) {
        const rim = k.part(root, [
          id,
          'Light Gray',
          (side * 0.75) / 0.35,
          -0.16 / 0.14,
          wheelsAt(front, d),
          side > 0 ? 0 : 4,
        ])
        rim.userData.moving = true
        const radius = def(id).wheel!.radius
        const slot = wheelSlot(front, side)
        this.on.push(r => {
          const a = r.tires
          rim.position.y = -0.16 + (a?.[slot] ?? (front ? r.front : r.back))
          const spin = a?.[slot + 2] ?? r.roll / radius
          const turn = a?.[slot + 1] ?? (front ? r.steer * 0.51 : 0)
          rim.rotation.set(-spin * side, (side > 0 ? 0 : Math.PI) - turn, 0, 'YXZ')
        })
      }
    }
  }
  step(r: Run) {
    for (const fn of this.on) fn(r)
  }
}
