import { Quaternion, Vector3, type Group, type Object3D } from 'three'
import { lookOf } from '../core/look.ts'
import type { Resident } from '../core/people.ts'
import type { Sim } from '../core/sim.ts'
import type { Assets } from './assets.ts'
import type { Stage } from './stage.ts'
import { Figure } from './figure.ts'
import { elbows } from './figure/elbows.ts'
import { PALM, palmTurn } from './figure/hands.ts'

const _turn = new Quaternion()

/** Somebody who lives here, separate from visitors, network IDs, player emotes and building collisions. */
export class Islander {
  readonly keeper: Resident
  readonly pin = new Vector3()
  private readonly figure: Figure
  private readonly lent = { legs: 1, arms: 1 }
  private time = 0
  private speech = 0
  private hidden = false

  constructor(assets: Assets, stage: Stage, who: Resident) {
    this.keeper = who
    const f = (this.figure = new Figure(assets, stage.scene))
    f.wear(lookOf(who.spec.look))
    f.root.scale.setScalar(who.spec.size ?? 1)
    f.over = (b, body) => this.gesture(b, body)
    f.lent = this.lent
    stage.adopt(f.materials)
  }

  private gesture(b: Record<string, Group>, body: Object3D) {
    const t = this.time,
      k = this.keeper.waving,
      s = this.speech
    // The walk has a bob and a sway of its own.
    body.position.y = Math.min(0, body.position.y)
    body.rotation.z = 0
    this.lent.arms = 1 - Math.max(k, s)
    // Hail the player, then nod and open the opposite hand as he speaks.
    b.armR.rotation.x += (2.78 - b.armR.rotation.x) * k
    b.armR.rotation.z += k * (0.46 + 0.44 * Math.sin(t * 13))
    b.handR.quaternion.slerp(palmTurn(1, PALM.back, _turn), k)
    b.armL.rotation.x += s * (1.24 + 0.26 * Math.sin(t * 6.3))
    b.armL.rotation.z -= s * (0.38 + 0.16 * Math.sin(t * 4))
    b.handL.quaternion.slerp(palmTurn(-1, 0.4, _turn), s)
    elbows(b, [0.12 * s, 0.09 * k])
    b.head.rotation.y += Math.sin(t * 2.1) * (0.08 + 0.09 * s)
    b.head.rotation.x += 0.09 * k + Math.sin(t * 7.2) * 0.083 * s
  }

  update(sim: Sim, dt: number, talking: boolean, speaking: boolean) {
    const f = this.figure,
      b = this.keeper.body
    this.keeper.update(sim.character, dt, talking)
    if (sim.character.pos.distanceToSquared(b.pos) > 85 ** 2) {
      if (!this.hidden) {
        f.root.visible = false
        f.rest_()
      }
      this.hidden = true
      return
    }
    this.hidden = false
    f.root.visible = true
    this.time += dt
    this.speech += ((speaking ? 1 : talking ? 0.38 : 0) - this.speech) * (1 - Math.exp(-dt * 6))
    f.update(b, sim, dt, 0, false, 0, 'play', null)
    this.pin.copy(f.root.position)
    this.pin.y += 2.08
  }
}
