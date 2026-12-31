import * as THREE from 'three'
import { CALL } from '../core/lookout.ts'
import { hash, smooth } from '../core/noise.ts'
import type { Sim } from '../core/sim.ts'
import { GIRTH } from '../core/worm-body.ts'
import type { Worm } from '../core/worms.ts'
import type { Effects } from './effects.ts'

const _lip = new THREE.Vector3(),
  _forward = new THREE.Vector3(),
  _right = new THREE.Vector3(),
  _point = new THREE.Vector3(),
  _size = new THREE.Vector3(),
  _spin = new THREE.Quaternion(),
  _axis = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  tint = new THREE.Color()

const FANS = 10,
  PIECES = 16,
  COUNT = FANS * PIECES
const honey = [0xe4a446, 0xffd387, 0xf6bf60, 0xcf8237, 0xffe6a4]

/** The worm answering the drum comes up on a straight run along +X. Loose sand boils up in
 * its wake, but only the first cut through the crust throws heavy chunks into the air. */
export class Breach {
  readonly chunks: THREE.InstancedMesh
  private rising: Worm | null = null
  private cleared = false
  private readonly origin = new THREE.Vector3()
  private elapsed = Infinity
  /** Whether its shader is ready. */
  private warm = false
  /** Its material is left out of `WormRenderer.materials` on purpose: the look of the chunks was chosen without what `Stage.adopt` adds. */
  constructor(scene: THREE.Scene) {
    const m = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name: 'sand', roughness: 0.96 }),
      COUNT,
    )
    // One chunk of no size, colored as the real ones are: see `update`.
    m.setMatrixAt(0, _m.makeScale(0, 0, 0))
    m.setColorAt(0, tint)
    m.count = 1
    m.visible = false
    m.frustumCulled = false
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.chunks = m
    scene.add(m)
  }

  /** Returns the two audible events. Being told about a worm already above ground is neither. */
  update(sim: Sim, dt: number, effects: Effects, camera?: THREE.Camera) {
    if (this.elapsed < 3.2 && dt > 0) this.throwSand(dt)
    else if (this.elapsed >= 3.2) {
      // The first picture, behind the opening screen, draws a chunk too small to see. The eruption then has no shader to wait for.
      this.chunks.visible = !this.warm
      this.warm = true
    }
    const w = sim.worms.lookout?.called
    if (w?.call !== CALL.rising) {
      this.rising = null
      return
    }
    const first = this.rising !== w,
      s = w.s0 + (w.s - w.s0) * sim.alpha
    if (first) {
      this.rising = w
      this.cleared = false
    }
    // The top tooth is several meters ahead of the head's center and leans back as the nose rises.
    w.at(s, _lip)
    w.at(s - 2.4, _forward)
    _forward.subVectors(_lip, _forward).normalize()
    _lip.addScaledVector(_forward, 5.6)
    _lip.x -= GIRTH * _forward.y
    _lip.y += GIRTH * _forward.x
    const ground = sim.terrain.heightAt(_lip.x, _lip.z),
      height = _lip.y - ground
    _lip.y = ground
    const distance = camera?.position.distanceTo(_lip) ?? Infinity,
      level = 1 - smooth(100, 195, distance)
    let event: 'rise' | 'break' | undefined
    if (!this.cleared && height >= 0) {
      this.cleared = true
      if (!first && dt > 0 && distance < 240) {
        this.burst(effects)
        event = 'break'
      }
    } else if (first && dt > 0 && height < -1) event = 'rise'
    if (this.cleared && dt > 0 && distance < 195 && height > 0 && height < 11) {
      // Two moving sheets peel away from the shoulders as the maw comes through.
      const span = Math.sqrt(Math.max(0, height * (2 * GIRTH - height)))
      for (const side of [-1, 1]) {
        _point.copy(_lip)
        _point.x -= 2.6
        _point.z += side * (span + 0.75)
        effects.plume(_point, 4, 8 * side, 15, 2.2, Math.floor(Math.random() + Math.min(0.08, dt) * 52))
      }
    }
    if (camera && level && event) {
      _right.set(1, 0, 0).applyQuaternion(camera.quaternion)
      const pan = _point.subVectors(_lip, camera.position).normalize().dot(_right)
      return { event, level, pan }
    }
    return undefined
  }

  private burst(effects: Effects) {
    this.origin.copy(_lip)
    this.elapsed = 0
    // Low expanding skirt, then the much steeper jets above it.
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18
      effects.plume(_lip, 20 * Math.sin(a), 20 * Math.cos(a), 5, 4.2, 3)
    }
    for (let i = 0; i < FANS; i++) {
      const { x, z, speed } = fan(i)
      effects.plume(_lip, x * 1.2, z * 1.55, speed, 2.25, 13)
    }
  }

  /** One draw call for the short-lived spray. Each fragment follows a fixed arc, independent of frame rate. */
  private throwSand(dt: number) {
    const m = this.chunks
    this.elapsed += dt
    let n = 0
    for (let i = 0; i < FANS; i++) {
      const { x, z, speed } = fan(i)
      for (let j = i * PIECES; j < (i + 1) * PIECES; j++) {
        const t = this.elapsed - hash(j, 13) * 0.18,
          v = speed * (0.45 + hash(j, 5) * 0.74),
          y = t * (v - 13 * t)
        if (t <= 0 || y <= 0) continue
        const scale = (0.18 + 0.77 * hash(j, 1) ** 2) * smooth(0, 2, y),
          spread = (0.64 + hash(j, 2) * 0.67) * t
        _point.set(spread * (x + 4 * hash(j, 3) - 2), y, spread * (z + 5 * hash(j, 4) - 2)).add(this.origin)
        _spin.setFromAxisAngle(
          _axis.set(hash(j, 7), hash(j, 8) - 0.5, hash(j, 9)).normalize(),
          j + t * (4 + 9 * hash(j, 10)),
        )
        _size.set(scale, scale * 0.64, scale * 1.28)
        m.setColorAt(n, tint.setHex(honey[j % honey.length]))
        m.setMatrixAt(n++, _m.compose(_point, _spin, _size))
      }
    }
    m.visible = n > 0
    m.count = n
    if (n) {
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
  }
}

function fan(i: number) {
  const a = (Math.PI * 2 * (i + hash(i, 19) * 0.5)) / FANS,
    reach = 9 + hash(i, 21) * 7
  return { x: Math.sin(a) * reach + 1, z: Math.cos(a) * reach, speed: 15 + hash(i, 22) * 13 }
}
