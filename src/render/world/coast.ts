import * as THREE from 'three'
import { drawnAt, packsOf, roomsOf, type Room } from '../../core/models.ts'
import type { Place, Site } from '../../core/terrain/sites.ts'
import type { Roof } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import { blownShadow, inWind, isCloth } from '../alive.ts'
import type { Assets } from '../assets.ts'
import { FIRE_ORDER, flameMaterial } from '../fire.ts'
import { plastic } from '../shaders.ts'

const item = new THREE.Object3D(),
  bound = new THREE.Sphere(),
  _p = new THREE.Vector3()
/** What a model with baked light is made of: its big faces, its ornament, and where it has any its rock. */
export interface Own {
  stone: THREE.Material
  ornament: THREE.Material
  /** Made when the first face of it is. */
  rock: () => THREE.Material
}
type Finish = (material: string, flies?: THREE.Vector3) => THREE.Material
/** One pair of batches per prop, not one draw call per tree. */
class Batch {
  readonly meshes: THREE.InstancedMesh[] = []
  private next = 0
  constructor(
    scene: THREE.Object3D,
    assets: Assets,
    finish: Finish,
    shadow: (flies?: THREE.Vector3) => THREE.Material,
    name: string,
    count: number,
  ) {
    for (const { geometry, material } of assets.scenery.get(name) ?? []) {
      const bright = material === 'glow' || material === 'flame' || material === 'lava',
        mesh = new THREE.InstancedMesh(geometry, finish(material, geometry.userData.flies), count)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = !bright
      if (isCloth(material)) mesh.customDepthMaterial = shadow(geometry.userData.flies)
      mesh.matrixAutoUpdate = false
      // Nothing until it is put somewhere: one that has just landed is not to be reckoned or drawn before that.
      mesh.visible = false
      mesh.layers.set(4)
      if (material === 'flame') mesh.renderOrder = FIRE_ORDER
      // Something as big as a temple throws its shadow far off too.
      if (drawnAt(name.split('@')[0])[2] >= 25) mesh.layers.enable(3)
      this.meshes.push(mesh)
      scene.add(mesh)
    }
  }
  /** Takes it out of the picture for good. Its shapes stay: others may be drawn with them. */
  remove() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent()
      mesh.dispose()
    }
  }
  /** Makes it nothing but a shadow. */
  shade() {
    for (const mesh of this.meshes) {
      if (mesh.castShadow) mesh.layers.set(1)
      else mesh.layers.disableAll()
    }
  }
  /** Whether it throws a shadow, where it does at all. */
  casts(on: boolean) {
    for (const mesh of this.meshes) if (mesh.receiveShadow) mesh.castShadow = on
  }
  put(m: THREE.Matrix4) {
    for (const mesh of this.meshes) mesh.setMatrixAt(this.next, m)
    this.next++
  }
  flush() {
    for (const mesh of this.meshes) {
      mesh.count = this.next
      mesh.visible = this.next > 0
      if (mesh.visible) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, this.next * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    this.next = 0
  }
}

/** For a site with rooms: its boxes in the world. All stand turned by quarters, or the boxes are a little too big. */
interface Rooms {
  box?: THREE.Box3
  within?: THREE.Box3
  seen: THREE.Box3[]
}
/** How much farther than where it came near something must be to be far again, so that it never goes to and fro. */
const HOLD = 1.08
/** Meters from a landmark within which somebody has arrived there. From farther off its far model is all that anyone can tell. */
const CLOSE = 45

