import * as THREE from 'three'
import type { Battle, Zone } from '../../core/battle.ts'
import type { Assets } from '../assets.ts'
import { some, type Effects } from '../effects.ts'
import { FIRE, GOLD } from './colors.ts'
import { modelOf } from './model.ts'
import type { Rings } from './rings.ts'

const _p = new THREE.Vector3(),
  _v = new THREE.Vector3()

/** The burning rock that a wizard calls down, with the ring where it will land. */
export class Meteor {
  private readonly battle: Battle
  readonly rock: THREE.Group

  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, wood: THREE.Material) {
    this.battle = battle
    this.rock = modelOf('rock', assets, scene, wood)
  }
  /** On its way down: `p` of the way there. */
  fall(z: Zone, p: number, dt: number, effects: Effects, rings: Rings) {
    const t = this.battle.time
    rings.ring(z.at, z.r, FIRE, 0.9, p * 0.45)
    this.rock.visible = true
    this.rock.position.set(z.at.x - (1 - p) * 16, z.at.y + (1 - p) * 42 + 0.6, z.at.z - (1 - p) * 9)
    this.rock.scale.setScalar(1.7)
    this.rock.rotation.set(t * 5, t * 3, 0)
    if (dt)
      for (let i = some(6, dt); i > 0; i--)
        effects.mote(
          _p
            .copy(this.rock.position)
            .add(_v.set((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4)),
          _v.set(-3, 9, -2),
          i % 2 ? FIRE : GOLD,
          1.3,
          0.45,
        )
  }
}
