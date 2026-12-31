import * as THREE from 'three'
import type { Group, Link, Part, Pose } from '../core/build.ts'
import { COLORS, extras, STEERING_RATIO, type PartDef } from '../core/catalog.ts'
import type { Sim } from '../core/sim.ts'
import type { Assets } from './assets.ts'
import { PartBatch, setDetail, type BalloonSlots, type Entry, type MainSlot, type ShadowSlot } from './parts/batch.ts'
import { COLD, hasField, HEAD, isTinted, MOTOR, TAIL, TINTS, WHITE, type MaterialSet } from './parts/finishes.ts'
import { Hearts } from './parts/hearts.ts'
import { steaming } from './world/funnels.ts'
import { Hoists } from './world/hoist.ts'
import { placeWheel, updateDoor, updateBalloon, updateField, updateSteering, updateSuspension } from './parts/moving.ts'

export { partMaterials, TINTS, type MaterialSet } from './parts/finishes.ts'
export { Ghost, KitGhost } from './parts/ghosts.ts'
export { pictureLights, Thumbnails } from './parts/thumbnails.ts'

interface Tween {
  from: Pose
  start: number
  length: number
  pop: boolean
  /** Meters that it comes down from. It is not to be seen before it starts. */
  drop?: number
}
/** Seconds that a ship takes to be put together in its berth, and each piece to come down. */
const RAISE = 2.4,
  LOWER = 0.5,
  /** How much taller the fire in a funnel burns at full steam. */
  STOKED = 0.22,
  /** How far its wind lays that fire over, in meters to the meter. */
  BLOWN = 0.4

const pos = new THREE.Vector3(),
  quat = new THREE.Quaternion(),
  one = new THREE.Vector3(1, 1, 1)
const scaleTmp = new THREE.Vector3(),
  bodyMat = new THREE.Matrix4(),
  local = new THREE.Matrix4(),
  draft = new THREE.Color(),
  wind = new THREE.Vector3(),
  way = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }

/** Whether anything built is moving by itself. */
function stirring(groups: Iterable<Group>) {
  for (const g of groups) if (!g.fixed && !g.body.isSleeping()) return true
  return false
}

/**
 * Draws all placed parts with at most one BatchedMesh draw call per finish,
 * plus one shared LOD1 shadow-only BatchedMesh across all opaque parts.
 */
export class PartsRenderer {
  private readonly batches = new Map<string, PartBatch>()
  private readonly shadowBatch: PartBatch
  private readonly entries = new Map<Link, Entry>()
  private readonly tweens = new Map<number, Tween>()
  private readonly lively = new Set<Group>()
  private readonly hearts = new Hearts()
  private readonly sim: Sim
  private readonly assets: Assets
  private readonly scene: THREE.Scene
  readonly materials: MaterialSet
  /** The levers of the hoists, and what is drawn of a hoist that is not a piece any more. */
  private readonly hoists: Hoists
  private revision = -1
  private doorRevision = -1
  private readonly eye = new THREE.Vector3(1e9, 0, 0)

  constructor(sim: Sim, assets: Assets, scene: THREE.Scene, materials: MaterialSet) {
    this.sim = sim
    this.assets = assets
    this.scene = scene
    this.materials = materials
    this.hoists = new Hoists(scene, sim, assets, materials)
    const shadowMat = new THREE.MeshBasicMaterial({ name: 'parts-shadow' })
    // Layer 1 is enabled on all 3 CSM shadow cascades and never rendered by the main camera.
    this.shadowBatch = new PartBatch(scene, shadowMat, 16384, 32768, 512, 1, true, false, false)
  }

  private batchFor(name: string): PartBatch {
    let b = this.batches.get(name)
    if (b) return b
    const m = this.materials[name] ?? this.materials.plastic
    const cap = name === 'plastic' ? 512 : 128
    const initV = name === 'plastic' ? 32768 : 8192
    b = new PartBatch(this.scene, m, initV, initV * 2, cap, 0, false, true, true)
    this.batches.set(name, b)
    return b
  }

