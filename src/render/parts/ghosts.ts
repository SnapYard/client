import * as THREE from 'three'
import { COLORS, def, extras, type PartDef } from '../../core/catalog.ts'
import type { KitBuild } from '../../core/kit.ts'
import type { Assets } from '../assets.ts'
import { ghostMaterial } from '../shaders.ts'
import { glowOf, hasField, TINTS } from './finishes.ts'
import { slideSlat } from './moving.ts'

/** A hologram of one part. */
export class Ghost {
  readonly group = new THREE.Group()
  readonly material = ghostMaterial()
  private readonly mask = new THREE.MeshBasicMaterial({
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  private id = ''
  private readonly slats: THREE.Group[] = []
  private readonly assets: Assets
  private readonly pos = new THREE.Vector3()
  private readonly quat = new THREE.Quaternion()
  private shown = false
  constructor(assets: Assets, scene: THREE.Scene) {
    this.assets = assets
    this.group.visible = false
    scene.add(this.group)
  }
  set(d: PartDef, only?: number) {
    const id = `${d.id}/${only ?? ''}`
    if (id === this.id) return
    this.id = id
    this.group.clear()
    this.slats.length = 0
    for (let link = 0; link < d.links + (d.lift && !d.gravity ? 0 : extras(d)); link++)
      if (
        only === undefined ||
        only === link ||
        d.axle?.springs ||
        d.shutter ||
        d.seat ||
        d.prop ||
        d.marine === 'motor' ||
        d.marine === 'rudder'
      ) {
        let group = this.group
        if (d.shutter && link >= d.links) {
          group = new THREE.Group()
          group.matrixAutoUpdate = false
          this.slats.push(group)
          this.group.add(group)
        }
        for (const p of this.assets.parts.get(`${d.id}#${link}@0`) ?? []) {
          // Depth first, so you see one clean outer skin instead of every inside face.
          const mask = new THREE.Mesh(p.geometry, this.mask),
            skin = new THREE.Mesh(p.geometry, this.material)
          mask.renderOrder = 10
          skin.renderOrder = 11
          group.add(mask, skin)
        }
      }
  }
  open(part: PartDef, amount: number) {
    this.slats.forEach((slat, i) => {
      slat.visible = slideSlat(slat.matrix, part, i, amount)
      slat.matrixWorldNeedsUpdate = true
    })
  }
  show(p: THREE.Vector3, q: THREE.Quaternion, dt: number, snap = false) {
    const k = !this.shown || snap || this.pos.distanceToSquared(p) > 9 ? 1 : 1 - Math.exp(-34 * dt)
    this.pos.lerp(p, k)
    this.quat.slerp(q, k)
    this.group.position.copy(this.pos)
    this.group.quaternion.copy(this.quat)
    this.group.visible = this.shown = true
  }
  hide() {
    this.group.visible = this.shown = false
  }
}

/** Every piece of a saved build, gathered by shape so that a big one is still only a few draws. */
export function gather(assets: Assets, kit: KitBuild, lod: number) {
  const out = new Map<
    string,
    { geometry: THREE.BufferGeometry; material: string; light: THREE.Color; at: THREE.Matrix4[]; colors: number[] }
  >()
  for (const p of kit.parts) {
    const d = def(p.def),
      at = new THREE.Matrix4().compose(
        new THREE.Vector3(...p.pos),
        new THREE.Quaternion(...p.quat),
        new THREE.Vector3(1, 1, 1),
      ),
      clear = !!COLORS[p.color].clear
    for (let l = 0; l < d.links + (d.lift && !d.gravity ? 0 : extras(d)); l++)
      for (const [i, g] of (
        assets.parts.get(`${d.id}#${l}@${lod}`) ??
        assets.parts.get(`${d.id}#${l}@0`) ??
        []
      ).entries()) {
        const material =
            g.material === 'plastic' && clear ? 'clear' : hasField(d) && g.material === 'glow' ? 'field' : g.material,
          key = `${d.id}#${l}/${i}/${material}`
        let e = out.get(key)
        if (!e) out.set(key, (e = { geometry: g.geometry, material, light: glowOf(d), at: [], colors: [] }))
        e.at.push(at)
        e.colors.push(p.color)
      }
  }
  return [...out.values()]
}

/** The ghost of a whole saved build, in its own colors. */
export class KitGhost {
  readonly group = new THREE.Group()
  readonly material = ghostMaterial()
  private readonly mask = new THREE.MeshBasicMaterial({
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  private kit: KitBuild | null = null
  private angle = 0
  private readonly assets: Assets
  constructor(assets: Assets, scene: THREE.Scene) {
    this.assets = assets
    this.group.visible = false
    scene.add(this.group)
  }
  set(kit: KitBuild) {
    if (kit === this.kit) return
    this.kit = kit
    for (const m of this.group.children) (m as THREE.InstancedMesh).dispose()
    this.group.clear()
    for (const g of gather(this.assets, kit, 0))
      for (const [material, order] of [
        [this.mask, 10],
        [this.material, 11],
      ] as const) {
        const mesh = new THREE.InstancedMesh(g.geometry, material, g.at.length)
        mesh.renderOrder = order
        g.at.forEach((m, i) => mesh.setMatrixAt(i, m))
        if (material === this.material) g.at.forEach((_, i) => mesh.setColorAt(i, TINTS[g.colors[i]]))
        this.group.add(mesh)
      }
  }
  show(p: THREE.Vector3, turns: number, dt: number, ok: boolean, time: number) {
    const k = !this.group.visible || this.group.position.distanceToSquared(p) > 30 ? 1 : 1 - Math.exp(-30 * dt),
      want = (turns * Math.PI) / 2
    this.group.position.lerp(p, k)
    this.angle += Math.atan2(Math.sin(want - this.angle), Math.cos(want - this.angle)) * k
    this.group.rotation.y = this.angle
    const u = this.material.uniforms
    u.uOwn.value = ok ? 0.68 : 0
    if (ok) u.uColor.value.setRGB(0.25, 0.8, 1)
    else u.uColor.value.setRGB(1.5, 0.06, 0.03)
    u.uFill.value = 0.62
    u.uTime.value = time
    this.group.visible = true
  }
  hide() {
    this.group.visible = false
  }
}
