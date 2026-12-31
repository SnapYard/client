import * as THREE from 'three'
import type { Run } from '../../core/engineering/test-rig.ts'
import type { Foundry } from './foundry.ts'

const cord = new THREE.CylinderGeometry(0.018, 0.018, 1, 6)
const braid = new THREE.MeshStandardMaterial({ color: 0x263844 })
const up = new THREE.Vector3(0, 1, 0),
  forward = new THREE.Vector3(0, 0, 1),
  undo = new THREE.Quaternion()
const lug = new THREE.Vector3(),
  tip = new THREE.Vector3(),
  line = new THREE.Object3D()

/** Each skirt seam in works_rigs.py has a brass eye. Keep its line attached
 * to a real corner of the cradle while the cloth fills, rolls and settles. */
export class Parachute {
  private sail: THREE.Group
  private radius: number
  private lines = new THREE.InstancedMesh(cord, braid, 12)
  constructor(k: Foundry, o: THREE.Group, kind: number) {
    this.sail = k.place(o, 'Sail' + kind)
    this.radius = kind === 1 ? 1.52 : 2.318
    this.lines.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    o.add(this.lines)
  }
  update(r: Run) {
    const width = r.t > 0 ? THREE.MathUtils.lerp(0.31, 1, THREE.MathUtils.smoothstep(r.t, 0, 0.625)) : 1
    const sail = this.sail
    // The canopy hangs over the load independently of a tumbling cradle.
    // On touchdown it loses pressure and spills to one side behind the rig.
    const drift = THREE.MathUtils.smoothstep(r.detail, 0, 0.86)
    const drop = THREE.MathUtils.smoothstep(r.detail, 0.24, 1.05)
    const span = width * (1 - 0.56 * drift)
    const height = 1 - 0.86 * drift
    undo.set(r.qx, r.qy, r.qz, r.qw).invert()
    sail.scale.set(span, height, span)
    sail.quaternion.setFromAxisAngle(forward, Math.sin(2.88 * r.t) * 0.053 * (1 - drift)).premultiply(undo)
    sail.position.set(-2.83 * drift, 2.68 * (1 - height) - (2.58 + r.y) * drop, 0.53 * drift).applyQuaternion(undo)
    sail.updateMatrix()
    const radius = this.radius * 0.964 * Math.sin(1.533),
      y = 2.68 + this.radius * 0.62 * Math.cos(1.533)
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6
      tip.set(radius * Math.cos(a), y, radius * Math.sin(a)).applyMatrix4(sail.matrix)
      lug.set(Math.sign(Math.cos(a + 0.01)) * 0.61, 0.38, Math.sign(Math.sin(a + 0.01)) * 0.61)
      line.position.lerpVectors(lug, tip, 0.5)
      tip.sub(lug)
      line.scale.y = tip.length()
      line.quaternion.setFromUnitVectors(up, tip.normalize())
      line.updateMatrix()
      this.lines.setMatrixAt(j, line.matrix)
    }
    this.lines.instanceMatrix.needsUpdate = true
    this.lines.computeBoundingSphere()
  }
}
