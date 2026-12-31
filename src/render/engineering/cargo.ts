import type * as THREE from 'three'
import { generatorX, legs } from '../../core/engineering/air.ts'
import { radioX } from '../../core/engineering/water.ts'
import { type Job } from '../../core/engineering/sites.ts'
import { frame, hull, wheelsAt, wheelsFor, rolling, sailing } from '../../core/engineering/rig.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import type { Foundry } from './foundry.ts'
import { Parachute } from './parachute.ts'
import { Linkages } from './moving.ts'

export class Cargo {
  private moving = new Linkages()
  private legs: THREE.Group[] = []
  private fans: THREE.Group[] = []
  private fields: THREE.Group[] = []
  private shell?: THREE.Group
  private broken?: THREE.Group
  private canopy?: Parachute
  constructor(k: Foundry, o: THREE.Group, j: Job, d: number[]) {
    if (rolling(j)) {
      for (const f of frame(j, d)) this.moving.fit(k, o, f)
      this.moving.wheels(k, o, wheelsFor(j, d))
      if (j === 'bridge') {
        k.place(o, 'Cargo')
        return
      }
      if (j === 'jump') k.place(o, 'Parcel', 0, 0.704, wheelsAt(true, d) * 0.35 - 0.11)
      if (j === 'climb') {
        // Keep the medicine on top of ballast and clear of a short spoiler.
        if (d[6] === 2) k.place(o, 'Medicine', 0, 1.13, wheelsAt(false, d) * 0.35 - 1.096, 0, 0.8)
        else if (d[6] === 1 && d[3] === 3) k.place(o, 'Medicine', 0, 0, 0.1).scale.z = 0.53
        else k.place(o, 'Medicine', 0, 0, -0.42)
      }
    } else if (sailing(j)) {
      for (const f of hull(j, d)) this.moving.fit(k, o, f)
      if (j === 'flood') k.place(o, 'Radio', radioX(d[4]), 0, -1.238)
      else if (d[4] !== 2) k.place(o, 'Box', 0, 0.15, -1.16, 0, 0.597)
    } else if (j === 'lift') {
      k.place(o, 'Pallet')
      const generator = k.place(o, 'Generator', generatorX(d[4]), 0, 0)
      for (const side of [-1, 1]) this.fans.push(k.place(generator, 'Fan', 0, 0.998, side * 1.119))
      for (const [i, [x, z]] of legs.entries())
        if (d[i]) {
          const core = k.part(o, [
            d[i] === 2 ? 'antigravity' : 'antigravity-small',
            'Teal',
            (x * 1.63) / 0.35,
            0.324 / 0.14,
            (z * 1.63) / 0.35,
          ])
          core.scale.setScalar(1.1)
          this.fields.push(k.place(o, 'Field', x * 1.63, 0.4, z * 1.63))
          if (d[i] === 3) {
            const upper = core.clone()
            upper.position.y += 0.43
            o.add(upper)
          }
        }
    } else {
      k.place(o, 'Cradle')
      this.shell = k.place(o, 'Egg')
      this.broken = k.place(o, 'Cracked')
      if (d[4]) this.canopy = new Parachute(k, o, d[4])
      for (const [i, [x, z]] of legs.entries())
        if (d[i]) this.legs.push(k.place(o, 'Foot' + d[i], x * 0.63, 0, z * 0.63))
    }
  }
  update(r: Run) {
    this.moving.step(r)
    // The current and fan remain visible even when the load cannot leave the pad.
    for (const fan of this.fans) fan.rotation.z = r.t * 11 * Math.min(1, r.t * 0.57)
    for (const ring of this.fields) {
      ring.visible = r.detail > 0.05
      ring.rotation.y = -r.t * 4.48
      ring.position.y = 0.4 + r.detail * (0.19 + 0.09 * Math.sin(6 * r.t))
      ring.scale.setScalar(0.93 + 0.19 * r.detail)
    }
    for (const leg of this.legs) {
      // Height where this strut meets the ground, in the tilted cradle's local frame.
      const height =
        r.y + 2 * (r.qx * r.qy + r.qz * r.qw) * leg.position.x + 2 * (r.qy * r.qz - r.qx * r.qw) * leg.position.z
      leg.scale.y = Math.max(0.03, Math.min(1, height / Math.max(0.1, 1 - 2 * (r.qx ** 2 + r.qz ** 2))))
    }
    const cracked = !!r.note
    if (this.shell) this.shell.visible = !cracked
    if (this.broken) this.broken.visible = cracked
    this.canopy?.update(r)
  }
}
