import * as THREE from 'three'

// Many of one thing in one draw call, placed anew each frame: `many` makes them, and `done` shows as many as were placed.
const _white = new THREE.Color(0xffffff)

export function many(scene: THREE.Scene, g: THREE.BufferGeometry, m: THREE.Material, n: number) {
  const o = new THREE.InstancedMesh(g, m, n)
  o.castShadow = o.receiveShadow = true
  o.frustumCulled = false
  o.count = 0
  o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  for (let i = 0; i < n; i++) o.setColorAt(i, _white)
  scene.add(o)
  return o
}

/** Shows the first `n` of these, as they were just placed. */
export function done(o: THREE.InstancedMesh, n: number) {
  o.count = n
  o.visible = n > 0
  if (n) {
    o.instanceMatrix.needsUpdate = true
    if (o.instanceColor) o.instanceColor.needsUpdate = true
  }
}
