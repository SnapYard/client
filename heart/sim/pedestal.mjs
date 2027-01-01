// The turntable that holds up a body which cannot stand on its own: the bare Heart, and whatever is on the workbench.
// The workbench, the room and the physics all take its measures from here. Up from the floor, in meters.
import { xyz, wingAxis } from './parts.mjs'

/** How far its foot is below its plate, and how far its rim is from the middle, as it is modeled by tools/ruins/dais.mjs. */
const FOOT = 0.555,
  RIM = 2.1
/** Studs around the Heart that the workbench shows at least. */
export const close = 4.35

/** The corners of the room that a body takes up, with its legs and wings at full length. */
export function silhouette({ cells }, u) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  const reach = (...p) => {
    for (const [i, v] of p.entries()) {
      low[i] = Math.min(low[i], (v - 0.56) * u)
      high[i] = Math.max(high[i], (v + 0.56) * u)
    }
  }
  for (const b of cells) {
    reach(b.x, b.y, b.z)
    if (b.kind === 'leg') reach(b.x, b.y + 0.5 - b.n, b.z)
    if (b.kind === 'wing') {
      const axis = wingAxis(b)
      reach(b.x + axis.x * b.n, b.y, b.z + axis.z * b.n)
    }
  }
  return { low, high, span: Math.hypot(...high.map((v, i) => v - low[i])) }
}
/** How large it is under this body, at its true size. `drop`, `scale` and `wide` are in studs of the body, all else in meters. */
export function measure({ legs, u }, design, near = close) {
  const range = Math.max(silhouette(design, u).span * 1.64, u * near)
  const low = design.cells.filter(c => c.kind !== 'leg').map(c => 0.5 - c.y)
  const drop = Math.max(0.715, ...legs.map(b => b.n - b.y - 0.5), ...low) + 0.044
  const pad = Math.max(0.51, Math.min((range / u) * 0.123, 2.73))
  const feet = Math.max(0, ...legs.map(l => Math.hypot(l.x, l.z)))
  const scale = Math.min(pad * 1.31, Math.max(pad, (feet + 0.57) / 2.09))
  // Feet that are far apart get a broader plate that is no thicker.
  const wide = Math.max(scale, (feet + 0.57) / 2.09)
  const base = FOOT * scale * u
  return { range, drop, scale, wide, base, radius: RIM * wide * u, rise: base + drop * u }
}
/**
 * How large the room shows a small one: at most this many times its size, this wide at the rim, and its body this high.
 * At four times the Heart would fill the whole mouth of the drain behind it.
 */
const MOST = 3,
  WIDE = 0.95,
  HIGH = 1.25
/**
 * How many times larger than it is the room shows a body along with the pedestal under it, so that nobody overlooks it.
 * That is only for the eye and for who walks up to it: the body itself keeps its size, and a large one is shown as it is.
 */
export function showing(a, design) {
  const { low, high } = silhouette(design, a.u)
  return Math.max(1, Math.min(MOST, WIDE / (2 * measure(a, design).radius), HIGH / (high[1] - low[1])))
}
export const upheld = ({ sleep, a }) => !!sleep || !a.legs.length
/** Meters that nobody can be over the plate or under it. It goes this far down too, so that who stood there is pushed out to the side. */
const TALL = 6
/** Meters around the rim that are kept free as well: a boot goes that far ahead of whoever is in it. */
const TOES = 0.18
/** Half the height of a person without the round ends, how far they are around, and some air between them and what is kept free. */
const TORSO = 0.54,
  GIRTH = 0.33,
  AIR = 0.05
/** Whoever stands where a pedestal comes up is set down beside it: straight out, or else as little to the side as it takes. */
function stepAside({ R, rb, world }, { body }, floor, kept) {
  const c = rb.translation(),
    p = body.translation(),
    away = kept + GIRTH + AIR
  if (Math.hypot(p.x - c.x, p.z - c.z) >= away || Math.abs(p.y - floor) > TALL) return
  const capsule = new R.Capsule(TORSO, GIRTH),
    level = { x: 0, y: 0, z: 0, w: 1 },
    ray = new R.Ray(p, xyz(0, -1, 0)),
    from = Math.atan2(p.x - c.x, p.z - c.z),
    solid = R.QueryFilterFlags.EXCLUDE_DYNAMIC
  const at = angle => xyz(c.x + Math.sin(angle) * away, floor + TORSO + GIRTH + 0.02, c.z + Math.cos(angle) * away)
  const free = spot => {
    for (let i = 0; i < rb.numColliders(); i++) if (rb.collider(i).intersectsShape(capsule, spot, level)) return false
    ray.origin = spot
    return !world.intersectionWithShape(spot, level, capsule, solid) && !!world.castRay(ray, 1.2, true, solid)
  }
  for (let i = 0; i < 24; i++) {
    const spot = at(from + (((i + 1) >> 1) * (i % 2 ? 1 : -1) * Math.PI) / 12)
    if (!free(spot)) continue
    body.setTranslation(spot, true)
    body.setLinvel(xyz(0, 0, 0), true)
    return
  }
}
/** Puts a body that needs it up there, where it stays. Nobody walks through the plate as it is shown, or climbs on it. */
export function uphold(an, floor, people = []) {
  if (!upheld(an)) return
  const { R, rb, world } = an,
    { radius, rise } = measure(an.a, an.design),
    kept = radius * showing(an.a, an.design) + TOES,
    p = rb.translation()
  if (an.plate) world.removeCollider(an.plate, true)
  an.plate = null
  // Held fast, and still no floor: boots look for their next step past whatever can move.
  rb.setBodyType(R.RigidBodyType.Dynamic, true)
  rb.lockTranslations(true, true)
  rb.lockRotations(true, true)
  rb.setTranslation(xyz(p.x, floor + rise, p.z), true)
  world.propagateModifiedBodyPositionsToColliders()
  for (const walker of people) stepAside(an, walker, floor, kept)
  an.plate = world.createCollider(
    R.ColliderDesc.cylinder(TALL, kept)
      .setTranslation(0, -rise, 0)
      .setFriction(0)
      .setMass(0)
      // Friends walk through a body, and stop at this all the same.
      .setCollisionGroups(0x000affff),
    rb,
  )
}
