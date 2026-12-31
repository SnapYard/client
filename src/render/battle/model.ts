import * as THREE from 'three'
import type { Assets } from '../assets.ts'

/** One of the models of a battle, `foe-<name>`, in the scene but not yet to be seen. */
export function modelOf(name: string, assets: Assets, scene: THREE.Scene, wood: THREE.Material) {
  const g = new THREE.Group()
  for (const p of assets.scenery.get(`foe-${name}@0`) ?? []) {
    const m = new THREE.Mesh(p.geometry, wood)
    m.castShadow = m.receiveShadow = true
    g.add(m)
  }
  g.visible = false
  scene.add(g)
  return g
}
