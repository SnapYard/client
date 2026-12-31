import * as THREE from 'three'
import type { Assets } from '../assets.ts'

const _cloudMat = new THREE.Matrix4()
const _cloudPos = new THREE.Vector3()
const _cloudQuat = new THREE.Quaternion()
const _cloudScale = new THREE.Vector3()
const _Y = new THREE.Vector3(0, 1, 0)

/** Clouds, drifting over the island. */
export class Clouds {
  readonly material: THREE.Material
  private readonly cloudMeshes: THREE.InstancedMesh[] = []
  private readonly clouds: {
    variant: number
    index: number
    x: number
    y: number
    z: number
    scale: number
    rotY: number
    speed: number
  }[] = []

  constructor(scene: THREE.Scene, assets: Assets, base = 92) {
    // Instance the 26 clouds into 3 draw calls (one per cloud variant).
    const white = new THREE.MeshStandardMaterial({
      name: 'cloud',
      color: 0xffffff,
      roughness: 0.7,
      emissive: 0xbfd4ea,
      emissiveIntensity: 0.62,
      vertexColors: true,
    })
    this.material = white
    const counts = [0, 0, 0]
    for (let i = 0; i < 26; i++) counts[i % 3]++
    for (let v = 0; v < 3; v++) {
      const [p] = assets.scenery.get(`cloud${v}@1`) ?? []
      if (!p) break
      const mesh = new THREE.InstancedMesh(p.geometry, white, counts[v])
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      scene.add(mesh)
      this.cloudMeshes.push(mesh)
    }
    const idx = [0, 0, 0]
    for (let i = 0; i < 26 && this.cloudMeshes.length === 3; i++) {
      const v = i % 3,
        a = i * 2.399,
        r = 90 + ((i * 61) % 420)
      this.clouds.push({
        variant: v,
        index: idx[v]++,
        x: Math.cos(a) * r,
        y: base + ((i * 37) % 50),
        z: Math.sin(a) * r,
        scale: 4.5 + (i % 4) * 1.7,
        rotY: ((i % 4) * Math.PI) / 2,
        speed: 0.6 + (i % 5) * 0.16,
      })
    }
    this.update(0)
  }

  update(dt: number) {
    if (!this.cloudMeshes.length) return
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i]
      c.x += c.speed * dt
      if (c.x > 520) c.x = -520
      _cloudPos.set(c.x, c.y, c.z)
      _cloudQuat.setFromAxisAngle(_Y, c.rotY)
      _cloudScale.setScalar(c.scale)
      _cloudMat.compose(_cloudPos, _cloudQuat, _cloudScale)
      _cloudMat.toArray(this.cloudMeshes[c.variant].instanceMatrix.array, c.index * 16)
    }
    for (let v = 0; v < this.cloudMeshes.length; v++) this.cloudMeshes[v].instanceMatrix.needsUpdate = true
  }
}
