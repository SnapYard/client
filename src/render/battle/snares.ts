import type * as THREE from 'three'
import type { Battle, Zone } from '../../core/battle.ts'
import type { Assets } from '../assets.ts'
import { plastic } from '../shaders.ts'
import { GOLD, TEAM } from './colors.ts'
import { modelOf } from './model.ts'
import type { Rings } from './rings.ts'

/** The snares that lie on the ground, each with a ring around it. There is a fixed number of them, taken anew each frame. */
export class Snares {
  private readonly battle: Battle
  /** A snare in the color of whoever laid it, where everyone is for themselves. */
  readonly dyed: THREE.Material[]
  private readonly traps: THREE.Group[]
  /** How many are in use this frame. */
  private used = 0

  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, wood: THREE.Material) {
    this.battle = battle
    this.dyed = battle.contest
      ? TEAM.map((c, n) => {
          const m = plastic({
            name: `snare-${n}`,
            detail: assets.plastic,
            bakedColor: true,
            roughness: 0.45,
          }) as THREE.MeshPhysicalMaterial
          m.color.copy(c).multiplyScalar(1.5)
          m.emissive.copy(c).multiplyScalar(0.22)
          return m
        })
      : []
    this.traps = Array.from({ length: battle.contest ? 10 : 4 }, () => modelOf('snare', assets, scene, wood))
  }
  begin() {
    this.used = 0
  }
  lay(z: Zone, fade: number, rings: Rings) {
    const { battle: b } = this
    const g = this.traps[this.used++],
      c = b.contest ? TEAM[z.by.side] : GOLD
    if (g) {
      const m = this.dyed[z.by.side]
      if (m && g.userData.dye !== m) {
        g.userData.dye = m
        for (const o of g.children) (o as THREE.Mesh).material = m
      }
      g.visible = true
      g.position.copy(z.at).y += 0.08
      g.scale.setScalar((z.r / 2.6) * (z.used ? 1.25 : 1))
    }
    rings.ring(
      z.at,
      z.used ? z.r : z.r * 0.6,
      c,
      z.used ? 0.8 * fade : b.contest ? 0.85 : 0.4,
      z.used ? 0.2 : b.contest ? 0.16 : 0.05,
      b.contest ? 0.12 : 0.07,
    )
  }
  end() {
    for (let i = this.used; i < this.traps.length; i++) this.traps[i].visible = false
  }
  /** One of them, for drawing it while loading. */
  get first() {
    return this.traps[0]
  }
}
