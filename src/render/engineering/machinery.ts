import * as THREE from 'three'
import {
  cabinCount,
  highLine,
  lineX,
  mastAngle,
  masts,
  returnRadius,
  summit,
  valley,
  type Ropeway,
} from '../../core/engineering/cable.ts'
import { sites } from '../../core/engineering/sites.ts'
import type { Engineering } from '../../core/engineering.ts'
import { Crane } from './dock.ts'
import { cranes, shipZ } from '../../core/engineering/freight.ts'
import { group, casting, type Foundry } from './foundry.ts'
import { Buildings } from './buildings.ts'

class Aerial {
  private cars: { grip: THREE.Group; body: THREE.Group }[] = []
  private wheels: THREE.Group[] = []
  private banks: { spin: THREE.Group; side: number }[] = []
  constructor(root: THREE.Group) {
    const z = sites.climb.z
    for (let i = 0; i < cabinCount; i++) {
      const body = casting(root, 'Coach' + (i % 3))
      casting(body, 'Number' + i)
      this.cars.push({ grip: casting(root, 'Grip'), body })
    }
    for (const d of [valley, summit]) this.wheels.push(casting(root, 'Return', lineX, highLine(d), z - d))
    for (const d of masts) {
      const yoke = group(root, lineX, highLine(d), z - d)
      yoke.rotation.x = mastAngle(d)
      for (const side of [-1, 1])
        for (const dz of [-0.756, 0, 0.756]) {
          this.banks.push({ spin: casting(yoke, 'Roller', side * returnRadius, -0.319, dz), side })
        }
    }
  }
  update(line: Ropeway) {
    for (const wheel of this.wheels) wheel.rotation.y = line.wheel
    for (const roller of this.banks) roller.spin.rotation.x = -roller.side * line.rollers
    for (let i = 0; i < this.cars.length; i++) {
      const car = line.cars[i],
        { grip, body } = this.cars[i]
      grip.position.copy(car.grip)
      grip.rotation.set(car.pitch, car.yaw, 0, 'YXZ')
      body.position.copy(car.center)
      body.quaternion.copy(car.rotation)
    }
  }
}

export class Machinery {
  private root = new THREE.Group()
  private line = new Aerial(this.root)
  private dock = cranes.map((_, id) => new Crane(this.root, id))
  private radar = casting(this.root, 'Radar', sites.lift.x - 13.106, sites.lift.y + 10.443, sites.lift.z + shipZ)
  private bodies: Buildings
  constructor(k: Foundry, scene: THREE.Scene) {
    this.bodies = new Buildings(this.root, k, scene)
  }
  update(state: Engineering, eye: THREE.Vector3, visible: boolean, aim: THREE.Vector3 | null) {
    if (visible) {
      this.line.update(state.ropeway)
      for (let i = 0; i < this.dock.length; i++) this.dock[i].update(state.freight.arms[i])
      this.radar.rotation.y = state.freight.time * 1.6
      this.root.updateMatrixWorld()
    }
    this.bodies.see(eye, visible, aim)
  }
}
