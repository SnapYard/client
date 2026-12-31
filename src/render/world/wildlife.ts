import * as THREE from 'three'
import type { Sim } from '../../core/sim.ts'
import { NO_ROOFS, type Roof } from '../../core/calm.ts'
import { humpback, WHALE } from '../../core/terrain/sites.ts'
import { WATER_LEVEL, waterHeight } from '../../core/water.ts'
import { hash, mix, smooth } from '../../core/noise.ts'
import type { Assets } from '../assets.ts'
import { whaleRig } from './humpback.ts'
import { puffs } from './puffs.ts'
import { type Boat, type Leap, Pod } from './pod.ts'

const tau = 2 * Math.PI
const hub = new THREE.Object3D(),
  up = new THREE.Vector3(0, 1, 0),
  jet = new THREE.Vector3(),
  point = new THREE.Vector3(),
  here = new THREE.Vector3()
const pose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }

function dolphin(scene: THREE.Scene, assets: Assets, nature: THREE.Material) {
  const shape = (key: string) => {
    const mesh = new THREE.Mesh(assets.scenery.get('dolphin' + key)![0].geometry, nature)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.set(4)
    return mesh
  }
  const root = new THREE.Group(),
    body = shape(''),
    tail = shape('-tail'),
    left = shape('-fin'),
    right = shape('-fin')
  tail.position.set(0, 0.021, 0.52)
  right.position.set(0.263, -0.147, -0.438)
  left.position.copy(right.position)
  left.position.x = -right.position.x
  left.scale.x = -1
  root.add(body, tail, left, right)
  root.visible = false
  scene.add(root)
  return { root, tail, left, right }
}
type Swimmer = ReturnType<typeof dolphin>

function stroke(a: Swimmer, phase: number, effort: number) {
  a.tail.rotation.x = effort * Math.cos(phase)
  a.right.rotation.z = 0.19 * Math.sin(phase + 0.9)
  a.left.rotation.z = -a.right.rotation.z
  a.right.rotation.x = a.left.rotation.x = 0.149 * Math.cos(phase)
}

/** Now and then a small pod of dolphins comes up near a boat in deep water and goes its own way. The whale's
 * much longer circuit is tied to world time, so it can also be seen from the air. */
