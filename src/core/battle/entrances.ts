import { Quaternion, Vector3 } from 'three'
import type { Collider } from '@dimforge/rapier3d-compat'
import type { Battle } from '../battle.ts'
import { FOES, type FoeId } from '../horde.ts'
import type { Block } from '../nav.ts'
import type { Sim } from '../sim.ts'
import { clamp } from './space.ts'

/** Ground to the underside of the arch. A giant is 7.4 m tall, and the approach rises a little behind the gate. */
export const CLEARANCE = 8.65
export const bottomOfGrille = (open: number) => -0.56 + open * (CLEARANCE + 0.36)
type Prop = { kind: 'banner' | 'target' | 'torch' | 'rail'; x: number; y: number; z: number }

const up = new Vector3(0, 1, 0)
export class Gatehouse {
  readonly position: Vector3
  readonly angle: number
  readonly turn: Quaternion
  readonly props: Prop[] = []
  readonly grille: Collider
  /** Everything here that never moves, for those who have to find a way around it. */
  readonly blocks: Block[] = []
  /** The bars, and whether the map of ways round knows that they are down. */
  readonly bars: Block
  barred = false
  lit = false
  open = 0
  hold = 0
  private readonly sim: Sim
  constructor(sim: Sim, [x, z]: number[], start: number[], first: boolean) {
    this.sim = sim
    this.position = new Vector3(x, sim.terrain.heightAt(x, z), z)
    this.angle = (Math.round(Math.atan2(start[0] - x, start[1] - z) / (Math.PI / 2)) * Math.PI) / 2
    this.turn = new Quaternion().setFromAxisAngle(up, this.angle)
    // Towers, footings, side walls, lintel and the stepped arch. Share the masonry between render and collision.
    for (const side of [-1, 1]) {
      this.box(side * 8.05, 6, 0, 5.7, 14, 5.7)
      this.box(side * 8.05, 0.33, 0, 6.3, 2.4, 6.3)
      this.box(side * 8.05, 7.56, 0, 6, 1.08, 6)
      this.box(side * 8.05, 6.86, 3.17, 3.35, 7.13, 0.59)
      this.box(side * 19.6, 2.32, 0, 17.5, 6.26, 2.13)
      for (let n = 0; n < 5; n++) this.box(side * (12.6 + 3.5 * n), 5.78, 0, 1.75, 1.42, 2)
      for (let n = 0; n < 3; n++) this.box(side * (4.99 - 0.27 * n), 7.15 + 0.56 * n, 0, 0.55 + 0.54 * n, 0.58, 4.3)
      this.prop('torch', side * 6.13, 3.97)
      if (!first) continue
      // Keep the landing and the middle of the lane free. The targets are behind the rail line laterally.
      const length = Math.hypot(start[0] - x, start[1] - z)
      this.prop('banner', side * 10.84, length * 0.53)
      this.prop('torch', side * 10.84, length * 0.53 + 1.45)
      this.prop('target', side * 14.98, length * 0.59)
      this.prop('rail', side * 14.92, length * 0.53)
      for (let n = 0; n < 3; n++) this.prop('torch', side * (7.12 + n * 0.19), length * (0.19 + n * 0.119))
    }
    this.box(0, CLEARANCE + 1.4, 0, 10.48, 2.8, 5.1)
    this.grille = this.box(0, (CLEARANCE - 0.56) / 2, 0, 10.36, CLEARANCE + 0.56, 0.52)
    this.bars = this.blocks.pop()! // which rise, so they are not always in the way
  }
  world(x: number, y: number, z: number) {
    return new Vector3(x, y, z).applyQuaternion(this.turn).add(this.position)
  }
  private box(x: number, y: number, z: number, w: number, h: number, d: number) {
    const p = this.world(x, y, z)
    const c = this.sim.physics.createCollider(
      this.sim.build.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(p.x, p.y, p.z)
        .setRotation(this.turn),
    )
    this.sim.terrain.solid.add(c.handle)
    const across = Math.abs(Math.sin(this.angle)) > 0.5
    this.blocks.push({
      x: p.x,
      z: p.z,
      hx: (across ? d : w) / 2,
      hz: (across ? w : d) / 2,
      low: p.y - h / 2,
      high: p.y + h / 2,
    })
    return c
  }
  private prop(kind: Prop['kind'], x: number, z: number) {
    const at = this.world(x, 0, z),
      y = this.sim.terrain.heightAt(at.x, at.z) - this.position.y
    this.props.push({ kind, x, y, z })
    if (kind === 'target') {
      this.box(x, y + 0.74, z, 1.6, 1.98, 0.51)
      const face = this.world(x, y + 2.18, z)
      const disc = this.sim.build.rapier.ColliderDesc.cylinder(0.32, 1.32)
        .setTranslation(face.x, face.y, face.z)
        .setRotation(this.turn.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)))
      this.sim.terrain.solid.add(this.sim.physics.createCollider(disc).handle)
    } else if (kind === 'banner') {
      this.box(x, y + 0.3, z, 1.7, 1.04, 1.7)
      this.box(x, y + 3.98, z, 0.36, 7.86, 0.36)
      this.box(x, y + 4.88, z + 0.35, 2.16, 4.19, 0.26)
    } else if (kind === 'rail') {
      this.box(x, y + 0.5, z, 6.96, 1.7, 0.58)
    } else {
      const large = z < 5
      this.box(x, y + (large ? 1.32 : 0.82), z, large ? 1.24 : 0.77, large ? 3.13 : 1.98, large ? 1.24 : 0.77)
    }
  }
  /** Never close the gate on somebody still crossing the threshold. */
  private occupied(b: Battle) {
    const crosses = (f: Battle['heroes'][number]) => {
      const dx = f.pos.x - this.position.x,
        dz = f.pos.z - this.position.z
      const side = Math.abs(Math.sin(this.angle)) > 0.5
      const along = dx * Math.sin(this.angle) + dz * Math.cos(this.angle)
      // A late or stunned member of the last rank can still be behind the wall.
      return (
        along > (f.foe ? -9 : -1.39) - f.radius && along < 1.39 + f.radius && Math.abs(side ? dz : dx) < 5.31 + f.radius
      )
    }
    return b.heroes.some(crosses) || b.foes.some(crosses)
  }
  set(open: number, lit: boolean) {
    this.lit = lit
    const amount = clamp(open, 0, 1)
    if (amount === this.open) return
    this.open = amount
    const bottom = bottomOfGrille(amount)
    this.grille.setHalfExtents({ x: 5.18, y: (CLEARANCE - bottom) / 2, z: 0.26 })
    this.grille.setTranslation(this.world(0, (bottom + CLEARANCE) / 2, 0))
  }
  step(b: Battle, dt: number, until: number) {
    this.hold = Math.max(0, this.hold - dt)
    const lit = until <= 2.85 || this.hold > 0
    const lift = until <= 1.78 || this.hold > 0
    if (lift) this.set(this.open + dt / (until < 0.56 ? 0.43 : 1.26), lit)
    else if (this.open > 0 && this.occupied(b)) this.set(Math.min(1, this.open + dt * 2), lit)
    else this.set(this.open - dt / 1.52, lit)
  }
}

