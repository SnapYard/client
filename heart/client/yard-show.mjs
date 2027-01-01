import { at } from '../sim/math.mjs'
import { MeshPhysicalMaterial } from 'three'
import { Animal } from './animal.mjs'
import { acting } from './yard-acting.mjs'
import { Freewheel } from './yard-wheel.mjs'
import { between, unpackPet } from '../sim/visitor.mjs'

// Native Green Isle uses brighter sunlight and cascaded shadows. Register
// the finishes once with the stage and share them across body swaps.
const ivory = new MeshPhysicalMaterial({
  color: 0xd3dfe1,
  roughness: 0.39,
  metalness: 0.059,
  clearcoat: 0.29,
  clearcoatRoughness: 0.32,
})
const gloss = new MeshPhysicalMaterial({
  color: 0xf2f5f9,
  roughness: 0.28,
  metalness: 0.085,
  clearcoat: 0.32,
})
const joints = new MeshPhysicalMaterial({ color: 0xeef7f9, roughness: 0.33, metalness: 0.21 })
export const finishes = [ivory, gloss, joints]
export function sunlight(draw) {
  draw.mesh.mesh.material = ivory
  draw.detail.mesh.material = gloss
  draw.discs.mesh.material = joints
  if (draw.vanes) draw.vanes.mesh.material = gloss
  // Two clear, forward eyes next to an overhanging snout leave space
  // for a pair of flexible ear tabs. Never cover another attachment.
  const { eyes, jaw } = draw.a
  const pair =
    eyes.length === 2 &&
    !draw.dragon &&
    jaw &&
    jaw.x === 0 &&
    !jaw.r &&
    eyes.every(e => Math.abs(e.x) === 1 && e.y === jaw.y + 1 && e.z === jaw.z + 1 && !e.r) &&
    !draw.info.design.cells.some(c => c.z === jaw.z + 1 && (c.y > jaw.y + 1 || Math.abs(c.x) > 1))
  if (pair) {
    draw.pup = true
    for (const row of draw.rows) {
      const { b } = row
      if (b.z === jaw.z + 1 && b.x) row.color = 0xffbd57
      else if (b.z === jaw.z + 1 && b.y === 1) row.color = 0x0e9c9c
      else if (b.z === -1 && b.y === 1) row.color = 0xe5693f
      else if (b.z > 1) row.color = b.z === draw.tail.z / draw.a.u + draw.tail.links.length - 0.5 ? 0xffb32e : 0x169ca3
      else if (b.x) row.color = 0x19a4aa
    }
  }
  return draw
}
// A scratch follows the eye brick on the moving head. Resolve it
// in the drawing, so the host and guest use their own interpolated pose.
function handTarget(draw, s) {
  if (!s.touch) return
  if (s.touch < 0) return { t: s.touch, at: s.p }
  const { a } = draw
  const eye = draw.pup ? a.eyes.find(b => b.x === -1) : a.eye
  const row = draw.rows.find(r => r.b === (eye || a.jaw))
  const p = row?.p || { x: 0, y: 0, z: 0 },
    rig = row?.rig
  const h = p.y + a.u * (draw.dragon ? -0.025 : 0.61)
  const o = rig ? at(rig.p, rig.q, p.x, h, p.z) : { x: p.x, y: h, z: p.z }
  return { t: s.touch, at: at(s.p, s.q, o.x, o.y, o.z) }
}
export function animate(draw, sample, t, player, camera, heart, riding = false) {
  draw.group.visible = true
  draw.shade.mesh.visible = false
  if (heart > 0 || draw.love) {
    sample.praise = heart > 0 ? 1.26 - heart * 1.28 : 1.26
    sample.heartAngle = Math.atan2(camera.x - sample.p.x, camera.z - sample.p.z)
  }
  acting(sample)
  draw.sync(sample, t, 'home', player)
  draw.reach = handTarget(draw, sample)
  if (riding || sample.mood === 'dancing') return
  // Hide the model only between the builder and the chase camera.
  const dx = camera.x - player.x,
    dz = camera.z - player.z,
    vx = sample.p.x - player.x,
    vz = sample.p.z - player.z
  const along = (dx * vx + dz * vz) / (dx * dx + dz * dz + 0.001)
  if (along > 0.2 && along < 1.24) {
    const side = Math.abs(dx * vz - dz * vx) / (Math.hypot(dx, dz) + 0.01)
    const h = player.y + 1.2 + (camera.y - player.y - 1.2) * along
    if (side < draw.a.width * 0.5 + 0.12 && Math.abs(sample.p.y - h) < draw.a.height * 0.6 + 0.21)
      draw.group.visible = false
  }
}

export class Watching {
  constructor(scene, chirp) {
    this.scene = scene
    this.chirp = chirp
    this.wheel = new Freewheel(scene)
    this.rows = new WeakMap()
    this.voice = 0
  }
  get reach() {
    return this.draw?.group.visible ? this.draw.reach : undefined
  }
  read(row) {
    if (!row || row.length < 2) return null
    if (!this.rows.has(row)) this.rows.set(row, unpackPet(row))
    return this.rows.get(row)
  }
  paint(t, player, camera, seen, frame) {
    const a = this.read(frame?.[0]),
      b = this.read(frame?.[1])
    if (seen && seen !== this.seen) {
      this.seen = seen
      const photo = this.read(seen)
      if (photo?.info) this.next = photo
    }
    if (!a) {
      if (this.draw) {
        this.draw.group.visible = false
        if (this.draw.love) this.draw.love.visible = false
      }
      this.wheel.sync(null)
      return false
    }
    if (a.rev !== this.rev) {
      const poster = a.info ? a : this.next
      if (!poster?.info || poster.rev !== a.rev) return false
      this.draw?.dispose()
      this.draw = sunlight(new Animal(this.scene, poster.info))
      this.rev = a.rev
      this.voice = a.vocal
    }
    const pose = between(a, b, frame[2]),
      s = pose.pet
    if (this.voice !== pose.vocal) {
      if (pose.vocal === pose.event && s.age < 0.44) this.chirp(this.draw.seed, this.draw.a.mass, s.mood)
      this.voice = pose.vocal
    }
    this.wheel.sync(s.wheel)
    animate(this.draw, { ...s }, t, player, camera, pose.heart, pose.rider)
    return pose.rider
  }
  dispose() {
    this.draw?.dispose()
    this.wheel.dispose()
  }
}
