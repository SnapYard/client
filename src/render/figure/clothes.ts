import * as THREE from 'three'
import type { Finish, Worn } from '../dress.ts'
import { BODY, BONES, JOINTS } from '../body.ts'
import { outline } from '../outline.ts'
import { CLEAR_ORDER } from '../shaders.ts'
import { closedHands, grasps, handShows, type Shape } from './hands.ts'
import { limbs } from './joints.ts'
import { Skirt, type Cut } from './skirt.ts'
import { woven, type Woven } from './weave.ts'
import { shares, type Wing } from './wing.ts'

/** What somebody is doing, as far as it decides which of their things are put away. */
export interface Doing {
  /** Sitting in a seat, and on a worm's back. */
  sat: boolean
  riding: boolean
  /** Hands and arms are taken up by something else than what they hold. */
  busy: boolean
  /** The glider is out. */
  gliding: boolean
  /** The sword that goes with a bow is out, there is a bow, and its string is drawn by hand. */
  sword: boolean
  bow: boolean
  drawn: boolean
}
interface Batch {
  mesh: THREE.BatchedMesh
  pieces: Piece[]
}
interface Piece {
  bone: string
  group: THREE.Group
  id: number
  stow: boolean
  slot: string
  hand?: Shape
  shape: THREE.BufferGeometry
  /** For cloth that hangs over one leg: that leg, which it lies on while they sit. */
  lap?: THREE.Group
}

const HIPS = new THREE.Vector3().fromArray(BONES.hips.at),
  _lap = new THREE.Matrix4(),
  /** How far to the side the leg is that this bone belongs to, or none. */
  aside = (bone: string) => (bone === 'legL' ? -1 : bone === 'legR' ? 1 : 0) * BODY.hip[0]
/** The cloth among these clothes, by the shape it is modeled in. It is made once for everybody. */
export function clothOf(worn: Worn[]) {
  const hangs = new Map<THREE.BufferGeometry, Woven>()
  for (const slot of ['legs', 'chest']) {
    const parts = worn.filter(w => w.cloth && w.slot === slot)
    if (!parts.length) continue
    const made = woven(
      parts.map(({ geometry, bone }) => ({ geometry, x: aside(bone) })),
      parts[0].cloth === 'strips',
    )
    parts.forEach((w, i) => hangs.set(w.geometry, made[i]))
  }
  return hangs
}
/** From so many meters off, cloth is laid for every second picture, and for every third. */
const FAR = [16, 32],
  _seen = new THREE.Vector3()
/** All that a figure is made of and wears: rigid pieces that go with its bones, drawn in one BatchedMesh per finish. */
export class Clothes {
  private readonly scene: THREE.Scene
  private readonly bone: Record<string, THREE.Group>
  private readonly finish: Record<Finish, THREE.Material>
  private readonly wing: Wing
  batches: Batch[] = []
  /** What they were doing when it was last decided what shows. */
  private stowed = ''
  private rim: THREE.BatchedMesh | null = null
  private skirt: Skirt | null = null
  /** How far off the nearest camera was that this was last drawn for, and how many times its cloth has stayed as it lay since. */
  private away = Infinity
  private waits = 0

