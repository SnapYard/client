import * as THREE from 'three'
import { COLORS, type PartDef } from '../../core/catalog.ts'
import type { Hoist } from '../../core/puzzles/hoists.ts'
import { carried, shift, type Stood } from '../../core/puzzles/rig.ts'
import type { Sim } from '../../core/sim.ts'
import { PLATE, STUD } from '../../core/units.ts'
import type { Assets } from '../assets.ts'
import { COLD, FIELD, glowOf, hasField, isTinted, TINTS, WHITE, type MaterialSet } from '../parts/finishes.ts'

const UP = new THREE.Vector3(0, 1, 0),
  _to = new THREE.Vector3(),
  _still = new THREE.Matrix4()
const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
/** How far a lever swings when it is pulled, in radians each way from upright, and for how many seconds it is down. */
const SWING = 0.6,
  DOWN = 0.9

/** A piece that is drawn and is not in the world: one of the meshes of its kind, in its color. */
function drawn(assets: Assets, set: MaterialSet, d: PartDef, color: number, link = 0) {
  const group = new THREE.Group()
  for (const p of assets.parts.get(`${d.id}#${link}@0`) ?? []) {
    const name =
        p.material === 'plastic' && COLORS[color].clear
          ? 'clear'
          : hasField(d) && p.material === 'glow'
            ? 'field'
            : p.material,
      mesh = new THREE.InstancedMesh(p.geometry, set[name as keyof MaterialSet] ?? set.plastic, 1)
    mesh.setMatrixAt(0, _still)
    mesh.setColorAt(0, isTinted(name) ? TINTS[color] : name === 'glow' || name === 'field' ? glowOf(d) : WHITE)
    mesh.castShadow = mesh.receiveShadow = true
    // One of them, wherever it is: its bounds are not worth working out.
    mesh.frustumCulled = false
    group.add(mesh)
  }
  return group
}

/** How long after it is up the first lifting piece gives out, how long each takes, and how much later the next one starts, in seconds. */
const REST = 0.5,
  STOWS = 1.7,
  NEXT = 0.22
/** A lifting piece as it stood when the lever raised its hoist: its pod or stone, and of a balloon the envelope on its rope. */
interface Stowed {
  /** Its field, for one that glows. */
  fields: THREE.InstancedMesh[]
  envelope?: THREE.Group
  rope?: THREE.Group
  /** From the top of its pod to the mouth of its envelope when that is full. */
  from: THREE.Vector3
  span: THREE.Vector3
  /** How long after the first it gives out, in seconds. */
  late: number
  /** How full it was drawn last. */
  fill: number
}
const _lit = new THREE.Color()

/**
 * What a hoist is drawn with besides its pieces, which are real: its lever, a mark on the rail where the weight is, and
 * once it has been raised the rail on the thing it raised. The rail is not in the world by then, nor is what lifted it:
 * those are shown going up with it. Once it is latched the balloons draw their envelopes in, as they do when they are switched
 * off, the stones go dark, and all of them stay on the rail that they raised.
 */
