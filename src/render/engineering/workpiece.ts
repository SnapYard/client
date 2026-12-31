import * as THREE from 'three'
import { type Job, sites, point } from '../../core/engineering/sites.ts'
import { restHeight, floorOf } from '../../core/engineering/layout.ts'
import { fresh, type Run } from '../../core/engineering/test-rig.ts'
import { batchParts, group, site, type Foundry, type PartRig } from './foundry.ts'
import { Cargo } from './cargo.ts'
import { Obstacles } from './obstacles.ts'

/** The only link between the test world and the renderer is this measured motion. */
export class Workpiece {
  showing: Run | null = null
  readonly root: THREE.Group
  readonly load: THREE.Group
  readonly job: Job
  readonly rest = fresh()
  private kit: Foundry
  private stand: THREE.Group
  private obstacle?: Obstacles
  private cargo?: Cargo
  private rig: PartRig | null = null
  private previous?: string
  private shelter: THREE.Vector3
  constructor(k: Foundry, scene: THREE.Scene, j: Job) {
    this.job = j
    this.root = site(scene, sites[j])
    this.load = group(this.root)
    this.stand = group(this.root)
    this.kit = k
    this.rest.y = restHeight(j)
    this.shelter = new THREE.Vector3().copy(point(sites[j], 0, 1, j === 'bridge' ? -17 : 0))
  }
  private assemble(d: number[]) {
    for (const o of this.job === 'bridge' ? [this.stand] : [this.load]) {
      o.traverse(m => {
        if (m instanceof THREE.InstancedMesh || m instanceof THREE.BatchedMesh) m.dispose()
      })
      o.clear()
    }
    if (this.job !== 'bridge' || !this.cargo) {
      this.cargo = new Cargo(this.kit, this.load, this.job, d)
      this.rig = batchParts(this.load)
    }
    if (this.job === 'bridge' || !this.obstacle) this.obstacle = new Obstacles(this.kit, this.stand, this.job, d)
  }
  draw(design: number[], r: Run | null, eye: THREE.Vector3, watching: boolean) {
    this.showing = r
    this.root.visible = (!!r && !r.done) || watching || eye.distanceToSquared(this.shelter) < 95 ** 2
    if (!this.root.visible) return
    const next = design.join(',')
    if (next !== this.previous) {
      this.assemble(design)
      this.previous = next
    }
    const j = this.job,
      pose = r ?? this.rest
    this.load.position.set(pose.x, pose.y + floorOf(j) + (j === 'flood' ? pose.detail : 0), pose.z)
    this.load.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw)
    this.cargo?.update(pose)
    this.rig?.sync()
    this.obstacle?.update(pose, !r, design[4])
  }
}
