// Wings have no weight of their own against a person, so Pip has to mind them. Here is how much floor a resting body
// takes, where a friend can stand beside it, and when to draw the wings in.
import { clamp, ease } from './parts.mjs'
import { dt } from './course.mjs'
import { angles } from './math.mjs'

/** From the axis of a person to the outside of the coat, with a hand's width to spare. */
const person = 0.56
/** How far a body reaches to either side with its wings drawn in. */
export function sideReach(design) {
  const studs = design.cells.map(b => Math.abs(b.x) + (b.kind === 'wing' ? 1.45 + b.n * 0.06 : 0.75))
  return Math.max(...studs) * design.unit
}
/** How far to the side a friend stands. Close for most bodies, farther for a broad one. */
export const besides = (design, least) => Math.max(least, sideReach(design) + person)
/** How far from the middle of a body to stop in front of a person, so that the nose does not touch. */
export const noseRoom = design => Math.max(...design.cells.map(b => 0.75 - b.z)) * design.unit + person

/** True if a wing at rest would touch, or soon touch, someone standing at p. */
export function wingNear(a, pet, yaw, p) {
  const dx = p.x - pet.x,
    dz = p.z - pet.z
  if (Math.abs(p.y - pet.y) > a.height + 1.9) return false
  const x = dx * Math.cos(yaw) - dz * Math.sin(yaw),
    z = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  const spare = person + 0.45
  return a.wings.some(b => {
    const side = Math.sign(b.x) * x
    return (
      side > 0 &&
      side < (Math.abs(b.x) + 1 + b.n * 0.46) * a.u + spare &&
      z > (b.z - 0.5) * a.u &&
      z < (b.z + 1 + b.n * 0.66) * a.u + spare
    )
  })
}
/** Draw the wings in while someone is beside them, and let them rest again afterwards. */
export function makeRoom(pet, people) {
  if (!pet.a.wings.length) return
  const p = pet.rb.translation()
  const yaw = angles(pet.rb.rotation()).yaw
  const near = pet.fold > 0.9 && people.some(o => wingNear(pet.a, p, yaw, o))
  pet.tuck = clamp((pet.tuck || 0) + (near ? 2.6 : -1.1) * dt, 0, 1)
}
/** 0 is spread, 1 at rest, 2 drawn in. */
export const wingFold = pet => pet.fold + ease(0, 1, pet.tuck || 0) * ease(0.9, 0.99, pet.fold)