class Rigging {
  private readonly hoist: Hoist
  private readonly assets: Assets
  private readonly set: MaterialSet
  /** What goes with the thing as it strains, tips and rises. */
  private readonly with = new THREE.Group()
  private readonly lever = new THREE.Group()
  private readonly arm = new THREE.Group()
  private rail: THREE.Group | null = null
  private stowed: Stowed[] = []
  private readonly lifters = new THREE.Group()
  private played: unknown = null
  constructor(scene: THREE.Scene, hoist: Hoist, assets: Assets, set: MaterialSet) {
    this.hoist = hoist
    this.assets = assets
    this.set = set
    // One with a style is given its lever and its mark by that: see `rigs.ts`.
    if (!hoist.spec.looks) this.plain()
    this.with.add(this.lifters)
    scene.add(this.with, this.lever)
  }
  /** A post with an arm, and an arrow on the rail: what a hoist has whose file names no style. */
  private plain() {
    const { rig, spec } = this.hoist,
      dark = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.55, metalness: 0.4 }),
      red = new THREE.MeshStandardMaterial({ color: 0xc8312b, roughness: 0.5 }),
      gold = new THREE.MeshStandardMaterial({ color: 0xf2b632, roughness: 0.45 }),
      box = (w: number, h: number, d: number, m: THREE.Material, y: number) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0), m)
        mesh.castShadow = mesh.receiveShadow = true
        return mesh
      }
    // A post with a slot, and an arm in it that swings toward whoever builds.
    const post = new THREE.Group()
    post.add(box(0.34, 0.08, 0.34, dark, 0), box(0.16, 0.62, 0.2, dark, 0.08))
    this.arm.position.y = 0.62
    this.arm.add(box(0.06, 0.62, 0.06, red, 0), box(0.14, 0.14, 0.14, gold, 0.6))
    post.add(this.arm)
    post.position.copy(rig.lever)
    post.quaternion.copy(rig.quat)
    this.lever.add(post)
    // A bar from the post to the near end of the rail: the lever is a part of the rig, and goes up with it.
    const ends = [rig.studs[0], rig.studs.at(-1)!],
      [end] = ends.sort((a, b) => a.distanceToSquared(rig.lever) - b.distanceToSquared(rig.lever)),
      from = rig.lever.clone().setY(end.y - PLATE / 2),
      to = end.clone().setY(end.y - PLATE / 2),
      long = from.distanceTo(to)
    if (long > 0.2 && long < 3) {
      const bar = box(0.07, 0.07, long, dark, -0.035)
      bar.position.copy(from).lerp(to, 0.5)
      bar.lookAt(to)
      this.lever.add(bar)
    }
    // Where its weight is: a flat gold arrow against the edge of the rail, which nothing else shows. It is thinner than
    // the rail and lies beside it, where the pieces that overhang the rail are above it and below, and it is longer
    // than they overhang, so that none hides it from somebody who looks down at the rail.
    if (spec.center !== undefined) {
      const head = new THREE.CylinderGeometry(0.13, 0.13, 0.05, 3).scale(1, 1, 1.75).translate(0, 0, -0.2275),
        mark = new THREE.Mesh(head, gold)
      mark.position.copy(rig.pivot).addScaledVector(rig.out, STUD / 2 + 0.01)
      mark.position.y -= 0.045
      mark.rotation.y = Math.atan2(-rig.out.x, -rig.out.z)
      mark.castShadow = true
      this.with.add(mark)
    }
  }
  /** The rail and what holds it, as pieces that are only drawn: for when the real ones have gone up. */
  private bare() {
    const group = new THREE.Group()
    for (const { def, color, pose } of this.hoist.rig.pieces) {
      const piece = drawn(this.assets, this.set, def, color)
      piece.position.copy(pose.pos)
      piece.quaternion.copy(pose.quat)
      group.add(piece)
    }
    return group
  }
  private hang(lifted: readonly Stood[]) {
    this.lifters.clear()
    this.stowed = lifted.map(({ def, color, pos, quat, spread }, n) => {
      const whole = new THREE.Group(),
        pod = drawn(this.assets, this.set, def, color),
        it: Stowed = {
          fields: (pod.children as THREE.InstancedMesh[]).filter(m => m.material === this.set.field),
          from: new THREE.Vector3(),
          span: new THREE.Vector3(),
          late: REST + (n % 4) * NEXT,
          fill: -1,
        }
      pod.quaternion.copy(quat)
      whole.position.copy(pos)
      whole.add(pod)
      if (spread) {
        // As the part itself is drawn when it is full: the envelope over its pod, and a rope between.
        it.from.set(0, def.h * PLATE - 0.02, 0).applyQuaternion(quat)
        it.span.copy(spread).setY(0).applyQuaternion(quat)
        it.span.y += spread.y
        it.envelope = drawn(this.assets, this.set, def, color, def.links)
        it.rope = drawn(this.assets, this.set, def, color, def.links + 1)
        it.envelope.quaternion.set(0, quat.y, 0, quat.w).normalize()
        it.rope.position.copy(it.from)
        it.rope.quaternion.setFromUnitVectors(UP, _to.copy(it.span).normalize())
        whole.add(it.envelope, it.rope)
      }
      this.lifters.add(whole)
      return it
    })
  }
  /** Draws a lifting piece so full, from 1 to 0, as one that is switched on or off. */
  private fill(it: Stowed, f: number) {
    if (f === it.fill) return
    it.fill = f
    for (const m of it.fields) {
      m.setColorAt(0, _lit.copy(COLD).lerp(FIELD, f))
      m.instanceColor!.needsUpdate = true
    }
    const { envelope, rope, from, span } = it
    if (!envelope || !rope) return
    const rise = 1 - (1 - f) ** 2,
      fat = Math.max(0.02, f * f * (3 - 2 * f))
    envelope.visible = rope.visible = f > 0
    envelope.position.copy(from).addScaledVector(span, rise)
    envelope.scale.set(fat, 0.25 * f + 0.75 * fat, fat)
    rope.scale.set(fat, span.length() * rise, fat)
  }
  update(time: number) {
    const { rig, solved } = this.hoist,
      play = rig.play,
      t = play ? time - play.at : Infinity,
      up = play?.outcome === 'up',
      pulled = smooth(t / 0.18) * (1 - smooth((t - DOWN) / 0.5))
    shift(rig, time, this.with.position, this.with.quaternion)
    // Its lever goes up with it, and is down for a moment after each pull.
    this.lever.position.y = solved ? carried(rig) : 0
    this.arm.rotation.x = SWING * (2 * (t < DOWN + 0.5 ? pulled : 0) - 1)
    if (solved && !this.rail) this.with.add((this.rail = this.bare()))
    if (this.rail) this.rail.visible = solved
    if (play !== this.played) {
      this.played = play
      this.stowed = []
      if (up) this.hang(play.lifted)
      else this.lifters.clear()
    }
    // They hold on until it is up, and then they give out one after another.
    const held = rig.door?.seconds ?? 0
    for (const it of this.stowed) this.fill(it, 1 - Math.max(0, Math.min(1, (t - held - it.late) / STOWS)))
  }
}

/** Every hoist of a world. */
export class Hoists {
  private readonly all: Rigging[]
  constructor(scene: THREE.Scene, sim: Sim, assets: Assets, set: MaterialSet) {
    this.all = sim.puzzles.hoists.list.map(h => new Rigging(scene, h, assets, set))
  }
  update(time: number) {
    for (const r of this.all) r.update(time)
  }
}
