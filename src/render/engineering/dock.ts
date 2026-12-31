import * as THREE from 'three'
import { crate, cranes, towerTop, type Hoist } from '../../core/engineering/freight.ts'
import { sites } from '../../core/engineering/sites.ts'
import { group, casting } from './foundry.ts'

const up = new THREE.Vector3(0, 1, 0)
const delta = new THREE.Vector3()
const top = new THREE.Vector3()
const bottom = new THREE.Vector3()

/** The trolley and the load can turn independently. Span the actual sockets
 * with individual ropes even while the suspended frame trails the trolley. */
export class Crane {
  private jib: THREE.Group
  private trolley: THREE.Group
  private box: THREE.Group
  private swivel: THREE.Group
  private frame: THREE.Group
  private open: THREE.Group
  private locked: THREE.Group
  private claws: THREE.Group[] = []
  private wires: { rope: THREE.Group; x: number; z: number }[] = []
  constructor(root: THREE.Group, id: number) {
    const d = cranes[id],
      p = sites.lift
    this.jib = casting(root, 'Jib', p.x + d.x, p.y + towerTop, p.z + d.z)
    this.trolley = casting(this.jib, 'Trolley')
    this.box = group(root)
    casting(this.box, 'Freight' + id, 0, -crate.height / 2)
    this.swivel = casting(root, 'Swivel')
    this.frame = casting(root, 'Spreader')
    this.open = casting(this.frame, 'Open')
    this.locked = casting(this.frame, 'Locked')
    for (const side of [-1, 1]) {
      const claw = casting(this.frame, 'Latch')
      if (side < 0) claw.rotation.y = Math.PI
      this.claws.push(claw)
      for (const end of [-1, 1]) this.wires.push({ rope: casting(root, 'HoistLine'), x: side * 0.767, z: end * 0.655 })
    }
  }
  update(h: Hoist) {
    this.jib.rotation.y = h.yaw
    this.trolley.position.x = h.reach
    this.box.position.copy(h.cargo)
    this.box.rotation.y = h.turn
    this.frame.position.set(h.cargo.x, h.head, h.cargo.z)
    this.frame.rotation.y = h.turn
    this.swivel.position.copy(this.frame.position)
    this.swivel.rotation.y = h.yaw
    this.locked.visible = h.latch >= 0.99
    this.open.visible = !this.locked.visible
    const width = crate.width / 2 + 0.098 + 0.306 * (1 - h.latch)
    this.claws[0].position.x = -width
    this.claws[1].position.x = width
    for (const { x, z, rope } of this.wires) {
      top
        .set(h.reach + x, 2.076, z)
        .applyQuaternion(this.jib.quaternion)
        .add(this.jib.position)
      bottom.set(x, 1.025, z).applyQuaternion(this.swivel.quaternion).add(this.swivel.position)
      delta.subVectors(top, bottom)
      rope.position.lerpVectors(bottom, top, 0.5)
      rope.scale.y = delta.length()
      rope.quaternion.setFromUnitVectors(up, delta.normalize())
    }
  }
}
