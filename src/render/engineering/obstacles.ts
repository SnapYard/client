import * as THREE from 'three'
import { clearAfter, halfWidth, rowPitch, sectionY } from '../../core/engineering/barricade.ts'
import { type Job, PANEL, SPAN, targets } from '../../core/engineering/sites.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import { roadTop } from '../../core/engineering/layout.ts'
import { group, type Foundry } from './foundry.ts'

const ghost = new THREE.MeshBasicMaterial({ color: 0xffcf55, transparent: true, opacity: 0.2, depthWrite: false })
const tile = new THREE.BoxGeometry(4.1, 0.058, PANEL - 0.16)
const hollow = new THREE.EdgesGeometry(tile)
const white = new THREE.LineBasicMaterial({ color: 0xffdd80, transparent: true, opacity: 0.91 })

function chalk(o: THREE.Group) {
  const top = new THREE.Mesh(tile, ghost)
  top.position.y = -0.1
  top.add(new THREE.LineSegments(hollow, white))
  o.add(top)
}

class Wall {
  private blocks: { x: number; y: number; section: number; localX: number; localY: number }[] = []
  private anchor = new THREE.Vector3()
  private previous?: readonly number[]
  private wall: THREE.Group
  private batch: THREE.InstancedMesh[] = []
  private pose = new THREE.Object3D()
  constructor(k: Foundry, root: THREE.Group, n: number) {
    const g = (this.wall = group(root, 0, roadTop, -targets[n]))
    for (let row = 0; row < 4 + n; row++)
      for (let col = 0; col < 6; col++) {
        const x = (col - 2.5) * 1.04 + ((row % 2) - 0.5) * 0.216
        const y = 0.237 + row * rowPitch
        const right = col >= 3,
          top = row >= Math.floor((n + 4) / 2)
        this.blocks.push({
          x,
          y,
          section: (top ? 2 : 0) + (right ? 1 : 0),
          localX: x - (right ? halfWidth : -halfWidth),
          localY: y - sectionY(n, top),
        })
      }
    const sample = k.place(new THREE.Group(), 'Brick' + n)
    for (const m of sample.children)
      if (m instanceof THREE.Mesh) {
        const batch = new THREE.InstancedMesh(m.geometry, m.material, this.blocks.length)
        batch.castShadow = m.castShadow
        batch.receiveShadow = m.receiveShadow
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.batch.push(batch)
        g.add(batch)
      }
    this.place()
  }
  step(r: Run, i: number) {
    const row = r.walls?.[i]
    if (row === this.previous || (row?.length === 1 && this.previous?.length === 1 && row[0] === this.previous[0]))
      return
    this.previous = row
    this.wall.visible = row?.length !== 0
    if (this.wall.visible) this.place(row, r.t)
  }
  private place(row?: readonly number[], t = 0) {
    const o = this.pose
    for (const [i, block] of this.blocks.entries()) {
      if (row && row.length > 1) {
        const first = 1 + 7 * block.section
        o.quaternion.fromArray(row, first + 3).normalize()
        o.position
          .set(block.localX, block.localY, 0)
          .applyQuaternion(o.quaternion)
          .add(this.anchor.fromArray(row, first))
        o.scale.setScalar(Math.max(0.001, Math.min(1, (clearAfter - (t - row[0])) * 4)))
      } else {
        o.position.set(block.x, block.y, -(row?.[0] ?? 0))
        o.quaternion.identity()
        o.scale.setScalar(1)
      }
      o.updateMatrix()
      for (const m of this.batch) m.setMatrixAt(i, o.matrix)
    }
    for (const m of this.batch) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
  }
}

export class Obstacles {
  private panels: THREE.Group[] = []
  private walls: Wall[] = []
  private jack?: THREE.Group
  private sling?: THREE.Group
  constructor(k: Foundry, root: THREE.Group, j: Job, d: number[]) {
    if (j === 'bridge')
      for (const [i, kind] of d.entries()) {
        const o = group(root, 0, roadTop, -(SPAN + (i + 0.5) * PANEL))
        if (kind) k.place(o, 'Bay' + kind)
        else chalk(o)
        this.panels.push(o)
      }
    if (j === 'egg') this.sling = k.place(root, 'Sling', 0, 21.28, 0)
    if (j === 'derby') this.walls = targets.map((_, n) => new Wall(k, root, n))
    if (j === 'delivery' || j === 'jump' || j === 'climb' || j === 'derby')
      this.jack = k.place(root, 'Jack', 0, roadTop, 0)
  }
  update(r: Run, preview: boolean, sail: number) {
    if (this.jack) this.jack.visible = preview
    if (this.sling) {
      const y = sail ? 21.225 + 2.68 + (sail === 2 ? 2.318 : 1.52) * 0.616 : 21.28
      this.sling.position.y = Math.min(25.57, y + r.t * 5)
      this.sling.scale.set(sail ? 0.31 : 1.19, (25.65 - this.sling.position.y) / 4.09, 1)
      this.sling.visible = this.sling.position.y < 25.56
    }
    for (const [i, w] of this.walls.entries()) w.step(r, i)
    for (const [i, o] of this.panels.entries()) {
      if (r.panels && Math.abs(i - r.stage + 1) < 2) {
        const at = 7 * (i - Math.max(0, r.stage - 2))
        o.position.fromArray(r.panels, at)
        o.position.y += roadTop
        o.quaternion.fromArray(r.panels, at + 3).normalize()
      } else {
        o.position.set(0, roadTop, -(SPAN + (i + 0.5) * PANEL))
        o.quaternion.identity()
      }
    }
  }
}