  pop(part: Part, now: number) {
    this.tweens.set(part.id, {
      from: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
      start: now,
      length: 0.16,
      pop: true,
    })
  }
  /** Puts a whole build together before the eyes of whoever is there: from the keel up, each piece let down into its place. */
  raise(parts: readonly Part[], now: number) {
    const at = parts.map(p => this.sim.berths.build.worldPose(p.links[0]).pos.y),
      low = Math.min(...at),
      high = Math.max(...at) - low || 1
    parts.forEach((p, n) =>
      this.tweens.set(p.id, {
        from: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
        start: now + ((at[n] - low) / high + (n / parts.length) * 0.35) * (RAISE / 1.35),
        length: LOWER,
        pop: true,
        drop: 1.3,
      }),
    )
  }
  glide(from: Map<number, Pose>, now: number, length = 0.75) {
    for (const [id, pose] of from) this.tweens.set(id, { from: pose, start: now, length, pop: false })
  }
  /** Makes the batch of every finish, so that its shader can be compiled while loading and not when a piece first wears it. */
  warm() {
    const shapes = new Map<string, THREE.BufferGeometry>()
    for (const pieces of this.assets.parts.values())
      for (const p of pieces) if (!shapes.has(p.material)) shapes.set(p.material, p.geometry)
    for (const name of Object.keys(this.materials)) {
      const g =
        shapes.get(name) ??
        (/^(flame|cloth|flag)/.test(name) ? undefined : shapes.get(name === 'clear' ? 'plastic' : 'glow'))
      if (!g) continue
      const b = this.batchFor(name)
      b.remove(b.add(b.geometryId(g), local.identity(), WHITE, false))
    }
  }
  matrixOf(link: Link) {
    return this.entries.get(link)?.matrix
  }

  private allocSlots(
    d: PartDef,
    color: number,
    subIndex: number,
    matrix: THREE.Matrix4,
    lod: number,
    visible: boolean,
    heart = false,
  ) {
    const clear = !!COLORS[color]?.clear
    const p0 = this.assets.parts.get(`${d.id}#${subIndex}@0`) ?? []
    const p1 = this.assets.parts.get(`${d.id}#${subIndex}@1`) ?? p0
    const tint = TINTS[color]
    const main: MainSlot[] = []
    const shadow: ShadowSlot[] = []
    for (const piece0 of p0) {
      const piece1 = p1.find(p => p.material === piece0.material)
      const name =
        piece0.material === 'plastic' && clear
          ? 'clear'
          : heart && piece0.material === 'glow'
            ? 'heart'
            : hasField(d) && piece0.material === 'glow'
              ? 'field'
              : d.light === 'lamp' && piece0.material === 'glow'
                ? 'lamp'
                : piece0.material
      const batch = this.batchFor(name)
      const geo0 = batch.geometryId(piece0.geometry)
      const geo1 = piece1 ? batch.geometryId(piece1.geometry) : -1
      const color = isTinted(name)
        ? tint
        : name === 'field'
          ? COLD
          : name === 'glow'
            ? d.light === 'tail'
              ? TAIL
              : d.light
                ? HEAD
                : MOTOR
            : WHITE
      const id = batch.add(lod && geo1 >= 0 ? geo1 : geo0, matrix, color, visible && (!lod || geo1 >= 0))
      main.push({ batch, id, geo0, geo1 })
      const mat = batch.mesh.material as THREE.Material
      if (piece1 && !mat.transparent) {
        const sGeo = this.shadowBatch.geometryId(piece1.geometry)
        shadow.push({ id: this.shadowBatch.add(sGeo, matrix, WHITE, visible) })
      }
    }
    return { main, shadow }
  }