/** The next entrance is called before each group. A skipped countdown still waits for the bars to clear. */
export class Entrances {
  readonly gates: Gatehouse[]
  readonly center: Vector3
  private next = 0
  constructor(sim: Sim, places: [number, number][], start: [number, number]) {
    this.gates = places.map((p, i) => new Gatehouse(sim, p, start, i === 0))
    const forward = new Vector3(0, 0, -6).applyQuaternion(this.gates[0].turn)
    this.center = forward.add(new Vector3(start[0], 0, start[1]))
    this.center.y = sim.terrain.heightAt(this.center.x, this.center.z)
  }
  reset(round: number) {
    this.next = round % this.gates.length
    for (const g of this.gates) g.hold = 0
  }
  get ready() {
    return this.gates[this.next].open >= 1
  }
  step(b: Battle, dt: number) {
    const until = b.phase === 'rest' ? b.left : b.phase === 'wave' && b.coming.length ? b.spawnIn : Infinity
    this.gates.forEach((gate, i) => {
      gate.step(b, dt, i === this.next ? until : Infinity)
      const barred = gate.open < 0.5
      if (barred === gate.barred) return
      gate.barred = barred
      b.nav!.bar(gate.bars, barred)
      b.astray()
    })
  }
  /** Stagger the ranks under and behind the arch, keeping the biggest foes in the central lane. */
  arrival(id: FoeId, i: number) {
    const gate = this.gates[this.next]
    const lane = ((i * 3) % 5) - 2
    return gate.world(FOES[id].radius > 1.3 ? 0 : lane * 1.64, 0, -1.1 - Math.floor(i / 5) * 1.98)
  }
  advance() {
    this.gates[this.next].hold = 2.32
    this.next = (this.next + 1) % this.gates.length
  }
}
