import * as THREE from 'three'
import { drawnAt, roomsOf, smokeOf, type Mouth, type Room } from '../../core/models.ts'
import { hash, smooth } from '../../core/noise.ts'
import type { Site } from '../../core/terrain/sites.ts'
import { WIND } from '../alive.ts'
import { puffs } from './puffs.ts'

/** Seconds that a puff lasts, and how many there are for each meter of a mouth's radius, over the few that every one has. */
const LIFE = 17,
  FEW = 16,
  MORE = 10,
  /** How thick the smoke of the widest mouth is at most. */
  THICK = 0.72,
  /** How much of the way to where its landmark is drawn plainly it goes before it begins to fade. */
  FADES = 0.9,
  /** Meters outside a landmark's rooms over which the smoke comes and goes. */
  DOOR = 4
const soot = new THREE.Color(0x1f2228),
  pale = new THREE.Color(0x7c828c),
  color = new THREE.Color(),
  _p = new THREE.Vector3()
interface Stack {
  /** The middle of its mouth in the world, its radius, and how much it smokes beside the widest of its landmark. */
  at: THREE.Vector3
  radius: number
  power: number
  puffs: number
  seed: number
}
interface Works {
  middle: THREE.Vector3
  /** Meters from there to where it is not drawn in full any more. */
  near: number
  rooms: THREE.Box3 | null
  stacks: Stack[]
}
const many = ([, , , radius]: Mouth) => Math.round(FEW + MORE * radius)

/**
 * Smoke from the chimneys that packs name for their landmarks: slow and heavy, leaning with the wind, and gone well above them.
 * Where every puff is follows from the clock alone, so whoever arrives finds the smoke as high as if they had been there all along.
 */
export class Chimneys {
  private readonly works: Works[]
  private readonly clouds: ReturnType<typeof puffs>
  constructor(scene: THREE.Scene, sites: readonly Site[]) {
    let seed = 0
    this.works = sites.flatMap(s => {
      const mouths = smokeOf(s.key)
      if (!mouths.length) return []
      const stands = new THREE.Matrix4().compose(
          new THREE.Vector3(s.x, s.y, s.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw),
          new THREE.Vector3().setScalar(s.scale),
        ),
        widest = Math.max(...mouths.map(m => m[3])),
        { box, within } = roomsOf(s.key) ?? {},
        inside = within?.box ?? box,
        there = ([x0, x1, y0, y1, z0, z1]: Room) =>
          new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).applyMatrix4(stands)
      return [
        {
          middle: new THREE.Vector3(s.x, s.y, s.z),
          near: drawnAt(s.key)[0],
          rooms: inside ? there(inside) : null,
          stacks: mouths.map(m => ({
            at: new THREE.Vector3(m[0], m[1], m[2]).applyMatrix4(stands),
            radius: m[3] * s.scale,
            power: m[3] / widest,
            puffs: many(m),
            seed: ++seed * 101,
          })),
        },
      ]
    })
    this.clouds = puffs(this.works.reduce((n, w) => n + w.stacks.reduce((k, s) => k + s.puffs, 0), 0))
    this.clouds.name = 'chimneys'
    this.clouds.frustumCulled = this.clouds.visible = false
    this.clouds.renderOrder = 5
    if (this.works.length) scene.add(this.clouds)
  }
  update(time: number, eye: THREE.Vector3) {
    const { geometry } = this.clouds,
      at = geometry.getAttribute('aAt'),
      tint = geometry.getAttribute('aTint')
    let n = 0
    for (const { middle, near, rooms, stacks } of this.works) {
      const far = 1 - smooth(near * FADES, near, middle.distanceTo(eye)),
        shown = far && rooms ? far * smooth(0, DOOR, rooms.distanceToPoint(eye)) : far
      if (!shown) continue
      for (const s of stacks)
        for (let k = 0; k < s.puffs; k++) {
          const turn = time / LIFE + k / s.puffs,
            // Another puff each time round, that is told apart by its number.
            id = s.seed + k + s.puffs * Math.floor(turn),
            u = turn - Math.floor(turn),
            r = s.radius
          this.place(s, id, u)
          const wide = r * (1.25 + 4.6 * u ** 0.75) * (0.6 + 0.75 * hash(id, 7))
          at.setXYZW(n, _p.x, _p.y, _p.z, wide)
          color.copy(soot).lerp(pale, u * 0.5 + hash(id, 5) * 0.5)
          tint.setXYZW(
            n++,
            color.r,
            color.g,
            color.b,
            shown *
              THICK *
              (0.45 + 0.55 * s.power) *
              smooth(0, 0.035, u) *
              (1 - u) ** 1.15 *
              (0.65 + 0.5 * hash(id, 11)),
          )
        }
    }
    geometry.instanceCount = n
    this.clouds.visible = n > 0
    if (n) at.needsUpdate = tint.needsUpdate = true
  }
  /** Where a puff is at `u` of its life: straight up out of the mouth, and then more and more with the wind. */
  private place({ at, radius, power }: Stack, id: number, u: number) {
    const lean = (9 + 11 * power) * u ** 1.6,
      a = id * 2.4,
      out = radius * (0.15 + 2.3 * u) * hash(id, 3)
    _p.set(
      at.x + WIND[0] * lean + Math.cos(a) * out,
      at.y + (10 + 14 * power) * (1 - (1 - u) ** 1.35) - radius * 0.5,
      at.z + WIND[1] * lean + Math.sin(a) * out,
    )
  }
}
