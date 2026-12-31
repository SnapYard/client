import * as THREE from 'three'
import type { Builder } from '../builder.ts'

const _chest = new THREE.Vector3()

/** Where you look from and which way: through the crosshair, or through the place a finger pointed at. */
export function sightline(b: Builder, from: THREE.Vector3, dir: THREE.Vector3) {
  const at = b.game.touch.point,
    camera = b.game.stage.camera
  if (at)
    // Through the place a finger pointed at.
    dir
      .set(at.x / camera.projectionMatrix.elements[0], at.y / camera.projectionMatrix.elements[5], -1)
      .normalize()
      .applyQuaternion(camera.quaternion)
  else dir.set(0, 0, -1).applyQuaternion(camera.quaternion)
  from.copy(b.game.eye)
}
/** How far you can reach along that line. On foot it is measured from your chest, and the line begins beside it. */
export function reachAlong(b: Builder, from: THREE.Vector3, dir: THREE.Vector3) {
  let reach = 30
  if (b.game.board.on) reach = b.game.board.from(from, dir).reach
  else if (!b.game.fly) {
    const c = b.game.sim.character.pos
    from.addScaledVector(
      dir,
      Math.max(
        0,
        _chest
          .set(c.x, c.y + 1.4, c.z)
          .sub(from)
          .dot(dir),
      ),
    )
    reach = b.game.sim.character.flying ? 22 : 8.5
  }
  return reach
}