  constructor(
    scene: THREE.Scene,
    bone: Record<string, THREE.Group>,
    finish: Record<Finish, THREE.Material>,
    wing: Wing,
  ) {
    this.scene = scene
    this.bone = bone
    this.finish = finish
    this.wing = wing
  }
  /** Changes all of it. */
  wear(worn: Worn[]) {
    this.dispose()
    const hangs = clothOf(worn)
    // The glider comes apart where it folds, and what is on the limbs where they bend.
    const all = worn.flatMap((w): (Worn & { group: THREE.Group; hang?: Woven })[] =>
      w.slot === 'glider'
        ? shares(w.geometry).map(([share, geometry]) => ({ ...w, geometry, group: this.wing.share[share] }))
        : w.cloth
          ? [{ ...w, geometry: hangs.get(w.geometry)!.shape, hang: hangs.get(w.geometry), group: this.bone.hips }]
          : limbs(w).map(([joint, geometry]) => ({ ...w, geometry, group: this.bone[joint] })),
    )
    const cuts: Cut[] = []
    const kinds = [...new Set(all.map(w => w.finish))]
    this.batches = kinds.map(kind => {
      const own = all.filter(w => w.finish === kind),
        shapes = [...new Set(own.map(w => w.geometry))],
        index = (g: THREE.BufferGeometry) => g.index?.count ?? g.attributes.position.count
      const mesh = new THREE.BatchedMesh(
        own.length,
        shapes.reduce((n, g) => n + g.attributes.position.count, 0),
        shapes.reduce((n, g) => n + index(g), 0),
        this.finish[kind],
      )
      mesh.perObjectFrustumCulled = mesh.sortObjects = mesh.frustumCulled = false
      mesh.castShadow = kind === 'plastic' || kind === 'metal'
      mesh.receiveShadow = kind !== 'glow'
      if (kind === 'glass') mesh.renderOrder = CLEAR_ORDER
      const ids = new Map(shapes.map(g => [g, mesh.addGeometry(g)]))
      const pieces = own.map(w => {
        const id = mesh.addInstance(ids.get(w.geometry)!)
        mesh.setColorAt(id, w.color)
        if (w.hang) cuts.push({ ...cut(mesh, w.geometry, ids.get(w.geometry)!), ...w.hang, over: w.slot === 'chest' })
        return {
          bone: w.bone,
          group: w.group,
          id,
          stow: w.stow,
          slot: w.cord ? 'cord' : w.slot,
          hand: w.hand,
          shape: w.geometry,
          lap: w.cloth && aside(w.bone) ? this.bone[w.bone] : undefined,
        }
      })
      this.scene.add(mesh)
      return { mesh, pieces }
    })
    this.skirt = cuts.length
      ? new Skirt(
          this.bone.hips,
          cuts,
          all.flatMap(w => {
            const name = Object.keys(this.bone).find(n => this.bone[n] === w.group)!
            if (w.slot !== 'body' || !/^(leg|knee|shin|shaft|boot)[LR]$/.test(name)) return []
            const { at } = BONES[name] ?? JOINTS[name]
            return [
              {
                joint: w.group,
                shape: w.geometry,
                rest: new THREE.Vector3().fromArray(at).sub(HIPS),
                boot: /^boot/.test(name),
              },
            ]
          }),
        )
      : null
    this.stowed = ''
    if (this.skirt) this.watch(this.batches[0].mesh)
  }
  /** Learns from each picture how far off this is. */
  private watch(mesh: THREE.BatchedMesh) {
    const draw = mesh.onBeforeRender
    mesh.onBeforeRender = (...how) => {
      _seen.setFromMatrixPosition(this.bone.hips.matrixWorld).applyMatrix4(how[2].matrixWorldInverse)
      // Behind the camera there is only a shadow of it.
      this.away = Math.min(this.away, _seen.z > 1 ? FAR[1] : _seen.length())
      draw.apply(mesh, how)
    }
  }
  /** How far back what hangs from the waist goes, in the space of the hips: see `Skirt`. */
  get back() {
    return this.skirt?.back
  }
  /** Lays the cloth around the legs: for each picture when it is near, and for some of them far off. */
  private hang() {
    const every = this.away === Infinity ? 1 : 1 + FAR.filter(d => this.away >= d).length
    this.away = Infinity
    if (++this.waits < every) return
    this.waits = 0
    this.skirt?.follow()
  }
  dispose() {
    this.unedge()
    this.skirt = null
    for (const b of this.batches) {
      this.scene.remove(b.mesh)
      b.mesh.dispose()
    }
    this.batches = []
  }
  /** Whether any of it that is drawn passes this test. */
  some(test: (shape: THREE.BufferGeometry, world: THREE.Matrix4) => boolean) {
    return this.batches.some(b => b.pieces.some(p => b.mesh.getVisibleAt(p.id) && test(p.shape, p.group.matrixWorld)))
  }
  /** Puts a bright edge around the figure, or takes it off. */
  edged(on: boolean) {
    if (!on) {
      if (this.rim) this.rim.visible = false
      return
    }
    const solid = this.batches.filter(b => b.mesh.castShadow)
    if (!this.rim) {
      const shapes = solid.flatMap(b => b.pieces.map(p => p.shape)),
        all = [...new Set(shapes)],
        sum = (of: (g: THREE.BufferGeometry) => number) => all.reduce((n, g) => n + of(g), 0)
      this.rim = new THREE.BatchedMesh(
        shapes.length,
        sum(g => g.attributes.position.count),
        sum(g => g.index?.count ?? g.attributes.position.count),
        outline(),
      )
      this.rim.perObjectFrustumCulled = this.rim.sortObjects = this.rim.frustumCulled = false
      const ids = new Map(all.map(g => [g, this.rim!.addGeometry(g)]))
      for (const g of shapes) this.rim.addInstance(ids.get(g)!)
      this.scene.add(this.rim)
    }
    this.rim.visible = true
    let i = 0
    for (const { mesh, pieces } of solid)
      for (const p of pieces) {
        this.rim.setMatrixAt(i, p.group.matrixWorld)
        this.rim.setVisibleAt(i, mesh.getVisibleAt(p.id))
        if (this.skirt && p.group === this.bone.hips) {
          const c = cut(this.rim, p.shape, this.rim.getGeometryIdAt(i))
          this.skirt.copy(c.shape, c.position, c.normal, c.start)
        }
        i++
      }
  }
  private unedge() {
    if (!this.rim) return
    this.scene.remove(this.rim)
    ;(this.rim.material as THREE.Material).dispose()
    this.rim.dispose()
    this.rim = null
  }
  hide() {
    for (const { mesh } of this.batches) mesh.visible = false
  }
  /** Moves everything to where its bone is, and puts away what is in the way of what they do. */
  follow(visible: boolean, now: Doing) {
    const { handL, handR } = this.bone,
      state = `${now.sat}${now.busy}${now.gliding}${now.riding}${now.sword}${now.drawn}${grasps(handL)}${grasps(handR)}`,
      change = state !== this.stowed
    this.stowed = state
    const shows = (p: Piece) =>
      p.slot === 'glider'
        ? now.gliding
        : p.slot === 'gear'
          ? now.riding
          : p.slot === 'cord'
            ? !now.busy && !now.sat && !now.drawn
            : !(
                (p.stow && now.sat) ||
                (p.slot === 'held' && (now.busy || (now.bow && !now.sword && p.group === this.bone.handR)))
              )
    const closed = change
      ? closedHands(
          this.bone,
          this.batches.flatMap(b => b.pieces.filter(shows)),
        )
      : null
    if (now.sat) this.skirt?.smooth()
    else if (visible) this.hang()
    for (const { mesh, pieces } of this.batches) {
      mesh.visible = visible
      if (!mesh.visible && !change) continue
      for (const p of pieces) {
        mesh.setMatrixAt(
          p.id,
          p.lap && now.sat
            ? _lap.makeTranslation(-aside(p.bone), 0, 0).premultiply(p.lap.matrixWorld)
            : p.group.matrixWorld,
        )
        if (closed) mesh.setVisibleAt(p.id, shows(p) && handShows(p, closed))
      }
    }
  }
}

/** Where a batch has the corners of a piece. */
const cut = (mesh: THREE.BatchedMesh, shape: THREE.BufferGeometry, id: number): Cut => ({
  shape,
  position: mesh.geometry.attributes.position as THREE.BufferAttribute,
  normal: mesh.geometry.attributes.normal as THREE.BufferAttribute,
  start: mesh.getGeometryRangeAt(id)!.vertexStart,
})
