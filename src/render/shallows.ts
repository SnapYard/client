import { Group, Vector3, type Scene } from 'three'
import { Scenery, Watcher, loadScene } from '../../heart/facade.mjs'
import type { Sanctuary } from '../core/sanctuary.ts'
import type { Sim } from '../core/sim.ts'
import { WATER_LEVEL } from '../core/water.ts'
import { anchor, guardian } from '../core/shallows.ts'
import { rockPool } from './rock-pool.ts'

/** Same eye and voice as the island that lifted the builders. */
export class Listener {
  private root = new Group()
  private face?: Watcher
  private set?: Scenery
  private release?: () => void
  private loading = false
  private retry = 0
  private greeted = false
  private at = new Vector3()
  private site: Sanctuary
  private target = new Vector3()
  constructor(scene: Scene, site: Sanctuary) {
    this.site = site
    this.root.name = 'The island at rest'
    this.at.set(site.at[0] + guardian.out, WATER_LEVEL + guardian.height, site.at[1])
    this.root.position.copy(this.at)
    this.root.rotation.y = -Math.PI * 0.5
    this.root.visible = false
    scene.add(this.root)
  }
  private async load() {
    const set = new Scenery(this.root, await loadScene('guardian'))
    const throat = set.groups.get('throat')!
    throat.rotation.x = -Math.PI * 0.5 + guardian.rise
    throat.position.set(0, -guardian.dip, guardian.throat)
    this.face = new Watcher(this.root, set)
    const collar = rockPool(set.time)
    collar.position.z = 1.61
    collar.position.y = -guardian.height
    this.root.add(collar)
    this.set = set
  }
  /** `clear` takes away whatever is where it comes to rest, just before it does. */
  sync(sim: Sim, enabled: boolean, clear: () => void) {
    const t = sim.time
    if (!enabled) {
      if (this.release) {
        this.release()
        this.release = undefined
        this.root.visible = false
        this.greeted = false
      }
      return false
    }
    // It is solid at once, though it may take a moment to be seen: what stands on it when a world is loaded would fall into it.
    if (!this.release) {
      clear()
      this.release = anchor(sim, this.site)
    }
    if (!this.set || !this.face) {
      if (!this.loading && t >= this.retry) {
        this.loading = true
        void this.load().catch(() => {
          this.retry = t + 8
          this.loading = false
        })
      }
      return false
    }
    this.root.visible = true
    const builder = sim.character.pos
    this.set.time.value = t
    const r = this.at.distanceTo(builder)
    const welcome = Math.max(0, Math.min(1, (126 - r) / 58))
    this.target.copy(builder)
    this.target.y += 1.3
    this.face.look(t + 13.5, welcome, this.target)
    if (r > 124) this.greeted = false
    // One greeting, with a wide separation between arrival and departure.
    if (!this.greeted && r < 61 && builder.x > this.at.x - 32) {
      this.greeted = true
      return true
    }
    return false
  }
}
