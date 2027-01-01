import { recess } from './recess.ts'
import { Group, Mesh, PlaneGeometry, type Vector3 } from 'three'
import type { Scene } from 'three'
import { WATER_LEVEL } from '../core/water.ts'
import { landing } from '../core/cliff-faces.ts'
import type { Sanctuary, Way } from '../core/sanctuary.ts'
import { Scenery, hangGardens, loadScene, water } from '../../heart/facade.mjs'
import { farMountain } from './far-mountain.ts'
import { SummitGate } from './summit-gate.ts'

/** From how near the real mountain is fetched, in meters from its middle: the coast on this side, the peak and Lighthouse Pier are inside, the yard is not. */
const NEAR = 450
/** Seconds that one takes to turn into the other. */
const TURNS = 1.2

/** The entire public face. There are no rooms, inhabitants or puzzle objects in this scene. */
export class Headland {
  private shell = new Group()
  private veil = new Mesh(new PlaneGeometry(6.32, 6.6), recess())
  private set?: Scenery
  private top?: SummitGate
  /** What is seen in its place until it has come, however long that takes. Most who play here never sail out to it. */
  private far: ReturnType<typeof farMountain> | null = farMountain()
  private started = false
  private retry = 0
  /** When the real one came. */
  private came = 0
  constructor(scene: Scene, site: Sanctuary) {
    this.shell.position.set(site.at[0], WATER_LEVEL - water, site.at[1])
    this.shell.rotation.y = -Math.PI * 0.5
    this.veil.position.set(landing.x, water + landing.height + 3.32, landing.from + 0.182)
    this.veil.visible = this.far!.visible = false
    this.shell.add(this.veil, this.far!)
    scene.add(this.shell)
  }
  get ready() {
    return Boolean(this.set)
  }
  private async load() {
    this.started = true
    const set = new Scenery(this.shell, await loadScene('crown'), true)
    // A piece with each frame, behind the one from afar: all million corners at once would hold the game up in the middle of a drive.
    await new Promise<void>(done => {
      const more = () => (set.next() ? requestAnimationFrame(more) : done())
      more()
    })
    hangGardens(set)
    this.top = new SummitGate(this.shell, set, this.veil.material)
    this.set = set
  }
  /** `open` is how far the gate at `way` is open, and `eye` where it is looked at from. */
  update(t: number, open: number, eye: Vector3, way: Way = 'pier') {
    const { position: at } = this.shell
    if (!this.started && t >= this.retry && Math.hypot(eye.x - at.x, eye.z - at.z) < NEAR)
      void this.load().catch(() => {
        this.retry = t + 6
        this.started = false
      })
    if (this.far) this.turn(this.far, t)
    if (!this.set) return
    this.set.time.value = t
    const pier = way === 'pier' ? open : 0
    this.top?.update(open - pier, eye)
    for (const s of [-1, 1]) {
      const door = this.set.groups.get('Copper leaf ' + s)
      if (door) door.position.x = s * 3.08 * pier
    }
    this.veil.visible = pier > 0
    if (open > 0) {
      this.veil.material.uniforms.opening.value = open
      this.veil.material.uniforms.clock.value = t
    }
  }
  private turn(far: NonNullable<Headland['far']>, t: number) {
    far.visible = true
    if (!this.set) return
    this.came ||= t
    far.material.opacity = 1 - (t - this.came) / TURNS
    if (far.material.opacity > 0) return
    this.shell.remove(far)
    far.geometry.dispose()
    far.material.dispose()
    far.dispose()
    this.far = null
  }
}
