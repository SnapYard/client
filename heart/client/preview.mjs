// The island workbench and the Green Isle Heart tool use the same camera,
// renderer, piece picking, joint geometry, sleeping rig and diagnostic marks.
import * as T from 'three'
import { FittingStage } from './dais.mjs'
import { Animal } from './animal.mjs'
import { Batch, flat, ghost, release, vector } from './mesh.mjs'
import { xyz, wingAxis, forward } from '../sim/parts.mjs'
import { rotation } from '../sim/math.mjs'
import { close, measure, silhouette } from '../sim/pedestal.mjs'

const offset = new T.Vector3()
export function orbit(camera, target, angle, pitch, distance) {
  offset.set(Math.sin(angle) * Math.cos(pitch), -Math.sin(pitch), Math.cos(angle) * Math.cos(pitch))
  camera.position.copy(target).addScaledVector(offset, distance)
  camera.lookAt(target)
}
export function light(scene) {
  scene.background = new T.Color(0xdbe4e7)
  const key = new T.DirectionalLight(0xfff1db, 2.39)
  const rim = new T.DirectionalLight(0xe5fbff, 0.94)
  rim.position.set(-6, 4, 7)
  key.position.set(8, 16, -7)
  scene.add(new T.HemisphereLight(0xf1f6ff, 0xa7b7c4, 1.79), key, key.target, rim)
  return key
}

