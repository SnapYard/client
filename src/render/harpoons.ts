import * as THREE from 'three'
import type { Person } from '../core/character.ts'
import { smooth } from '../core/noise.ts'
import type { Sim } from '../core/sim.ts'
import { bite, FLIGHT } from '../core/rider.ts'
import type { Assets } from './assets.ts'
import type { Effects } from './effects.ts'
import type { Figure } from './figure.ts'
import { plastic } from './shaders.ts'
import { bow, caught } from './tension.ts'

const LINKS = 22,
  CORAL = 0xf0693c,
  NAVY = 0x1c3f78
const _from = new THREE.Vector3(),
  _to = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _z = new THREE.Vector3(0, 0, -1),
  _y = new THREE.Vector3(0, 1, 0),
  _along = new THREE.Vector3()

/** The two harpoons stuck in a worm's back and the ropes back to the rider's hands. */
export class Harpoons {
  readonly materials: THREE.Material[]
  private readonly rope: THREE.InstancedMesh
  private readonly spears: { mesh: THREE.InstancedMesh }[]
  /** Seconds since each shot, kept while reeling back in. */
  private readonly flight = [0, 0]
  /** Whether the shaders are ready, and that of the shadows with them. */
  private warm = false
  private readonly tips = [new THREE.Vector3(), new THREE.Vector3()]
  private readonly turns = [new THREE.Quaternion(), new THREE.Quaternion()]

  constructor(assets: Assets, scene: THREE.Scene) {
    const hide = plastic({ name: 'harpoon', detail: assets.plastic }),
      metal = plastic({ name: 'harpoon-metal', detail: assets.plastic, metalness: 1, roughness: 0.31 })
    this.materials = [hide, metal]
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number, color: number) => {
      const o = new THREE.InstancedMesh(g, m, n),
        c = new THREE.Color(color)
      for (let i = 0; i < n; i++) {
        o.setColorAt(i, c)
        o.setMatrixAt(i, _m.makeScale(0, 0, 0))
      }
      o.frustumCulled = false
      o.castShadow = o.receiveShadow = true
      o.visible = false
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(o)
      return o
    }
    const link = new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true)
    link.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(link.attributes.position.count * 3).fill(1), 3),
    )
    this.rope = add(link, hide, LINKS * 2, CORAL)
    // Gold whipping at each end makes the snap readable against the orange segment seams.
    const thread = new THREE.Color(0xffcf53)
    for (const start of [0, LINKS]) {
      this.rope.setColorAt(start, thread)
      this.rope.setColorAt(start + LINKS - 2, thread)
      this.rope.setColorAt(start + LINKS - 1, thread)
    }
    this.spears = (assets.wardrobe.get('gear/harpoon@gear') ?? []).map(p => ({
      mesh: add(
        p.geometry,
        p.material === 'steel' || p.material === 'gold' ? metal : hide,
        2,
        p.material === 'steel' ? 0xc3c9d0 : p.material === 'gold' ? 0xf0b23c : NAVY,
      ),
    }))
  }
  dispose() {
    for (const m of [this.rope, ...this.spears.map(s => s.mesh)]) {
      m.removeFromParent()
      m.dispose()
    }
    this.rope.geometry.dispose() // the spears are everybody's
    for (const m of this.materials) m.dispose()
  }
  update(c: Person, sim: Sim, figure: Figure, effects: Effects, dt: number) {
    const p = c.perch?.riding && c.perch.since > 0 ? c.perch : null
    let count = 0
    for (let n = 0; n < 2; n++) {
      const side = n ? 1 : -1,
        before = this.flight[n],
        age = p ? caught(p.since, side) : Math.min(0, before - FLIGHT) - dt,
        flight = Math.max(0, age + FLIGHT)
      this.flight[n] = flight
      if (!flight) continue
      count++
      const k = Math.min(1, flight / FLIGHT),
        scale = Math.min(1, k * 4),
        rise = 2.5
      figure.muzzle(side, _from)
      // They bite into the hide just ahead of the rider's feet, one to each side.
      if (p) {
        bite(p, side, p.worm.s0 + (p.worm.s - p.worm.s0) * sim.alpha, this.tips[n])
        // The point follows the tangent of the arc. Its barbs sink in only after the tip hits.
        _a.subVectors(this.tips[n], _from)
        _a.y += rise * (1 - 2 * k)
        this.turns[n].setFromUnitVectors(_z, _a.normalize())
      }
      if (p && before < FLIGHT && age >= 0 && age < 0.22 && dt > 0) {
        const w = p.worm
        w.at(w.s, _along)
        w.at(w.s - 2, _a)
        effects.strike(this.tips[n], _along.sub(_a).setLength(w.speed))
      }
      _to.lerpVectors(_from, this.tips[n], k)
      if (p) _to.y += rise * k * (1 - k)
      _m.compose(
        _a
          .copy(_z)
          .applyQuaternion(this.turns[n])
          .multiplyScalar(-scale * (p ? 1 - 0.28 * smooth(0, 0.035, age) : 0.72))
          .add(_to),
        this.turns[n],
        _s.setScalar(scale),
      )
      _to.copy(_a)
      for (const s of this.spears) s.mesh.setMatrixAt(n, _m)
      // The hauled rope runs straight; the other hangs loose.
      const pull = p ? p.worm.pull * side : 0,
        length = _from.distanceTo(_to)
      for (let i = 0; i < LINKS; i++) {
        const t = i / LINKS,
          next = (i + 1) / LINKS
        _a.lerpVectors(_from, _to, t)
        _a.y += bow(t, age, length, pull)
        _b.lerpVectors(_from, _to, next)
        _b.y += bow(next, age, length, pull)
        const l = _a.distanceTo(_b)
        _b.sub(_a)
        _q.setFromUnitVectors(_y, _s.copy(_b).divideScalar(l || 1))
        this.rope.setMatrixAt(n * LINKS + i, _m.compose(_a.addScaledVector(_b, 0.5), _q, _s.set(1, l * 1.04, 1)))
      }
    }
    if (!count && !this.warm) {
      // Drawn once with no size, behind the opening screen, so that the first shot has no shader to wait for.
      this.warm = this.rope.visible = true
      for (const { mesh } of this.spears) mesh.visible = true
      return
    }
    this.rope.count = count * LINKS
    this.rope.visible = count > 0
    if (count) this.rope.instanceMatrix.needsUpdate = true
    for (const { mesh } of this.spears) {
      mesh.count = count
      mesh.visible = count > 0
      if (count) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