  private createEntry(
    l: Link,
    matrix: THREE.Matrix4,
    at: THREE.Vector3,
    lod: number,
    visible: boolean,
    stamp: number,
  ): Entry {
    const part = l.part,
      d = part.def
    const stone = this.sim.puzzles.stoneOf(part)
    const base = this.allocSlots(d, part.color, l.index, matrix, lod, visible, !!stone)
    let balloon: BalloonSlots | null = null
    if (d.lift && !d.gravity) {
      const env = this.allocSlots(d, part.color, 1, matrix, lod, false)
      const rope = this.allocSlots(d, part.color, 2, matrix, lod, false)
      balloon = { envMain: env.main, envSh: env.shadow, ropeMain: rope.main, ropeSh: rope.shadow, shown: false }
    }
    const entry: Entry = {
      color: part.color,
      suspension: d.axle?.springs
        ? Array.from({ length: extras(d) }, (_, i) => this.allocSlots(d, part.color, i + 1, matrix, lod, visible))
        : null,
      roller: d.shutter
        ? {
            amount: -1,
            slats: Array.from({ length: d.shutter }, (_, i) =>
              this.allocSlots(d, part.color, i + 1, matrix, lod, visible),
            ),
          }
        : null,
      link: l,
      matrix,
      at,
      lod,
      visible,
      stamp,
      main: base.main,
      shadow: base.shadow,
      balloon,
      lit: 0,
      steering:
        d.seat || d.prop || d.marine === 'motor' || d.marine === 'rudder'
          ? { ...this.allocSlots(d, part.color, 1, matrix, lod, visible), turn: 0 }
          : null,
    }
    this.entries.set(l, entry)
    if (stone) this.hearts.add(entry, stone)
    return entry
  }

  private freeSlots(main: MainSlot[], shadow: ShadowSlot[]) {
    for (let i = 0; i < main.length; i++) main[i].batch.remove(main[i].id)
    for (let i = 0; i < shadow.length; i++) this.shadowBatch.remove(shadow[i].id)
  }

  private removeEntry(entry: Entry) {
    this.freeSlots(entry.main, entry.shadow)
    if (entry.roller) for (const row of entry.roller.slats) this.freeSlots(row.main, row.shadow)
    if (entry.suspension) for (const set of entry.suspension) this.freeSlots(set.main, set.shadow)
    if (entry.steering) this.freeSlots(entry.steering.main, entry.steering.shadow)
    if (entry.balloon) {
      this.freeSlots(entry.balloon.envMain, entry.balloon.envSh)
      this.freeSlots(entry.balloon.ropeMain, entry.balloon.ropeSh)
    }
    this.entries.delete(entry.link)
    this.hearts.remove(entry.link)
  }

  private angle(part: Part) {
    if (part.def.prop || part.def.marine === 'motor') return this.sim.vehicles.props.get(part.id)?.angle ?? 0
    if (part.def.seat || part.def.marine === 'rudder')
      return -(this.sim.vehicles.machineOf(part)?.steer ?? 0) * (part.def.seat ? STEERING_RATIO : 1)
    return 0
  }
  /** Everything built: what is in the world, and the ships in their berths. */
  private *groups() {
    yield* this.sim.build.groups
    yield* this.sim.berths.build.groups
  }
  private moving(hasTweens: boolean) {
    let active = hasTweens || this.doorRevision !== this.sim.garage.revisionOfDoors
    this.doorRevision = this.sim.garage.revisionOfDoors
    this.lively.clear()
    for (const m of this.sim.vehicles.machines) {
      if (m.occupied) active = true
      for (const p of m.thrusters)
        if (p.def.prop && this.sim.vehicles.props.get(p.id)?.speed) {
          this.lively.add(p.links[0].group)
          active = true
        }
      for (const p of m.marine)
        if (p.def.marine === 'motor' && this.sim.vehicles.props.get(p.id)?.speed) {
          this.lively.add(p.links[0].group)
          active = true
        }
      for (const p of m.balloons) {
        if (this.sim.vehicles.balloons.get(p.id)?.fill) {
          this.lively.add(p.links[0].group)
          active = true
        }
      }
      if (m.hovering) {
        for (const p of m.pads) this.lively.add(p.links[0].group)
        active = true
      }
    }
    // What is fixed to a hoist is drawn with the thing that it raises, while that strains or tips.
    for (const g of this.sim.puzzles.hoists.stirring()) {
      this.lively.add(g)
      active = true
    }
    return active || stirring(this.groups())
  }

