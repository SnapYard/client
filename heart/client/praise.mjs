import * as T from 'three'
import { Batch, flat } from './mesh.mjs'
import { edge } from './sculpt.mjs'
import { clamp, ease } from '../sim/parts.mjs'

// The instanced body moves every frame. Only refresh its bounds on
// a deliberate touch or hover, never as part of the frame loop.
export function touchesPet(model, camera, x, y, rect, touch = false, ray = new T.Raycaster()) {
  if (!model || !model.group.visible) return false
  const meshes = [model.mesh.mesh, model.detail.mesh, model.discs.mesh]
  for (const obj of meshes) obj.boundingSphere = null
  const offsets = touch
    ? [
        [0, 0],
        [6, 0],
        [-6, 0],
        [0, -6],
        [0, 6],
      ]
    : [[0, 0]]
  for (const [dx, dy] of offsets) {
    ray.setFromCamera(
      { x: (2 * (x + dx - rect.left)) / rect.width - 1, y: 1 - (2 * (y + dy - rect.top)) / rect.height },
      camera,
    )
    if (ray.intersectObjects(meshes, false).length) return true
  }
  return false
}

function hearts(root) {
  const group = new T.Group()
  root.add(group)
  for (let i = 0; i < 3; i++) {
    const heart = new T.Group()
    const bits = new Batch(heart, 20, edge, flat)
    for (const [z, line] of ['01010', '11111', '11111', '01110', '00100'].entries())
      for (const [i, c] of line.split('').entries())
        if (c === '1') bits.add(i - 2, 2 - z, 0, 1, 1, 0.49, z === 1 && i === 1 ? 0xffafb3 : 0xff4466)
    bits.finish()
    group.add(heart)
  }
  return group
}

export function cheer(parent, group, elapsed, sample, a, scale, angle = 0) {
  if (elapsed == null || elapsed >= 1.26) {
    if (group) group.visible = false
    return group
  }
  if (!group) group = hearts(parent)
  const k = clamp(elapsed / 1.26, 0, 1)
  group.visible = true
  group.rotation.y = angle
  group.scale.setScalar(scale)
  group.position.set(sample.p.x, sample.p.y + a.height - a.stance + 0.136 * scale, sample.p.z)
  group.children.forEach((o, i) => {
    const amplitude = ease(0, 0.17, k) * (1 - ease(0.58, 1, k))
    o.scale.setScalar(amplitude * (i === 1 ? 0.065 : 0.042))
    o.position.set((i - 1) * (0.14 + k * 0.35), k * (i === 1 ? 0.67 : 0.49), 0)
    o.rotation.z = 0.15 * Math.sin(k * 4 + i)
  })
  return group
}
