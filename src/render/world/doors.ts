import * as THREE from 'three'
import { COLORS } from '../../core/catalog.ts'
import { swayOf, type Rig } from '../../core/puzzles/rig.ts'
import { footAt, type Door } from '../../core/terrain/doors.ts'
import type { Assets } from '../assets.ts'

/**
 * The same shape, of which another part can be drawn: how much is drawn belongs to the geometry, and two doors may have one model.
 * The points and faces are the model's own, so it must never be disposed of: that would take them from the model as well.
 */
function another(g: THREE.BufferGeometry) {
  const own = new THREE.BufferGeometry()
  own.name = g.name
  own.setIndex(g.index)
  Object.assign(own.attributes, g.attributes)
  Object.assign(own.morphAttributes, g.morphAttributes)
  own.morphTargetsRelative = g.morphTargetsRelative
  own.groups = g.groups
  own.userData = g.userData
  // Worked out once for all of them, and not from what each happens to show.
  if (!g.boundingBox) g.computeBoundingBox()
  if (!g.boundingSphere) g.computeBoundingSphere()
  own.boundingBox = g.boundingBox
  own.boundingSphere = g.boundingSphere
  return own
}

const UP = new THREE.Vector3(0, 1, 0),
  _tip = new THREE.Quaternion()
/** A door that has no model yet: a plain block of its size, standing on its foot. */
function block(door: Door) {
  const [w, h, t] = door.size,
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, t).translate(0, h / 2, 0),
      new THREE.MeshStandardMaterial({ color: COLORS[door.color ?? 0].hex, roughness: 0.8 }),
    )
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.set(4)
  return mesh
}

/**
 * The stone doors that puzzles open, each drawn where the simulation has it. A pack may have a model named after a door with
 * `Open` behind it: what shows where the door stood once it opens. It fills up as the door goes, from its first face to its last.
 * What a hoist raises is drawn as its lever leaves it: straining, tipped, or let down again. That is only how it looks.
 */
export class Doors {
  private readonly slabs: { door: Door; slab: THREE.Group; after: THREE.Mesh[]; rig?: Rig }[]
  private readonly made: (model: string) => THREE.Mesh[]
  constructor(
    scene: THREE.Scene,
    assets: Assets,
    doors: readonly Door[],
    nature: THREE.Material,
    glow: THREE.Material,
    lava: THREE.Material,
    rigs: readonly Rig[] = [],
  ) {
    this.made = model =>
      (assets.scenery.get(model) ?? []).map(({ geometry, material }) => {
        const lamp = material === 'glow' || material === 'lava',
          mesh = new THREE.Mesh(geometry, material === 'glow' ? glow : lamp ? lava : nature)
        mesh.castShadow = mesh.receiveShadow = !lamp
        mesh.layers.set(4)
        return mesh
      })
    this.slabs = doors.map(door => {
      const slab = new THREE.Group()
      slab.position.set(door.x, footAt(door), door.z)
      slab.rotation.y = door.turn
      if (!door.model) slab.add(block(door))
      scene.add(slab)
      return { door, slab, after: [], rig: rigs.find(r => r.door === door) }
    })
    this.landed()
  }
  /** Gives each door its model, if that is here and it has none yet. The model of a destination's door comes after the start. */
  landed() {
    for (const it of this.slabs) {
      const { door, slab } = it,
        made = slab.children.length || !door.model ? [] : this.made(door.model)
      if (!made.length) continue
      slab.add(...made)
      it.after = this.made(`${door.model}Open`)
      for (const mesh of it.after) {
        mesh.geometry = another(mesh.geometry)
        mesh.position.set(door.x, door.y, door.z)
        mesh.rotation.y = door.turn
        mesh.visible = false
        slab.parent!.add(mesh)
      }
    }
  }
  update(eye: THREE.Vector3, time = 0) {
    for (const { door, slab, after, rig } of this.slabs) {
      slab.visible = Math.hypot(eye.x - door.x, eye.z - door.z) < 150
      slab.position.set(door.x, footAt(door), door.z)
      if (rig) {
        // About the stud that is over its weight, as the pieces on its rail are drawn.
        const { rise, tilt } = swayOf(rig, time)
        slab.position.sub(rig.pivot).applyQuaternion(_tip.setFromAxisAngle(rig.out, tilt)).add(rig.pivot)
        slab.position.y += rise
        slab.quaternion.setFromAxisAngle(UP, door.turn).premultiply(_tip)
      }
      for (const mesh of after) {
        mesh.visible = slab.visible && door.open > 0
        const { index, attributes } = mesh.geometry
        mesh.geometry.setDrawRange(0, Math.ceil(((index ?? attributes.position).count / 3) * door.open) * 3)
      }
    }
  }
}