  update(now: number, camera: THREE.Vector3) {
    const { build, berths } = this.sim,
      revision = build.revision + berths.build.revision
    this.materials.field.phase.value = this.sim.time * 2.8
    this.materials.molten.time.value = this.sim.time
    this.hoists.update(this.sim.time)
    this.hearts.update(this.sim, camera)
    const moved = camera.distanceToSquared(this.eye) > 9,
      changed = this.revision !== revision
    const hasTweens = this.tweens.size > 0
    const active = this.moving(hasTweens)
    if (!moved && !changed && !active) return
    if (moved) this.eye.copy(camera)
    this.revision = revision

    if (changed) {
      for (const [link, entry] of this.entries) {
        if (
          entry.color !== link.part.color ||
          (build.parts.get(link.part.id) ?? berths.build.parts.get(link.part.id)) !== link.part
        )
          this.removeEntry(entry) // the jack, undo and loading remake parts under the same id
      }
    }

    const ex = this.eye.x,
      ey = this.eye.y,
      ez = this.eye.z
    for (const g of this.groups()) {
      const still = (g.fixed || g.body.isSleeping()) && !this.lively.has(g)
      let groupPoseReady = false
      for (const l of g.links) {
        let entry = this.entries.get(l)
        const part = l.part,
          tween = hasTweens ? this.tweens.get(part.id) : undefined
        const balloonActive = !!(
          (part.def.lift && (this.sim.vehicles.balloons.get(part.id)?.fill || entry?.balloon?.shown || entry?.lit)) ||
          (part.def.hover && (this.sim.vehicles.pads.get(part.id)?.fill || entry?.lit))
        )
        const turn = this.angle(part)
        const opening = part.def.shutter ? this.sim.garage.opening(part) : 0
        const needsMatrix =
          !entry ||
          (entry.roller && entry.roller.amount !== opening) ||
          (!!entry.steering && Math.abs(entry.steering.turn - turn) > 0.001) ||
          !still ||
          entry.stamp !== g.id ||
          !!tween ||
          part.mounted ||
          !!entry.suspension ||
          balloonActive
        if (!needsMatrix && !moved) continue

        if (needsMatrix) {
          if (!groupPoseReady) {
            this.sim.bodyPose(g, pos, quat)
            bodyMat.compose(pos, quat, one)
            groupPoseReady = true
          }
          const mat = entry ? entry.matrix : new THREE.Matrix4()
          mat.multiplyMatrices(bodyMat, local.compose(l.pos, l.quat, one))
          if (part.mounted) placeWheel(this.sim, part, mat, bodyMat)
          if (tween) this.tween(tween, part.id, mat, now)
          const at = entry ? entry.at : new THREE.Vector3()
          at.setFromMatrixPosition(mat)
          const dx = at.x - ex,
            dy = at.y - ey,
            dz = at.z - ez
          const dSq = dx * dx + dy * dy + dz * dz
          const visible = dSq < 176400
          const d = visible ? Math.sqrt(dSq) : 420
          const size = Math.max(part.def.w, part.def.d) * 0.2
          const prevLod = entry ? entry.lod : 0
          const lod = d - size > (prevLod ? 26 : 30) ? 1 : 0
          const stamp = still && !tween ? g.id : -1

          if (!entry) {
            entry = this.createEntry(l, mat, at, lod, visible, stamp)
          } else {
            entry.stamp = stamp
            for (let i = 0; i < entry.main.length; i++) {
              const s = entry.main[i]
              s.batch.mesh.setMatrixAt(s.id, mat)
              if (lod !== entry.lod || visible !== entry.visible) setDetail(s, lod, visible)
            }
            for (let i = 0; i < entry.shadow.length; i++) {
              const sid = entry.shadow[i].id
              this.shadowBatch.mesh.setMatrixAt(sid, mat)
              if (visible !== entry.visible) this.shadowBatch.mesh.setVisibleAt(sid, visible)
            }
            entry.lod = lod
            entry.visible = visible
          }
          if (entry.suspension) updateSuspension(this.sim, this.shadowBatch, entry)
          if (entry.roller) updateDoor(this.shadowBatch, entry, opening)
          if (entry.balloon) updateBalloon(this.sim, this.shadowBatch, bodyMat, entry, lod, visible)
          if (hasField(part.def)) updateField(this.sim, entry)
          if (entry.steering) updateSteering(this.shadowBatch, entry, entry.steering, turn)
        } else if (entry) {
          const at = entry.at
          const dx = at.x - ex,
            dy = at.y - ey,
            dz = at.z - ez
          const dSq = dx * dx + dy * dy + dz * dz
          const visible = dSq < 176400
          let lod = entry.lod
          if (visible) {
            const d = Math.sqrt(dSq),
              size = Math.max(part.def.w, part.def.d) * 0.2
            lod = d - size > (lod ? 26 : 30) ? 1 : 0
          }
          if (lod !== entry.lod || visible !== entry.visible) {
            for (const s of entry.main) setDetail(s, lod, visible)
            if (visible !== entry.visible) {
              for (let i = 0; i < entry.shadow.length; i++)
                this.shadowBatch.mesh.setVisibleAt(entry.shadow[i].id, visible)
            }
            entry.lod = lod
            entry.visible = visible
            if (entry.steering) updateSteering(this.shadowBatch, entry, entry.steering, turn)
            if (entry.roller) updateDoor(this.shadowBatch, entry, opening)
          }
        }
      }
    }
    this.stoke()
    // Its piece may have gone before it was over.
    if (hasTweens) for (const [id, t] of this.tweens) if (now - t.start >= t.length) this.tweens.delete(id)
  }

