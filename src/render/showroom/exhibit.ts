import * as THREE from 'three'
import { def } from '../../core/catalog.ts'
import { Plan, type Kit } from '../../core/kit.ts'
import { alignKit, roomFor } from '../../core/showroom.ts'
import type { Assets } from '../assets.ts'
import { BrickworkKit } from '../brickwork.ts'
import { isTinted, TINTS, WHITE, type MaterialSet } from '../parts/finishes.ts'
import { gather } from '../parts/ghosts.ts'
import { showroomSet } from './room.ts'

const axis = new THREE.Vector3(0, 1, 0)

/** Persistent scene, lights, shadow map and cached rooms for one showroom session. */
export class ShowroomStage {
  readonly scene = new THREE.Scene()
  readonly shadowGeo = new THREE.PlaneGeometry(1, 1)
  readonly shadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec2 st; void main(){gl_FragColor=vec4(.008,.017,.033,.78*(1.-smoothstep(.11,.5,length(st-.5))));}',
  })
  private readonly kit = new BrickworkKit()
  private readonly rooms: (THREE.Group | null)[] = [null, null, null, null]
  private readonly bg = new THREE.Color(0xb5ddfe)
  private readonly fog = new THREE.FogExp2(0xa0c8e8, 0)
  private readonly key: THREE.DirectionalLight
  private readonly rim: THREE.DirectionalLight
  private shown = -1

  constructor(environment: THREE.Texture) {
    const s = this.scene
    s.environment = environment
    s.environmentIntensity = 0.35
    s.background = this.bg
    // Keep FogExp2 attached with density 0 indoors so switching rooms never recompiles materials.
    s.fog = this.fog
    s.add(new THREE.HemisphereLight(0xd4edff, 0x93704d, 0.25))
    this.key = new THREE.DirectionalLight(0xfff3de, 2.65)
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(1536)
    this.key.shadow.bias = -0.00022
    this.key.shadow.radius = 2
    s.add(this.key)
    this.rim = new THREE.DirectionalLight(0xa3d9ff, 1.95)
    this.rim.position.set(0.86, 0.88, 1.18)
    s.add(this.rim)
    const fill = new THREE.DirectionalLight(0xe2efff, 0.8)
    fill.position.set(1.2, 0.28, -0.9)
    s.add(fill)
  }

  dress(room: number, r: number) {
    const size = r / 3,
      outside = room === 3
    if (this.shown >= 0 && this.shown !== room) this.rooms[this.shown]!.visible = false
    let set = this.rooms[room]
    if (!set) {
      set = this.rooms[room] = showroomSet(room, this.kit)
      this.scene.add(set)
    }
    set.visible = true
    set.scale.setScalar(size)
    this.shown = room
    this.bg.setHex(outside ? 0xfde3ba : 0xb5ddfe)
    this.fog.density = room >= 2 ? 0.003 / size : 0
    this.key.color.setHex(outside ? 0xffe2b0 : 0xfff3de)
    this.key.intensity = outside ? 3.1 : 2.65
    this.key.position.set(-0.8, 1.6, -0.9).multiplyScalar(r * 2)
    this.key.shadow.normalBias = 0.004 * r
    Object.assign(this.key.shadow.camera, {
      left: -1.65 * r,
      right: 1.65 * r,
      top: 2 * r,
      bottom: -1.5 * r,
      near: 0.02,
      far: 10 * r,
    })
    this.key.shadow.camera.updateProjectionMatrix()
    this.rim.color.setHex(room === 2 ? 0xfff2ca : 0xa3d9ff)
  }

  dispose() {
    this.key.shadow.dispose()
    for (const set of this.rooms)
      set?.traverse(o => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
      })
    this.kit.dispose()
    this.shadowGeo.dispose()
    this.shadowMat.dispose()
    this.scene.clear()
  }
}

/** The exhibit borrows the island's molds and paint, and lives on the studio's shared stage. */
export class Exhibit {
  readonly room: number
  readonly scene: THREE.Scene
  readonly model = new THREE.Group()
  readonly points: THREE.Vector3[] = []
  readonly size = new THREE.Vector3()
  readonly pivot = new THREE.Vector3()
  readonly detail: THREE.Vector3
  readonly kit: Kit
  readonly body: THREE.Vector3
  private readonly meshes: THREE.InstancedMesh[] = []
  constructor(assets: Assets, stage: ShowroomStage, set: MaterialSet, kit: Kit) {
    this.kit = kit
    this.scene = stage.scene
    const turns = alignKit(kit, 0),
      plan = new Plan(kit, turns)
    this.room = roomFor(plan)
    const bounds = new THREE.Box3(),
      pieces = new THREE.Group(),
      q = new THREE.Quaternion().setFromAxisAngle(axis, (turns * Math.PI) / 2)
    const frame = new THREE.Matrix4().makeRotationFromQuaternion(q)
    for (const g of gather(assets, { parts: kit.parts.filter(p => !def(p.def).jack), edges: kit.edges }, 0)) {
      const mesh = new THREE.InstancedMesh(g.geometry, set[g.material] ?? set.plastic, g.at.length)
      if (!g.geometry.boundingBox) g.geometry.computeBoundingBox()
      mesh.castShadow = !mesh.material.transparent
      mesh.receiveShadow = true
      g.at.forEach((pose, i) => {
        const at = pose.clone().premultiply(frame)
        mesh.setMatrixAt(i, at)
        mesh.setColorAt(
          i,
          isTinted(g.material) ? TINTS[g.colors[i]] : g.material === 'glow' || g.material === 'field' ? g.light : WHITE,
        )
        const box = g.geometry.boundingBox!
        // Fit against each mold. A wing tip doesn't need the empty space above the tail.
        for (let mask = 0; mask < 8; mask++) {
          const p = new THREE.Vector3(
            (mask & 1 ? box.max : box.min).x,
            (mask & 2 ? box.max : box.min).y,
            (mask & 4 ? box.max : box.min).z,
          ).applyMatrix4(at)
          this.points.push(p)
          bounds.expandByPoint(p)
        }
      })
      pieces.add(mesh)
      this.meshes.push(mesh)
    }
    if (bounds.isEmpty()) throw new Error('There are no pieces to display')
    bounds.getSize(this.size)
    const center = bounds.getCenter(new THREE.Vector3())
    this.pivot.set(0, this.size.y / 2, 0)
    const offset = this.pivot.clone().sub(center)
    pieces.position.copy(offset)
    this.points.forEach(p => p.add(offset))
    const { x: w, y: h, z: d } = this.size
    const wheel = plan.parts.filter(p => def(p.def).wheel).sort((a, b) => a.pos.x + a.pos.z - b.pos.x - b.pos.z)[0]
    const detail = wheel ?? plan.parts.find(p => def(p.def).engine || def(p.def).axle)
    this.detail = detail ? detail.pos.clone().add(offset) : new THREE.Vector3(-w * 0.19, h * 0.45, -d * 0.18)
    this.body = new THREE.Vector3(0, h * 0.55, -d * 0.21)
    const contact = new THREE.Mesh(stage.shadowGeo, stage.shadowMat)
    contact.position.y = 0.003
    contact.rotation.x = -Math.PI / 2
    contact.scale.set(w * 1.33, d * 1.33, 1)
    this.model.add(pieces, contact)
    this.scene.add(this.model)
    const radius = Math.max(0.6, Math.hypot(w, d) * 0.59, h * 0.75)
    stage.dress(this.room, radius)
  }

  dispose() {
    this.scene.remove(this.model)
    for (const m of this.meshes) m.dispose()
    this.meshes.length = 0
  }
}
