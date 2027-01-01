import * as T from 'three'
import { scenery } from './scenery.mjs'
import { pose, Batch, block, flat } from './mesh.mjs'
import { ventColor } from './expression.mjs'

// One shell, one copy of a three-piece leg instanced on four anchors and
// four tail sections. The plain welded body still supplies the distant reflection.
export class Scutes {
  constructor(parent, sea) {
    const root = (this.root = new T.Group())
    parent.add(root)
    this.links = []
    this.apertures = new Batch(root, 10, block, flat, true)
    sea.detail = root
    this.art = scenery(root, 'tideback', set => {
      this.links[0] = set.groups.get('carapace')
      for (const n of [1, 2, 3, 15, 16, 17, 18]) {
        const joint = set.groups.get('joint' + n)
        joint.geometry.translate(-126 - 60 * (n % 4), 0, -75 * Math.floor(n / 4))
        joint.geometry.computeBoundingSphere()
        this.links[n] = joint
        if (n < 4) {
          for (const delta of [3, 6, 9]) {
            const next = (this.links[n + delta] = joint.clone())
            set.root.add(next)
          }
        }
      }
    })
  }
  sync(rig, t, base, visible) {
    this.root.visible = visible
    if (!this.art.set) return
    for (const mesh of base) mesh.visible = false
    if (!visible) return
    this.art.set.time.value = t
    for (const [i, link] of this.links.entries())
      if (link) {
        pose(link, rig[i].p, rig[i].q)
        link.visible = link.position.y + link.geometry.boundingSphere.radius >= -0.44
      }
    const holes = this.apertures
    pose(holes.mesh, rig[0].p, rig[0].q)
    for (const side of [-1, 1])
      for (let j = -2; j <= 2; j++) {
        const z = j * 11.713
        holes.add(
          side * 44.832,
          -11.61 + 0.77 * Math.cos(j * 0.761),
          z,
          0.226,
          0.497,
          8.392 - Math.abs(j) * 1.03,
          ventColor(t, z),
        )
      }
    holes.finish()
  }
}
