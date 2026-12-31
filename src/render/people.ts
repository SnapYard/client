import * as THREE from 'three'
import type { Look } from '../core/look.ts'
import type { Sim } from '../core/sim.ts'
import type { Assets } from './assets.ts'
import type { Effects } from './effects.ts'
import { worn, type Finish } from './dress.ts'
import { Figure } from './figure.ts'
import { Harpoons } from './harpoons.ts'
import type { Stage } from './stage.ts'

const _p = new THREE.Vector3(),
  _down = new THREE.Vector3(0, -1, 0),
  FINISHES: Finish[] = ['plastic', 'metal', 'glass', 'glow']
/** Draws everyone else's figure. */
export class People {
  private readonly all = new Map<number, { figure: Figure; harpoons: Harpoons | null }>()
  /** What each of them wears by now. Whoever's clothes are still to come is not drawn yet, or goes on in what they had on. */
  private readonly looks = new Map<number, Look>()
  private readonly sim: Sim
  private readonly assets: Assets
  private readonly stage: Stage
  constructor(sim: Sim, assets: Assets, stage: Stage) {
    this.sim = sim
    this.assets = assets
    this.stage = stage
  }
  /**
   * Dresses somebody who is never shown, with a piece of each finish on them. Their shaders are compiled with all the others at the
   * start, and stay: otherwise the first friend to come, or whoever lives at a destination, would stop the game for that.
   */
  warm(look: Look) {
    const figure = new Figure(this.assets, this.stage.scene),
      { geometry } = worn(this.assets, look)[0],
      color = new THREE.Color()
    figure.wear(
      look,
      FINISHES.map(finish => ({ slot: 'gear', bone: 'torso', geometry, finish, color, stow: false })),
    )
    figure.root.visible = false
    figure.rest_()
    this.stage.adopt(figure.materials)
  }
  add(id: number, look: Look) {
    this.remove(id)
    this.looks.set(id, look)
    void this.dress(id, look)
  }
  wear(id: number, look: Look) {
    if (!this.looks.has(id)) return
    this.looks.set(id, look)
    void this.dress(id, look)
  }
  /** Even when all of it is here, it is made ahead first: done at once, it would hold the game up for whoever is playing. */
  private async dress(id: number, look: Look) {
    const { clothes } = this.assets
    await clothes.ready([look])
    await clothes.fit(look)
    // They may have left meanwhile, or changed again.
    if (this.looks.get(id) !== look) return
    const p = this.all.get(id)
    if (p) p.figure.wear(look)
    else this.make(id, look)
  }
  private make(id: number, look: Look) {
    const { scene } = this.stage,
      figure = new Figure(this.assets, scene),
      harpoons = this.sim.worms.list.length ? new Harpoons(this.assets, scene) : null
    figure.wear(look)
    this.stage.adopt([...figure.materials, ...(harpoons?.materials ?? [])])
    this.all.set(id, { figure, harpoons })
  }
  remove(id: number) {
    this.looks.delete(id)
    const p = this.all.get(id)
    if (!p) return
    this.stage.release([...p.figure.materials, ...(p.harpoons?.materials ?? [])])
    p.figure.dispose()
    p.harpoons?.dispose()
    this.all.delete(id)
  }
  figure(id: number) {
    return this.all.get(id)?.figure
  }
  /** Just above their head. */
  top(id: number, out: THREE.Vector3) {
    const p = this.all.get(id)
    return p
      ? out.copy(p.figure.root.position).addScaledVector(_p.set(0, 1, 0).applyQuaternion(p.figure.root.quaternion), 2)
      : null
  }
  update(dt: number, effects: Effects) {
    const { sim } = this
    for (const [id, { figure, harpoons }] of this.all) {
      const o = sim.others.get(id)
      if (!o) continue
      figure.update(
        o,
        sim,
        dt,
        o.pitch,
        o.holding,
        o.seat ? (sim.vehicles.machineOf(o.seat)?.steer ?? 0) : 0,
        'play',
        id,
      )
      figure.swim.splash(figure.bone, figure.root, effects, sim.time)
      harpoons?.update(o, sim, figure, effects, dt)
      if (!o.grounded && !o.swimming && (o.flying || o.vel.y > 1))
        for (const j of figure.jets) effects.flame(_p.copy(j).applyMatrix4(figure.bone.torso.matrixWorld), _down)
    }
  }
}
