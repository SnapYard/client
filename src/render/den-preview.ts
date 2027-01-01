import * as THREE from 'three'
import type { KitBuild } from '../core/kit.ts'
import type { Assets } from './assets.ts'
import { isTinted, type MaterialSet, TINTS, WHITE } from './parts/finishes.ts'
import { gather } from './parts/ghosts.ts'

/** Preview the actual kit, in its final colors, without creating a single
 * physics body or notifying visitors. The meshes borrow the catalog. */
export function homeModel(assets: Assets, paint: MaterialSet, kit: KitBuild) {
  const root = new THREE.Group()
  for (const g of gather(assets, kit, 0)) {
    const material = paint[g.material] ?? paint.plastic
    const mesh = new THREE.InstancedMesh(g.geometry, material, g.at.length)
    mesh.castShadow = !material.transparent
    mesh.receiveShadow = true
    g.at.forEach((pose, i) => {
      mesh.setMatrixAt(i, pose)
      mesh.setColorAt(i, isTinted(g.material) ? TINTS[g.colors[i]] : g.material === 'glow' ? g.light : WHITE)
    })
    root.add(mesh)
  }
  return root
}

export function clearHome(root: THREE.Group) {
  root.removeFromParent()
  for (const child of root.children) if (child instanceof THREE.InstancedMesh) child.dispose()
}

/** Frame a plot inside the clear part of the viewport. The camera stays
 * in place when the house is turned, so the player can see the door move. */
export function plotShot(
  c: THREE.PerspectiveCamera,
  rect: DOMRect,
  at: THREE.Vector3,
  yaw: number,
  pitch: number,
  span: number,
  height: number,
) {
  const half = Math.tan((c.fov * Math.PI) / 360)
  const dist = 2.2 + (Math.max(span / rect.width, (height + 1.9) / rect.height) * innerHeight * 0.55) / half
  c.position
    .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(dist)
    .add(at)
  c.position.y += height * 0.45
  c.lookAt(at.x, at.y + height * 0.45, at.z)
  c.setViewOffset(
    innerWidth,
    innerHeight,
    (innerWidth - rect.width) * 0.5 - rect.left,
    (innerHeight - rect.height) * 0.5 - rect.top,
    innerWidth,
    innerHeight,
  )
}