export class Preview {
  constructor(view, who, id) {
    this.v = view
    this.id = id
    this.who = who
    this.scene = new T.Scene()
    light(this.scene)
    this.scene.background = new T.Color(view.info?.expedition ? 0x163745 : 0xc1ccd0)
    if (view.info?.expedition) this.faceFront()
    else {
      this.yaw = 2.46
      this.pitch = -0.21
    }
    this.zoom = 1
    this.ray = new T.Raycaster()
    this.pointer = new T.Vector2()
    this.frame = view.frame || document.getElementById('preview')
    if (view.info?.expedition) {
      this.dais = new FittingStage(view, this.scene)
      this.outline = new Batch(this.scene, 16, undefined, undefined, true)
      this.fault = new Batch(this.scene, 32 * 12, undefined, flat, true)
      this.fault.finish()
      this.shimmer = new Batch(this.scene, 3, undefined, ghost, true)
      this.showDrop(null)
    }
  }
  // Faces point down local -Z. A little elevation leaves the top stud
  // available without making the player guess which way the Jaw will face.
  faceFront() {
    this.yaw = Math.PI
    this.pitch = -0.47
  }
  get bearing() {
    return ['Back', 'Right', 'Front', 'Left'][((Math.round((this.yaw * 2) / Math.PI) % 4) + 4) % 4]
  }
  // Small amber corners stay on the culprit as the trainer orbits.
  // Separate from the picking proxies and from the next-placement ghost.
  markParts(cells, lower = null) {
    if (!this.fault) return
    const u = this.model.a.u
    const line = (b, x, y, z, w, h, d, color) =>
      this.fault.add((b.x + x) * u, (b.y + y) * u, (b.z + z) * u, w * u, h * u, d * u, color)
    for (const b of cells) {
      const gold = 0xffb34b,
        edge = 0.045,
        reach = 0.235
      const mid = b.kind === 'leg' ? 0.16 : 0
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          for (const z of [-1, 1]) {
            const h = mid + y * (mid ? 0.42 : 0.575)
            line(b, x * 0.44, h, z * 0.545, reach, edge, edge, gold)
            line(b, x * 0.545, h - y * 0.105, z * 0.545, edge, reach, edge, gold)
            line(b, x * 0.545, h, z * 0.44, edge, edge, reach, gold)
          }
      if (b.kind !== 'eye' && b.kind !== 'jaw') continue
      const f = forward(b)
      for (const direction of [-1, 1]) {
        const point = (along, side) =>
          vector(xyz((b.x + f.x * along - f.z * side) * u, (b.y + 0.614) * u, (b.z + f.z * along + f.x * side) * u))
        this.fault.bar(point(0.765, direction * 0.22), point(1.014, 0), 0.062 * u, 0.062 * u, gold)
      }
    }
    if (lower) {
      // A mint wireframe shows the full, unoccupied stud being offered.
      const tint = 0x57fadc
      for (const a of [-0.46, 0.46])
        for (const b of [-0.46, 0.46]) {
          line(lower, 0, a, b, 0.99, 0.047, 0.047, tint)
          line(lower, a, 0, b, 0.047, 0.99, 0.047, tint)
          line(lower, a, b, 0, 0.047, 0.047, 0.99, tint)
        }
      const at = (dx, dy) => vector(xyz((lower.x + dx) * u, (lower.y + dy) * u, (lower.z - 0.54) * u))
      this.fault.bar(at(0, 0.27), at(0, -0.21), 0.066 * u, 0.066 * u, tint)
      for (const sign of [-1, 1]) this.fault.bar(at(sign * 0.2, -0.044), at(0, -0.26), 0.068 * u, 0.068 * u, tint)
    }
    this.fault.finish()
  }
  showDrop(at, tool, n, flash = false, high = false, design = this.design) {
    if (!this.outline) return
    this.flashEnd = 0
    if (at) {
      const [x, y, z] = at,
        u = this.model.a.u
      const hue = high || tool === 'erase' ? 0xff866a : flash ? 0xffbc4c : 0x63edd1
      const edge = flash ? 0.047 : 0.033
      const part = design.cells.find(c => c.x === x && c.y === y && c.z === z)
      const v = part?.kind === 'wing' ? wingAxis(part) : { x: 0, z: 0 }
      const extension = part?.kind === 'wing' ? part.n - 0.05 : 0
      const h = part?.kind === 'leg' ? part.n : 1,
        w = 1 + Math.abs(v.x) * extension,
        d = 1 + Math.abs(v.z) * extension
      const oy = y + (1 - h) / 2,
        ox = x + (v.x * extension) / 2,
        oz = z + (v.z * extension) / 2
      this.shimmer.add(u * ox, u * oy, u * oz, u * w, u * h, u * d, hue)
      for (const a of [-0.505, 0.505])
        for (const b of [-0.505, 0.505]) {
          this.outline.add(ox * u, (oy + a * h) * u, (oz + b * d) * u, u * w, edge * u, edge * u, hue)
          this.outline.add((ox + a * w) * u, oy * u, (oz + b * d) * u, edge * u, h * u, edge * u, hue)
          this.outline.add((ox + a * w) * u, (oy + b * h) * u, oz * u, edge * u, edge * u, u * d, hue)
        }
    }
    this.outline.finish()
    this.shimmer.finish()
  }
  flashAt(at, tool, n) {
    this.showDrop(at, tool, n, true)
    this.flashEnd = performance.now() + 191
  }
  use(d, refit) {
    this.showDrop(null)
    if (this.model) {
      this.model.dispose()
      this.proxy.dispose()
    }
    this.model = new Animal(this.scene, {
      design: d,
      id: this.id,
      who: this.who,
      inStep: this.v.info?.people?.find(p => p.id === this.id)?.inStep,
    })
    if (this.v.info?.expedition) this.model.indexPieces()
    this.proxy = new Batch(this.scene, d.cells.length)
    const { u } = this.model.a
    for (const c of d.cells) this.proxy.add(c.x * u, c.y * u, c.z * u, u, u, u, 0xffffff)
    this.proxy.finish()
    this.proxy.mesh.visible = false
    this.design = d
    const { low, high, span } = silhouette(d, u)
    this.focus = new T.Vector3(...low).add(new T.Vector3(...high)).multiplyScalar(0.5)
    if (refit) {
      this.range = 1.69 * Math.max(span, u * 3.3)
      this.zoom = 1
    }
    this.range = Math.max(this.range, span * 0.81)
    if (this.dais) {
      const size = measure(this.model.a, d, this.v.info.green ? 5.45 : close)
      this.range = size.range
      this.focus.y -= u * 0.16
      this.dais.fit(this.model.a, d, size)
    }
  }
  hit(x, y, pickPiece = false) {
    const v = this.v,
      r = v.canvas.getBoundingClientRect()
    this.pointer.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2)
    this.ray.setFromCamera(this.pointer, v.camera)
    if (pickPiece && this.model.pickable) {
      const hit = this.ray.intersectObjects(
        this.model.pickable.map(b => b.mesh),
        false,
      )[0]
      const cell = hit?.object.userData.cells?.[hit.instanceId]
      if (cell) return { cell, index: this.design.cells.indexOf(cell), normal: [0, 0, 0] }
    }
    const match = this.ray.intersectObject(this.proxy.mesh, false)[0]
    if (!match) return null
    const index = match.instanceId,
      cell = this.design.cells[index]
    const normal = match.face.normal.toArray().map(Math.round)
    return { index, cell, normal }
  }
  draw(t) {
    if (this.v.needsSize) this.v.resize()
    this.v.pedestals?.meanwhile(this.v.world.deck, this.id)
    if (this.flashEnd && performance.now() > this.flashEnd) this.showDrop(null)
    const v = this.v,
      r = v.renderer,
      cam = v.camera
    this.model.sync(
      { p: xyz(0, 0, 0), q: rotation(), feet: [], sleep: true, flap: 0, wingPower: 0, look: 0, jaw: 0 },
      t,
      'yard',
      null,
    )
    this.model.shade.mesh.visible = false
    const rect = this.frame.getBoundingClientRect()
    this.dais?.sync(t, this.pitch, rect)
    const x = rect.left,
      y = rect.top,
      w = rect.width,
      h = rect.height
    cam.fov = 40
    cam.near = 0.009
    cam.far = 160
    cam.setViewOffset(w, h, -x, -y, v.w, v.h)
    v.shift = NaN
    orbit(cam, this.focus, this.yaw, this.pitch, this.range * this.zoom * Math.max(1, h / w))
    r.info.reset()
    r.render(this.scene, cam)
  }
  dispose() {
    release(this.scene)
    this.v.camera.aspect = this.v.w / this.v.h
    this.v.camera.clearViewOffset()
    this.v.reset()
  }
}
