import * as THREE from 'three'
import { findKey } from '../../core/destination.ts'
import { smooth } from '../../core/noise.ts'
import type { Terrain } from '../../core/terrain.ts'
import type { Offshore } from '../../core/terrain/offshore.ts'
import type { Assets } from '../assets.ts'

const spin = Math.PI * 2
/** The collectibles are personal, separate from the actual bricks anyone can take off the wreck. */
export class Finds {
  /** What this player has taken already, by key. */
  taken: ReadonlySet<string> = new Set()
  private relics: {
    key: string
    faces: boolean
    /** Only a ring on the quay: the ship beside it is the prize, while it is there. */
    ship: boolean
    at: THREE.Vector3
    prize: THREE.Group
    /** What it looks like, if it has a model of its own. */
    model?: string
    light: THREE.Mesh
    glints: THREE.Group
  }[] = []
  private readonly made: (model: string) => THREE.Mesh[]
  constructor(scene: THREE.Scene, assets: Assets, lands: Offshore[], nature: THREE.Material) {
    const bright = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff, toneMapped: false })
    this.made = model =>
      (assets.scenery.get(model) ?? []).map(piece => {
        const mesh = new THREE.Mesh(piece.geometry, piece.material === 'glow' ? bright : nature)
        mesh.castShadow = true
        mesh.layers.set(4)
        return mesh
      })
    const gem = new THREE.OctahedronGeometry(0.053)
    for (const land of lands)
      for (const find of land.spec.finds ?? []) {
        const p = land.spot(find)
        const at = new THREE.Vector3(p.x, p.y, p.z),
          prize = new THREE.Group(),
          glints = new THREE.Group()
        const shade = new THREE.Color(find.glow).getHex()
        const shine = new THREE.MeshBasicMaterial({ color: shade, toneMapped: false })
        for (let i = 0; i < 17; i++) {
          const mesh = new THREE.Mesh(gem, shine)
          mesh.layers.set(4)
          glints.add(mesh)
        }
        const light = new THREE.Mesh(
          new THREE.RingGeometry(0.66, 0.715, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: shade,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        )
        light.layers.set(4)
        prize.visible = light.visible = glints.visible = false
        scene.add(prize, glints, light)
        this.relics.push({
          key: findKey(land.spec, find),
          faces: !!find.faces,
          ship: !!find.berth,
          at,
          prize,
          model: find.model,
          light,
          glints,
        })
      }
    this.landed()
  }
  /** Gives each thing its model, if that is here and it has none yet. A destination's own models come after the start. */
  landed() {
    for (const { prize, model } of this.relics) {
      const made = model && !prize.children.length ? this.made(model) : []
      if (made.length) prize.add(...made)
    }
  }
  update(t: number, eye: THREE.Vector3, player: THREE.Vector3, terrain: Terrain) {
    for (const { key, faces, ship, at, prize, light, glints } of this.relics) {
      const visible = !this.taken.has(key) && (!ship || terrain.berthed.has(key)) && eye.distanceToSquared(at) < 54 * 54
      prize.visible = glints.visible = light.visible = visible
      if (!visible) continue
      // Pass overhead as the player walks through the ring. The drawing stays legible from either side of the hull.
      const lift = 1.68 * smooth(2.95, 1.34, Math.hypot(player.x - at.x, player.z - at.z))
      const height = 0.91 + Math.sin(t * 2.3) * 0.098 + lift
      prize.position.copy(at)
      prize.position.y += height
      prize.rotation.set(
        faces ? 1.118 : 0,
        Math.sin(t * 0.88) * 0.24 + (faces ? Math.atan2(eye.x - at.x, eye.z - at.z) : 1.57 + t * 0.56),
        0,
        'YXZ',
      )
      light.position.copy(at)
      light.position.y += 0.092
      light.scale.setScalar(1 + 0.137 * Math.sin(t * 2.34))
      glints.position.copy(at)
      for (const [i, dot] of glints.children.entries()) {
        const f = (t * 0.523 + i * 0.618) % 1,
          a = t * 0.78 + spin * (i * 0.157),
          r = 0.9 - 0.476 * f
        dot.position.set(Math.sin(a) * r, 0.15 + (1.75 + lift) * f, Math.cos(a) * r)
        const size = Math.sin(f * Math.PI) * (0.68 + 0.316 * Math.sin(t * 5 + i))
        dot.scale.set(size, 2.31 * size, size)
      }
    }
  }
}
