import * as THREE from 'three'
import type { Glider } from '../core/glider.ts'
import { CALL, type Lookout } from '../core/lookout.ts'
import type { Assets } from './assets.ts'
import { plastic } from './shaders.ts'

const _m = new THREE.Matrix4(),
  _gold = new THREE.Color(0xffad30).multiplyScalar(1.45),
  _go = new THREE.Color(0x13ff97).multiplyScalar(1.5)

/** The drumstick, hoist and takeoff lights. The landmarks, cloth, rails and shadows are drawn by the island. */
export class Signal {
  readonly materials: THREE.Material[]
  private readonly tower: Lookout
  private readonly group = new THREE.Group()
  private readonly pallet: THREE.Group
  private readonly mallet: THREE.Group
  private readonly wheels: THREE.Group[] = []
  private readonly ropes: THREE.InstancedMesh
  private readonly lights: THREE.InstancedMesh
  private readonly color = new THREE.MeshBasicMaterial({ color: 0xffffff })
  private readonly echo: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  private called = false
  private strike = -10
  private beat = false

  constructor(l: Lookout, assets: Assets, scene: THREE.Scene) {
    this.tower = l
    this.group.position.copy(l.base)
    const wood = plastic({ name: 'hoist', detail: assets.plastic, bakedColor: true, roughness: 0.51, specular: 0.55 })
    const put = (name: string, x: number, y: number, z: number) => {
      const part = new THREE.Group()
      part.position.set(x, y, z)
      for (const piece of assets.scenery.get(name + '@0') ?? []) {
        const mesh = new THREE.Mesh(piece.geometry, wood)
        mesh.receiveShadow = mesh.castShadow = true
        part.add(mesh)
      }
      this.group.add(part)
      return part
    }
    this.pallet = put('hoopCarriage', -5, 0, 8.84)
    this.mallet = put('hoopMallet', -5.1, 22.27, 1.283)
    for (const x of [-6.85, -3.15]) this.wheels.push(put('hoopSpool', x, 22.93, 8.83))
    const rig = new THREE.MeshStandardMaterial({ color: 0x67432a, roughness: 0.82 })
    this.ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.049, 0.049, 1, 7), rig, 2)
    this.ropes.frustumCulled = false
    this.ropes.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // A pair of lamps on the rail ends and paired inlays that run toward the lip.
    this.lights = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.color, 19)
    let n = 0
    for (const side of [-1, 1]) {
      this.lights.setMatrixAt(n++, _m.makeScale(0.34, 0.28, 0.34).setPosition(side * 2.685, 21.446, 13.247))
      for (let i = 0; i < 8; i++)
        this.lights.setMatrixAt(n++, _m.makeScale(0.146, 0.04, 0.57).setPosition(side * 1.6, 20.192, 7.262 + i * 0.783))
    }
    this.lights.setMatrixAt(n, _m.makeScale(5.476, 0.038, 0.26).setPosition(0, 20.26, 13.632))
    this.echo = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffdb79,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.echo.rotation.x = -Math.PI / 2
    this.echo.position.set(-3.75, 22.038, 1.283)
    this.materials = [wood, rig]
    this.group.add(this.ropes, this.lights, this.echo)
    scene.add(this.group)
  }

  /** Returns true on the frame the mallet actually strikes the skin. */
  update(now: number, eye: THREE.Vector3, wing: Glider) {
    const l = this.tower,
      flag = l.called?.call ?? CALL.free
    if (flag === CALL.coming && !this.called) {
      this.strike = now + 0.29
      this.beat = false
    }
    this.called = !!flag
    const t = now - this.strike,
      hit = t >= 0 && t < 0.25 && !this.beat
    if (hit) this.beat = true
    this.group.visible = eye.distanceToSquared(l.base) < 180 * 180
    if (!this.group.visible) return false

    const lift = l.lift.y - l.base.y,
      length = 22.93 - lift - 0.61
    this.pallet.position.y = lift
    this.wheels.forEach((wheel, i) => {
      wheel.rotation.x = lift / 0.53
      this.ropes.setMatrixAt(i, _m.makeScale(1, length, 1).setPosition(wheel.position.x, 22.93 - length / 2, 8.84))
    })
    this.ropes.instanceMatrix.needsUpdate = true

    // Cock the arm first, follow the strike with a short rebound, then leave it raised.
    this.mallet.rotation.z =
      t > 1.6
        ? 0.87
        : t < 0
          ? (0.86 + 0.32 * Math.sin(-t * 10)) * Math.min(1, -t * 8)
          : 0.87 * (1 - Math.exp(-6 * t) * Math.cos(t * 8))
    this.echo.visible = t >= 0 && t < 0.75
    if (this.echo.visible) {
      this.echo.scale.setScalar(0.4 + 3.6 * t)
      this.echo.material.opacity = 0.9 * (1 - t / 0.75) ** 2
    }
    const cue = l.signal(wing),
      ready = cue === 'go',
      wave = flag && t > 0 && cue === 'wait' ? (t * 6) % 12 : -10
    for (let i = 0; i < 19; i++) {
      const lamp = i % 9 === 0,
        lit = ready || (!lamp && Math.abs((i % 9) - wave) < 1.3)
      this.lights.setColorAt(i, lit ? _go : _gold)
    }
    this.lights.instanceColor!.needsUpdate = true
    return hit
  }
}
