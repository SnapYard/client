import * as T from 'three'
import type { Engineering } from '../../core/engineering.ts'
import { sites, benches, hall, targets } from '../../core/engineering/sites.ts'
import type { Assets } from '../assets.ts'
import { group, site, type Foundry } from './foundry.ts'
import { Grandstand, Section, generator } from '../supporters/stand.ts'
import type { Stage } from '../stage.ts'
import type { Run } from '../../core/engineering/test-rig.ts'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')

/** Separate terraces for each stretch of track. Each broken wall sends
 * the response out across the grandstand, even in a slow replay. */
class Trackside {
  private audience: T.Group
  private fans: Grandstand
  private stage: Stage
  private finishedAt?: number
  constructor(assets: Assets, stage: Stage) {
    this.stage = stage
    const stand = (this.audience = site(stage.scene, sites.derby))
    const random = generator(129),
      rows: Section[] = []
    for (const s of [-1, 1])
      for (let block = 0; block < 7; block++) {
        for (let half = 0; half < 2; half++) {
          const section = new Section()
          rows.push(section)
          for (let r = 0; r < 3; r++)
            for (let col = 0; col < 6; col++) {
              if (random() < 0.124) continue
              const row = half * 3 + r
              const p = new T.Vector3(
                s * (10.029 + row * 0.978),
                0.876 + row * 0.56,
                -8 - 7 * block + s * (col - 2.5) * 1.023,
              )
              section.add(p, (-s * Math.PI) / 2, 0.819 + random() * 0.187, random() < 0.58 ? 2 : 3, random)
            }
        }
      }
    this.fans = new Grandstand(assets, stand, 'works', rows)
  }
  update(t: number, eye: T.Vector3, r: Run | null | undefined) {
    // Keep finish time even when the player looks away and returns to this track.
    if (!r?.done) this.finishedAt = undefined
    else this.finishedAt ??= t
    const { x, z } = sites.derby
    this.audience.visible = (eye.x - x) ** 2 + (eye.z - z + 32) ** 2 < 87 ** 2
    if (!this.audience.visible) return
    this.fans.view(this.stage.camera, this.stage.renderer.domElement.height)
    const a = this.fans.reaction
    a.reduced.value = reduced.matches
    const elapsed = t - (this.finishedAt ?? t)
    a.clock.value = reduced.matches ? 0 : r ? r.t + elapsed : t
    // The car crosses the gate before it coasts to a stop. Follow that frame in replays too.
    const crossed = r && r.time > 0 && r.stage === targets.length && r.progress === 1 && (!r.done || r.pass)
    const age = crossed ? r.t + elapsed - r.time : 0
    const cheer = T.MathUtils.smoothstep(age, 0, 0.15) * (1 - T.MathUtils.smoothstep(age, 0.8, 2))
    a.play.value.set(r?.x ?? 0, r?.z ?? -31, -1, cheer)
    a.impact.value.set(r?.stage ? r.t + elapsed - r.detail : -10, r ? (targets[r.stage - 1] ?? 0) : 0)
  }
}

/** Each district has two lenses. The wrench also requires Rivet’s own delivery. */
export class Fair {
  private crowd: Trackside
  private lenses: T.Group[][] = []
  private trophy: T.Group
  private badge: T.Group
  private last = -1
  constructor(assets: Assets, k: Foundry, stage: Stage) {
    const scene = stage.scene
    this.crowd = new Trackside(assets, stage)
    const h = site(scene, hall)
    for (const [n, job] of benches.entries()) {
      // Keep the four numbered jobs on each pilaster. First Delivery lights the center of the canopy.
      const [x, y, z] = job === 'delivery' ? [0, 6.16, 10.13] : [n < 4 ? -6.38 : 6.38, 4.34 - (n % 4) * 0.83, 8.632]
      this.lenses.push([0, 1].map(i => k.place(h, 'Seal' + i, x, y, z, 0, 0.907)))
    }
    this.trophy = group(h, 1.52, 0.192, 12)
    k.place(this.trophy, 'Prize')
    this.badge = k.place(this.trophy, 'Badge', 0, 1.736, 0, 0, 0.56)
  }
  update(t: number, eye: T.Vector3, state: Engineering, review: Run | null) {
    this.crowd.update(t, eye, review ?? state.shown('derby'))
    // Only touch the lamps when another seal is earned or a book has been loaded.
    let lit = 0
    for (const [n, job] of benches.entries()) if (state.at(job).stars) lit |= 1 << n
    if (lit !== this.last) {
      this.last = lit
      for (let n = 0; n < this.lenses.length; n++) {
        const on = !!(lit & (1 << n))
        this.lenses[n][0].visible = !on
        this.lenses[n][1].visible = on
      }
    }
    this.trophy.visible = state.trophy && eye.lengthSq() < 100 ** 2
    if (!this.trophy.visible) return
    this.badge.rotation.y = 0.384 * Math.sin(t * 1.73) + 0.09
    this.badge.rotation.z = 0.062 * Math.sin(t * 2.46)
    this.badge.position.y = 1.776 + 0.072 * Math.sin(t * 2.26)
  }
}