  /**
   * The fires in the funnels of a ship under way get more air, and lean from the wind. A fire takes that from its color: red is how
   * tall it is, and green and blue, less one, how far it leans along x and z of its piece. See fire.ts.
   */
  private stoke() {
    for (const m of this.sim.vehicles.machines) {
      if (!m.marine.length) continue
      const power = steaming(m)
      for (const p of m.parts) {
        if (p.def.mesh !== 'ironclad_funnel') continue
        const fire = this.entries.get(p.links[0])?.main.find(s => s.batch.mesh.material === this.materials.flame)
        if (!fire) continue
        const { x, z } = p.links[0].group.body.linvel()
        this.sim.build.worldPose(p.links[0], way)
        wind
          .set(-x, 0, -z)
          .setLength(BLOWN * power)
          .applyQuaternion(way.quat.invert())
        fire.batch.mesh.setColorAt(fire.id, draft.setRGB(1 + STOKED * power, 1 + wind.x, 1 + wind.z))
      }
    }
  }

  private tween(t: Tween, id: number, m: THREE.Matrix4, now: number) {
    const k = (now - t.start) / t.length
    if (k >= 1) {
      this.tweens.delete(id)
      return
    }
    m.decompose(pos, quat, scaleTmp)
    if (t.pop) {
      pos.y += (t.drop ?? 0.09) * (1 - Math.max(0, k)) ** 2
      // Too small to be seen, until its turn comes.
      const s = k < 0 ? 1e-4 : 1 + 0.05 * Math.sin(k * Math.PI)
      m.compose(pos, quat, scaleTmp.set(s, s, s))
      return
    }
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
    pos.lerpVectors(t.from.pos, pos, e)
    quat.slerp(t.from.quat, 1 - e)
    m.compose(pos, quat, one)
  }
}