export class Wildlife {
  private readonly pod: Swimmer[]
  private readonly dolphins = new Pod()
  private last = 0
  private readonly whale: ReturnType<typeof whaleRig>
  private readonly spray = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xd8faff, transparent: true, depthWrite: false, opacity: 0.88 }),
    560,
  )
  private used = 0
  private readonly mist = puffs(400)
  private roofs: readonly Roof[] = NO_ROOFS
  constructor(scene: THREE.Scene, assets: Assets, nature: THREE.Material) {
    this.pod = Array.from({ length: 3 }, () => dolphin(scene, assets, nature))
    this.whale = whaleRig(
      assets.scenery.get('whale')![0].geometry,
      assets.scenery.get('whale-fin')![0].geometry,
      nature,
    )
    scene.add(this.whale.root)
    this.spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.spray.frustumCulled = false
    this.spray.renderOrder = 4
    this.mist.frustumCulled = false
    this.mist.renderOrder = 3
    scene.add(this.spray, this.mist)
  }
  update(sim: Sim, time: number, eye: THREE.Vector3) {
    this.roofs = sim.terrain.roofs
    this.used = 0
    for (const a of this.pod) a.root.visible = false
    const mist = this.mist.geometry
    mist.instanceCount = 0
    this.humpback(sim, time, eye)
    this.mist.visible = mist.instanceCount > 0
    if (this.mist.visible) mist.getAttribute('aAt').needsUpdate = mist.getAttribute('aTint').needsUpdate = true
    const dt = Math.min(0.25, Math.max(0, time - this.last))
    this.last = time
    this.dolphins.step(time, dt, this.boat(sim, eye), (x, z) => sim.terrain.heightAt(x, z) < -2.5)
    for (let i = 0; i < this.pod.length; i++) {
      const l = this.dolphins.at(i, time)
      if (l && eye.distanceToSquared(here.set(l.x, eye.y, l.z)) < 170 ** 2) this.leap(this.pod[i], l, i, time)
    }
    this.spray.count = this.used
    if (this.used) {
      this.spray.instanceMatrix.clearUpdateRanges()
      this.spray.instanceMatrix.addUpdateRange(0, 16 * this.used)
      this.spray.instanceMatrix.needsUpdate = true
    }
  }
  /** A boat that dolphins might come up beside: somebody aboard, under way and holding a course, out in deep water. */
  private boat(sim: Sim, eye: THREE.Vector3): Boat | null {
    for (const m of sim.vehicles.machines) {
      if (!m.marine.length || !m.occupied || m.speed < 5 || m.frameLink.group.fixed) continue
      sim.build.worldPose(m.frameLink, pose)
      here.copy(pose.pos)
      if (eye.distanceToSquared(here) > 140 ** 2 || here.y > 2.15 || sim.terrain.heightAt(here.x, here.z) > -3.2)
        continue
      if (sim.terrain.piers.some(p => Math.hypot(here.x - p.x, here.z - p.z) < 44)) continue
      const body = m.frameLink.group.body,
        vel = body.linvel()
      return { x: here.x, z: here.z, heading: Math.atan2(-vel.x, -vel.z), speed: m.speed, turn: body.angvel().y }
    }
    return null
  }

  private leap(a: Swimmer, l: Leap, i: number, t: number) {
    const r = a.root,
      y = waterHeight(l.x, l.z, t, this.roofs) + l.y
    r.position.set(l.x, y, l.z)
    r.visible = true
    r.rotation.set(
      Math.atan2(-l.f * 8.7, Math.max(9, l.speed)),
      l.yaw + l.side * 0.156 * Math.cos(t * 1.2 + i),
      l.side * 0.21 * Math.sin(l.f * 3),
      'YXZ',
    )
    r.scale.setScalar(l.small ? 0.82 : 1.14)
    stroke(a, t * 4.3 + i, 0.248)
    const contact = smooth(1.2, 0.12, Math.abs(l.y))
    if (contact > 0.02) this.splash(l.x, l.z, t, contact, 34, 0.93)
  }

  private humpback(sim: Sim, t: number, eye: THREE.Vector3) {
    const a = this.whale,
      r = a.root,
      way = sim.terrain.crossing
    r.visible = false
    if (!way) return
    const { u, x, z, yaw } = humpback(...way, t)
    if (u >= 20 || Math.hypot(eye.x - x, eye.z - z) >= 344) return
    const surface = waterHeight(x, z, t, this.roofs)
    r.visible = true
    // Ride the waves while swimming, then follow a free trajectory through the air.
    a.move(u, x, mix(surface, WATER_LEVEL, smooth(10, 11, u)), z, yaw)
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    if (u > 1.55 && u < 9.95) {
      const strength = smooth(1.55, 3.35, u) * smooth(9.95, 8.56, u)
      for (let j = 0; j < 94; j++) {
        const life = (hash(j, 46) + t * 0.53) % 1
        const side = (j % 2 ? 1 : -1) * (0.86 + 2.1 * Math.sin(life * 1.8) + hash(j, 44) * 0.49)
        const bow = life * 12 - 4.85
        const xx = x + dx * bow + dz * side,
          zz = z + dz * bow - dx * side
        this.bubble(
          xx,
          waterHeight(xx, zz, t, this.roofs),
          zz,
          (0.14 + 0.2 * hash(j, 45)) * strength * (1 - life) * smooth(0, 0.18, life),
          0.086 * strength * (1 - life),
        )
      }
    }
    if (u > WHALE.blow && u < WHALE.blow + 4.4) {
      point.set(0, 1.81, -2.835).applyMatrix4(r.matrixWorld)
      for (let i = 0; i < 208; i++) {
        const age = u - WHALE.blow - hash(17, i) * 1.65
        if (age <= 0) continue
        const height = age * (10.1 + 3.13 * hash(i, 53) - 4.905 * age)
        if (height <= 0) continue
        const theta = tau * hash(47, i)
        const radius = age * (1.57 + age * 0.93) * hash(i, 418)
        const side = (i % 2 ? 1 : -1) * (0.224 + 0.41 * age)
        const xx = point.x + dx * age * 2.04 + Math.sin(theta) * radius + dz * side
        const zz = point.z + dz * age * 2.04 + Math.cos(theta) * radius - dx * side
        const fade = smooth(2.39, 0.79, age)
        const size = (0.025 + 0.071 * hash(i, 114)) * fade
        this.bubble(xx, point.y + height, zz, size, size * (1.05 + 2.12 * smooth(0.76, 0.09, age)))
        this.haze(xx, point.y + height, zz, 0.29 + age * (0.51 + 0.52 * hash(i, 39)), 0.184 * fade)
      }
    }
    // Each plume stays at the point of contact as the whale moves through it.
    if (u > 10.52 && u < WHALE.entry) {
      const kick = humpback(...way, 10.97)
      this.breakers(kick.x, kick.z, t, u - 10.52, 0.7, WHALE.entry - u)
    }
    if (u > WHALE.entry && u < WHALE.entry + 4.52) {
      const hit = humpback(...way, WHALE.entry)
      this.breakers(
        hit.x - 6.7 * Math.sin(hit.yaw),
        hit.z - 6.7 * Math.cos(hit.yaw),
        t,
        u - WHALE.entry,
        1,
        4.52 + WHALE.entry - u,
      )
    }
    if (u > 11.94 && u < 16.94) {
      for (let i = 0; i < 88; i++) {
        const k = hash(i, 7)
        const age = (u + hash(i, 83)) % 0.84
        point
          .set((i % 2 ? 1 : -1) * 3.54 * k, -0.34 + 0.95 * k * k, i % 3 ? -0.29 + 2.28 * k ** 3.39 : 1.2 + 0.84 * k)
          .applyMatrix4(a.tip.matrixWorld)
        const yy = point.y - (0.42 + 4 * smooth(13.45, 12.24, u)) * age - 4.9 * age * age
        if (yy < WATER_LEVEL) continue
        const radius =
          (0.03 + 0.029 * hash(91, i)) * smooth(11.94, 12.41, u) * smooth(0.84, 0.52, age) * smooth(16.94, 14.64, u)
        const lag = age * (0.52 + 2.13 * smooth(15, 13, u))
        this.bubble(point.x + dx * lag, yy, point.z + dz * lag, radius, radius * (2.35 + age * 6.48))
      }
    }
    if (u > 15.82) {
      const last = humpback(...way, 16.32)
      this.breakers(last.x + 3.8 * Math.sin(last.yaw), last.z + 3.8 * Math.cos(last.yaw), t, u - 15.82, 0.26, 20 - u)
    }
  }

  private haze(x: number, y: number, z: number, r: number, alpha: number) {
    if (alpha < 0.01) return
    const g = this.mist.geometry,
      i = g.instanceCount++
    g.getAttribute('aAt').setXYZW(i, x, y, z, r)
    g.getAttribute('aTint').setXYZW(i, 0.73, 0.931, 1, alpha)
  }

  private breakers(x: number, z: number, t: number, age: number, force: number, remaining: number) {
    const fade = smooth(0, 0.72, remaining)
    // A spreading crown of water above an expanding ring of sea foam.
    for (let j = 0; j < Math.ceil(force * 186); j++) {
      const dt = age - hash(818, j) * 0.71
      if (dt <= 0) continue
      const lift = (4.28 + hash(j, 721) * 6.01) * force
      const h = dt * (lift - 4.905 * dt)
      if (h <= 0) continue
      const theta = 2.4 * j
      const speed = (2.45 + hash(j, 623) * 1.61) * Math.sqrt(force)
      const radius = (0.65 + hash(j, 71) * 2.22) * Math.sqrt(force) + dt * speed
      const xx = x + radius * Math.sin(theta),
        zz = z + radius * Math.cos(theta)
      const burst = fade * smooth(0, 0.13, dt) * smooth(0, 0.51, h)
      const size = force * burst * (0.034 + 0.128 * hash(331, j) ** 2) * (1 - dt * 0.4)
      const vy = lift - 9.81 * dt
      hub.quaternion.setFromUnitVectors(up, jet.set(speed * Math.sin(theta), vy, speed * Math.cos(theta)).normalize())
      this.bubble(xx, WATER_LEVEL + h, zz, size, size * (1.39 + Math.abs(vy) * 0.265))
      const dense = 1 - smooth(0.41, 1.84, dt)
      this.haze(xx, WATER_LEVEL + h * 0.77, zz, force * (0.34 + 0.82 * hash(j, 443)), 0.31 * dense * burst)
    }
    hub.quaternion.identity()
    for (let i = 0; i < Math.ceil(135 * Math.sqrt(force)); i++) {
      const theta = i * 2.4
      const width = 1.8 + 0.42 * Math.cos(theta * 3)
      const radius = (1.26 + age * 1.87 + hash(824, i) * width) * (0.61 + 0.39 * force)
      const xx = x + radius * Math.sin(theta),
        zz = z + radius * Math.cos(theta)
      const patch = fade * smooth(0, 0.27, age) * smooth(4.2, 1.29, age * hash(i, 8) + age * 0.49)
      const size = (0.11 + 0.37 * hash(i, 28)) * (0.5 + 0.5 * force) * patch
      const yy = waterHeight(xx, zz, t, this.roofs)
      this.bubble(xx, yy, zz, size, size * (0.15 + 0.27 * smooth(1.03, 0.15, age)))
      if (i % 2 === 0) this.haze(xx, yy, zz, 0.52 + size, 0.18 * patch)
    }
  }
  private splash(x: number, z: number, t: number, k: number, n: number, width: number) {
    for (let j = 0; j < n; j++) {
      const a = j * 2.479,
        u = (t * (width > 2 ? 0.59 : 1.45) + hash(0, j)) % 1
      const size = width * hash(144, j) * (0.5 + u * 0.8)
      const xx = x + Math.sin(a) * size,
        zz = z + Math.cos(a) * size
      const y = waterHeight(xx, zz, t, this.roofs) + width * k * 4 * u * (1 - u) * (0.135 + hash(12, j) ** 3)
      this.bubble(xx, y, zz, k * width * (0.03 + 0.077 * hash(j, 9)) * (1 - u * 0.704))
    }
  }
  private bubble(x: number, y: number, z: number, r: number, h = r * 1.48) {
    hub.position.set(x, y, z)
    hub.scale.set(r, h, r)
    hub.updateMatrix()
    this.spray.setMatrixAt(this.used++, hub.matrix)
  }
}
