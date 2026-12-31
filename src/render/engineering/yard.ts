import { Spillway } from './spillway.ts'
import * as THREE from 'three'
import type { Stage } from '../stage.ts'
import type { Assets } from '../assets.ts'
import type { Effects } from '../effects.ts'
import type { MaterialSet } from '../parts/finishes.ts'
import { Lock } from './lock.ts'
import { Trails } from './trails.ts'
import { Bay } from './bay.ts'
import { Machinery } from './machinery.ts'
import { Buildings } from './buildings.ts'
import { Fair } from './fair.ts'
import { groundsPlan, testPlan } from '../../core/engineering/layout.ts'
import { Workpiece } from './workpiece.ts'
import type { Sim } from '../../core/sim.ts'
import { Crew } from './crew.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import type { Engineering } from '../../core/engineering.ts'
import { hall, benches, type Job } from '../../core/engineering/sites.ts'
import { Foundry, group } from './foundry.ts'

const smoke = new THREE.Color(0xe2f1eb)
const vent = new THREE.Vector3()

export class Works {
  readonly kit: Foundry
  private readonly local = new Date()
  private readonly hands: { minute: THREE.Group; hour: THREE.Group }
  private gears: [THREE.Group, number, number][] = []
  private fair: Fair
  private state: Engineering
  private crew: Crew
  private builds = new Map<Job, Workpiece>()
  focus: Job | null = null
  sight: THREE.Vector3 | null = null
  preview: number[] | null = null
  review: Run | null = null
  parked = false
  private steam = 0
  private bay: Bay
  private spill: Spillway
  private pool: Lock
  private trails = new Map<Job, Trails>()
  private machines: Machinery
  private structures: Buildings
  constructor(assets: Assets, stage: Stage, parts: MaterialSet, sim: Sim) {
    const scene = stage.scene
    this.state = sim.engineering!
    this.kit = new Foundry(assets, parts)
    this.crew = new Crew(sim, assets, scene, this.kit)
    this.hands = this.hall(scene)
    this.fair = new Fair(assets, this.kit, stage)
    this.structures = new Buildings([groundsPlan(sim.terrain), ...benches.map(testPlan)], this.kit, scene)
    this.machines = new Machinery(this.kit, scene)
    this.bay = new Bay(this.kit, scene)
    this.spill = new Spillway(scene)
    this.pool = new Lock(scene)
    for (const j of benches) {
      this.trails.set(j, new Trails())
      this.builds.set(j, new Workpiece(this.kit, scene, j))
    }
  }
  get materials() {
    return [...Object.values(this.kit.mats), ...this.crew.materials]
  }
  private hall(scene: THREE.Scene) {
    // The walls and the benches are part of the baked hall. Only the clock and the gear train turn.
    const h = group(scene, hall.x, hall.y, hall.z)
    const k = this.kit
    this.gears.push([k.place(h, 'Wheel', 0, 6.4, -6.38, 0, 2.92), 0.29, 0])
    for (const s of [-1, 1]) {
      this.gears.push(
        [k.place(h, 'Wheel', s * 10.91, 4.54, 8.42, 0, 2.21), s * 0.24, 0],
        [k.place(h, 'Wheel', s * 3.89, 5.24, -6.38, 0, 1.39), -0.29 * 2.1, 0.083],
      )
    }
    return {
      minute: k.place(h, 'Hand0', 0, 11.24, 8.22),
      hour: k.place(h, 'Hand1', 0, 11.24, 8.337),
    }
  }
  update(time: number, dt: number, eye: THREE.Vector3, effects: Effects, groundsVisible: boolean) {
    this.structures.see(eye, groundsVisible, this.sight)
    this.machines.update(this.state, eye, groundsVisible, this.sight)
    this.fair.update(time, eye, this.state, this.focus === 'derby' ? this.review : null)
    this.bay.update(time)
    this.spill.update(time, dt, eye, effects, groundsVisible)
    for (const [j, b] of this.builds) {
      const p = this.state.at(j)
      const playback = j === this.focus ? this.review : null
      const live = this.state.shown(j)
      const r = playback ?? (live?.done && (this.focus !== j || this.parked) ? null : live)
      const design = this.focus === j && this.preview && !r ? this.preview : p.design
      b.draw(design, r, eye, this.focus === j)
      // Scrubbing across an impact must not spawn another burst of debris or celebration.
      if (!playback) this.trails.get(j)!.update(b, r, p.design, time, eye, effects)
      if (j === 'flood') this.pool.update(dt, r, effects, eye)
    }
    this.crew.step(dt, eye, this.focus, this.parked, this.builds)
    // Read this player's wall clock, including after the tab wakes or the time zone changes.
    const now = this.local
    now.setTime(Date.now())
    const minutes = now.getMinutes() + (now.getSeconds() + now.getMilliseconds() / 1000) / 60
    this.hands.minute.rotation.z = (-minutes * Math.PI) / 30
    this.hands.hour.rotation.z = (-((now.getHours() % 12) + minutes / 60) * Math.PI) / 6
    for (const [m, s, p] of this.gears) m.rotation.z = time * s + p
    if (Math.hypot(eye.x, eye.z) < 130 && (this.steam -= dt) < 0) {
      this.steam = 0.23
      for (const side of [-1, 1])
        for (let i = 0; i < 2; i++)
          effects.puff(
            vent.set(side * (10.37 + i * 2.98), 21.6 - i * 2.77, -13.28 + i * 3.47),
            1,
            1.3,
            smoke,
            0.68,
            2.2,
          )
    }
  }
}