export class Coast {
  /** Fire and cloth, where there is any. */
  readonly materials: THREE.Material[] = []
  /**
   * The shadow of rooms, and seen from in them that of what is round them: the far model's. It lets the sun in through the same
   * openings, nobody can tell the two apart in there, and it is far less to draw.
   */
  private readonly shades = new Map<Place, Batch>()
  /** Whether rooms and what is round them are drawn in full only where they can be seen. For measuring. */
  thrifty = true
  /** Whether somebody has arrived at a landmark whose detailed model is still on its way. It is drawn as from afar until that comes. */
  lacking = false
  /** Each model in full and as from afar. One whose pack comes later has only the second until then. */
  private batches = new Map<Place, { full?: Batch; plain: Batch }>()
  /** The models whose detailed version has not come yet. */
  private readonly waits = new Set<Place>()
  /** The materials of the models that have baked light, and which of them each model is drawn with now, if any. */
  private readonly own: ReadonlyMap<string, Own>
  private readonly worn = new Map<Place, Own | undefined>()
  private sites: { site: Site; rooms: Rooms; near: boolean }[]
  private readonly make: (key: Place, lod: 0 | 1, into: THREE.Object3D) => Batch
  private readonly scene: THREE.Scene
  private told = 0
  constructor(
    scene: THREE.Scene,
    assets: Assets,
    nature: THREE.Material,
    glow: THREE.Material,
    lava: THREE.Material,
    sites: Site[],
    /** The materials of the models that have baked light. */
    own: ReadonlyMap<string, Own>,
  ) {
    let flame: THREE.Material | undefined
    // Cloth that hangs, and flags for each way that they fly.
    const cloths = new Map<string, THREE.Material>(),
      once = (key: string, make: () => THREE.Material) => cloths.get(key) ?? cloths.set(key, make()).get(key)!
    const keep = <T extends THREE.Material>(m: T) => {
        this.materials.push(m)
        return m
      },
      finish =
        (key: string): Finish =>
        (material, flies) => {
          if (material === 'glow') return glow
          if (material === 'lava') return lava
          if (material === 'flame') return (flame ??= keep(flameMaterial()))
          if (isCloth(material))
            return once(`cloth ${flies?.toArray()}`, () =>
              keep(
                inWind(
                  Object.assign(
                    plastic({
                      name: 'cloth',
                      detail: assets.plastic,
                      bakedColor: true,
                      roughness: 0.75,
                      specular: 0.25,
                    }),
                    { side: THREE.DoubleSide },
                  ),
                  false,
                  flies,
                ),
              ),
            )
          const o = own.get(key)
          if (!o) return nature
          return material === 'rock'
            ? once(`rock ${key}`, () => keep(o.rock()))
            : material === 'ornament'
              ? o.ornament
              : o.stone
        }
    this.sites = sites.map(site => {
      const { box, within } = roomsOf(site.key) ?? {},
        stands = new THREE.Matrix4().compose(
          _p.set(site.x, site.y, site.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), site.yaw),
          new THREE.Vector3().setScalar(site.scale),
        ),
        there = ([x0, x1, y0, y1, z0, z1]: Room) =>
          new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).applyMatrix4(stands)
      return {
        site,
        near: false,
        rooms: { box: box && there(box), within: within && there(within.box), seen: within?.seen.map(there) ?? [] },
      }
    })
    this.scene = scene
    this.own = own
    this.make = (key, lod, into) =>
      new Batch(
        into,
        assets,
        finish(key),
        flies => once(`shadow ${flies?.toArray()}`, () => blownShadow(flies)),
        `${key}@${lod}`,
        sites.filter(s => s.key === key).length,
      )
    for (const key of new Set(sites.map(s => s.key))) this.build(key, assets, scene)
  }
  /** Makes what one model is drawn with, out of what is here of it. */
  private build(key: Place, assets: Assets, into: THREE.Object3D) {
    const late = !assets.scenery.has(`${key}@0`) && [...packsOf([key])].some(p => assets.later.has(p)),
      both = { full: late ? undefined : this.make(key, 0, into), plain: this.make(key, 1, into) }
    this.batches.set(key, both)
    this.worn.set(key, this.own.get(key))
    if (late) this.waits.add(key)
    else this.waits.delete(key)
    const { box, within } = roomsOf(key) ?? {}
    if (!box && !within) return
    const shade = this.make(key, 1, into)
    shade.shade()
    this.shades.set(key, shade)
    if (box) for (const b of [both.full, both.plain]) b?.casts(false)
  }
  /**
   * A pack that was left for later is here, or its light, or both: what was waiting for either is made anew with what there is
   * now, in the same place in the picture. Everything else stays as it is.
   */
  landed(assets: Assets) {
    for (const [key, old] of [...this.batches]) {
      const come = this.waits.has(key) && assets.scenery.has(`${key}@0`),
        lit = this.own.get(key) !== this.worn.get(key)
      if (!come && !lit) continue
      const shade = this.shades.get(key),
        into = old.plain.meshes[0]?.parent ?? this.scene
      old.full?.remove()
      old.plain.remove()
      shade?.remove()
      this.build(key, assets, into)
    }
    // What was lacking may be here now. The next picture says whether anything still is: until then nobody is told so.
    this.lacking = false
  }
  /** The materials that were made since this was last asked: fire and cloth. */
  fresh() {
    const made = this.materials.slice(this.told)
    this.told = this.materials.length
    return made
  }
  update(time: number, eye: THREE.Vector3, frustum: THREE.Frustum, roofs: readonly Roof[]) {
    let lacking = false
    for (const it of this.sites) {
      const { site: s, rooms } = it,
        [near, far, radius] = drawnAt(s.key)
      bound.center.set(s.x, s.y, s.z)
      const distance = bound.center.distanceToSquared(eye)
      if (distance > far * far) continue
      bound.radius = radius * s.scale + 6
      if (distance > 65 * 65 && !frustum.intersectsSphere(bound)) continue
      const buoy = s.key === 'buoyRed' || s.key === 'buoyGreen'
      item.position.set(s.x, buoy ? waterHeight(s.x, s.z, time, roofs) : s.y, s.z)
      item.rotation.set(
        buoy ? Math.sin(s.z + time * 1.25) * 0.11 : 0,
        s.yaw,
        buoy ? 0.13 * Math.sin(time * 1.73 + s.x) : 0,
      )
      item.scale.setScalar(s.scale)
      item.updateMatrix()
      const { full, plain } = this.batches.get(s.key)!,
        away = rooms.box && this.thrifty ? rooms.box.distanceToPoint(eye) ** 2 : distance,
        reach = rooms.box && !this.thrifty ? 150 : near
      it.near = away < (it.near ? reach * HOLD : reach) ** 2
      const shade = this.shades.get(s.key),
        deep = this.thrifty && it.near && !!rooms.within?.containsPoint(eye),
        // Deep inside, nobody sees what the outside is like, unless they look out.
        unseen = deep && !rooms.seen.some(b => frustum.intersectsBox(b))
      ;((it.near && !unseen ? full : undefined) ?? plain).put(item.matrix)
      if (it.near && this.waits.has(s.key))
        lacking ||= (rooms.box ? rooms.box.distanceToPoint(eye) : Math.sqrt(distance) - radius * s.scale) < CLOSE
      if (rooms.within) full?.casts(!deep)
      if (rooms.box || (deep && !unseen)) shade?.put(item.matrix)
    }
    this.lacking = lacking
    for (const { full, plain } of this.batches.values()) {
      full?.flush()
      plain.flush()
    }
    for (const shade of this.shades.values()) shade.flush()
  }
}
