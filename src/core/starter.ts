import { Quaternion, Vector3 } from 'three'
import type { Part } from './build.ts'
import { boundsOf, colorIndex, def } from './catalog.ts'
import type { Sim } from './sim.ts'
import type { Island } from './island.ts'
import { PLATE, STUD } from './units.ts'

type Yard = Pick<Sim, 'build' | 'terrain'>
const Y = new Vector3(0, 1, 0)
/** Places parts by stud and plate relative to a corner, the way a player would. Gives nothing for one that has nothing to hold on to there. */
export function layer(sim: Yard, x: number, z: number, y = sim.terrain.heightAt(x, z)) {
  const ox = Math.round(x / STUD) * STUD,
    oz = Math.round(z / STUD) * STUD
  return (id: string, color: string, sx: number, py: number, sz: number, heading = 0): Part | null =>
    sim.build.place(
      id,
      colorIndex(color),
      {
        pos: new Vector3(ox + sx * STUD, y + py * PLATE, oz + sz * STUD),
        quat: new Quaternion().setFromAxisAngle(Y, (heading * Math.PI) / 4),
      },
      null,
      def(id).jack ? 'ground' : null,
      false,
    )
}
/** The same for lists of our own, where each piece has to hold: one that does not is a mistake in the list. */
export function placer(...at: Parameters<typeof layer>) {
  const put = layer(...at)
  return (id: string, color: string, sx: number, py: number, sz: number, heading = 0): Part => {
    const part = put(id, color, sx, py, sz, heading)
    if (!part) throw new Error(`${id} has nothing to hold on to at ${sx}, ${py}, ${sz}`)
    return part
  }
}
/** Fits a wheel to each end of an axle. */
export function fitWheels(sim: Yard, axle: Part, id: string, color: string) {
  const link = axle.links[0]
  return axle.def.connectors
    .filter(c => c.type === 'pin')
    .map(c => {
      const quat = link.quat.clone()
      if (c.dir.x < 0) quat.multiply(new Quaternion().setFromAxisAngle(Y, Math.PI))
      return sim.build.place(
        id,
        colorIndex(color),
        { pos: c.pos.clone().applyQuaternion(link.quat).add(link.pos), quat },
        sim.build.onGrid(link.group) ? null : link.group,
        null,
        false,
      )!
    })
}

/** A small roadster, left on its jack for the player to finish or drop. */
export function buildRoadster(
  sim: Yard,
  x: number,
  z: number,
  o: { wheel?: string; axle?: string; engine?: string; paint?: string } = {},
) {
  const { wheel = 'wheel-road', axle = 'axle-sprung', engine = 'engine-small', paint = 'Red' } = o
  const put = placer(sim, x, z),
    h = def('jack').h
  const jack = put('jack', 'Yellow', 0, 0, 0)
  put('plate-4x12', 'Dark Gray', 0, h, 0, 2)
  const front = put(`${axle}-steer`, 'Dark Gray', 0, h - 1, -4),
    rear = put(axle, 'Dark Gray', 0, h - 1, 4)
  const wheels = [...fitWheels(sim, front, wheel, 'Light Gray'), ...fitWheels(sim, rear, wheel, 'Light Gray')]
  const b = h + 1
  put('rally-bumper', paint, 0, h - 1, -6)
  put('rally-hood', paint, 0, b, -4.5)
  for (const s of [-1, 1]) {
    put('rally-fog', 'Orange', 1.5 * s, h, -6.5)
    put('lamp-head', 'White', 1.5 * s, b, -5.5)
    for (const at of [-4, 4]) put('rally-fender', paint, 2.5 * s, b, at, s > 0 ? 0 : 4)
    put(s < 0 ? 'rally-door-left' : 'rally-door-right', paint, 2 * s, b, 0.5)
    put('lamp-tail', 'Black', 1.5 * s, b, 5.5, 4)
    put('brick-1x1', 'Black', 1.5 * s, b + 3, 5.5)
  }
  put('brick-1x4', 'Black', 0, b, -2.5)
  put('rally-screen', paint, 0, b, -1)
  const seat = put('seat', 'Black', 0, b, 2)
  put('rally-bar', 'Black', 0, b + 4, 3.5)
  const motor = put(engine, 'Light Gray', 0, b, 5)
  put('rally-wing', paint, 0, b + 6, 5)
  put('plate-2x4', 'White', 0, b + 7, 5)
  return { jack, seat, wheels, front, rear, motor }
}

/** Amber Reach's car: an open buggy with a roll cage, a light bar and fuel cans on the back. */
export function buildBuggy(sim: Yard, x: number, z: number) {
  const put = placer(sim, x, z),
    h = def('jack').h,
    b = h + 1,
    top = b + def('roll-cage').h
  const jack = put('jack', 'Orange', 0, 0, 0)
  put('plate-4x12', 'Brown', 0, h, 0, 2)
  const front = put('axle-sprung-steer', 'Dark Gray', 0, h - 1, -4),
    rear = put('axle-sprung', 'Dark Gray', 0, h - 1, 4)
  const wheels = [
    ...fitWheels(sim, front, 'wheel-offroad', 'Orange'),
    ...fitWheels(sim, rear, 'wheel-offroad', 'Orange'),
  ]
  put('rally-bumper', 'Orange', 0, h - 1, -6)
  put('rally-bumper', 'Orange', 0, h - 1, 6, 4)
  put('dune-hood', 'Orange', 0, b, -4.5)
  for (const s of [-1.5, 1.5]) {
    put('rally-fog', 'Yellow', s, h, -6.5)
    put('lamp-head', 'Teal', s, b, -5.5)
    put('rally-fender', 'Teal', Math.sign(s) * 2.5, b, -4, s > 0 ? 0 : 4)
    put('tile-1x2', 'Orange', s, b + 4, -4, 2)
    put('dune-side', 'Teal', s, b, 1)
    put('tile-1x4', 'Orange', s, b + 3, 1, 2)
    put(s < 0 ? 'dune-arch-left' : 'dune-arch-right', 'Teal', Math.sign(s) * 2.5, b, 4, s < 0 ? 4 : 0)
    put('jerrycan', s < 0 ? 'Teal' : 'Orange', s, b + 4, 5)
    put('tile-1x1', 'Red', s, h, 6.5)
  }
  put('brick-1x4', 'Orange', 0, b, -2.5)
  const seat = put('seat', 'Brown', 0, b, 1),
    motor = put('engine-small', 'Orange', 0, b, 5)
  put('roll-cage', 'Dark Gray', 0, b, 1)
  put('dune-roof', 'Teal', 0, top, 1)
  put('dune-beam', 'Black', 0, top + 1, -1.5)
  put('dune-stop', 'Black', 0, top + 1, 3.5, 4)
  return { jack, seat, wheels, front, rear, motor }
}

/**
 * How both flyers are wired: 1 flies forward, 2 runs the main lift cores, 4 the landing cores that
 * nearly hold it up, so switching 2 off lands softly, and 5 and 6 turn it left and right.
 */
const LEFT = 5,
  RIGHT = 6
/** Green Isle's flyer: a little plane on wheels, with a propeller, turning jets on its wings and a rocket (3) under its tail. */
export function buildPlane(sim: Yard, x: number, z: number) {
  const put = placer(sim, x, z),
    h = def('jack').h,
    b = h + 1,
    wing = b + 4,
    wire = (p: Part, n: number) => sim.build.setChannel(p, n)
  const jack = put('jack', 'Yellow', 0, 0, 0)
  put('plate-4x12', 'White', 0, h, 0, 2)
  const front = put('axle-steer', 'Dark Gray', 0, h - 1, -4),
    rear = put('axle', 'Dark Gray', 0, h - 1, 4)
  const wheels = [...fitWheels(sim, front, 'wheel-road', 'White'), ...fitWheels(sim, rear, 'wheel-road', 'White')]
  const motor = put('propeller', 'Red', 0, b, -4.5)
  put('windscreen-2x4', 'Clear Blue', 0, b, -2)
  const seat = put('seat', 'Black', 0, b, 1)
  for (const s of [-1, 1]) {
    put('lamp-head', 'White', s * 1.5, b, -5.5)
    put('brick-1x2', 'Red', s * 1.5, b, -4, 2)
    put('brick-1x3', 'White', s * 1.5, b, 0.5, 2)
    put(s < 0 ? 'wing-left' : 'wing-right', 'Red', s * 5, b + 3, 1)
    // One pushes this wing forward, the other pushes it back.
    wire(put('thruster-small', 'Yellow', s * 7.5, wing, 2), s > 0 ? LEFT : RIGHT)
    wire(put('thruster-small', 'Yellow', s * 6.5, wing, 2, 4), s > 0 ? RIGHT : LEFT)
    for (const at of [0.5, 1.5]) put('antigravity-small', at < 1 ? 'Red' : 'Blue', s * 4.5, wing, at).up = true
  }
  // Nothing holds it level but where things sit: lift above the middle of its weight, thrust in line with it.
  const pods = [-1, 1].map(s => put('antigravity', 'Yellow', s * 3, wing, 1))
  wire(put('thruster', 'White', 0, b, 5), 3)
  for (const s of [-1, 1]) {
    put('brick-1x2', 'White', s * 1.5, b, 5, 2)
    put('brick-1x2', 'White', s * 1.5, b + 3, 5, 2)
  }
  put('plate-2x8', 'Red', 0, b + 6, 5)
  for (const s of [-1, 1]) {
    put('tail-fin', 'Red', s * 3.5, b + 7, 5)
    put('lamp-tail', 'Black', s * 1.5, b + 7, 5.5, 4)
  }
  return { jack, seat, wheels, front, rear, motor, pods }
}

/** Amber Reach's flyer: a skiff on skids with four dragonfly wings, twin boosters behind and turning jets at the corners. */
export function buildSkiff(sim: Yard, x: number, z: number) {
  const put = placer(sim, x, z),
    h = def('jack').h,
    b = h + 1
  const jack = put('jack', 'Orange', 0, 0, 0)
  put('plate-4x12', 'Brown', 0, h, 0, 2)
  for (const at of [-3, 4]) {
    put('plate-2x12', 'Tan', 0, h - 1, at)
    for (const s of [-1, 1]) {
      put('wing-dragonfly', at < 0 ? 'Teal' : 'Orange', s * 3, h, at, s < 0 ? 4 : 0)
      // The front corners push back and the rear ones forward.
      sim.build.setChannel(
        put('thruster-small', 'Teal', s * 5.5, h, at, at < 0 ? 4 : 0),
        s > 0 === at > 0 ? LEFT : RIGHT,
      )
      put('antigravity-small', at < 0 ? 'Teal' : 'Orange', s * 2.5, h + 4, at + 0.5).up = true
    }
  }
  for (const s of [-1, 1]) {
    put('skid', 'Orange', s * 2.5, h - 5, 0)
    put('lamp-head', 'Teal', s * 4.5, h, -3.5)
    put('jerrycan', s < 0 ? 'Teal' : 'Orange', s * 4.5, h, 4)
    put('skiff-outrigger', 'Teal', s * 2.5, b, 1, s < 0 ? 4 : 0)
  }
  put('skiff-nose', 'Orange', 0, b, -4)
  put('tile-1x4', 'Teal', 0, b + 3, -2.5)
  const seat = put('seat', 'Brown', 0, b, 0)
  // Ballast, so that the landing cores alone let it down and never lift it.
  put('weight', 'Black', 0, b, 2)
  const pods = [-1, 1].map(s => put('antigravity', 'Orange', s * 3, b + 3, 1))
  for (const s of [-1, 1]) put('thruster', 'Tan', s, b, 5)
  return { jack, seat, wheels: [] as Part[], pods }
}

/** Ready-made vehicles an island can offer. `plain` is what somebody calls one who has only just seen it. */
export const VEHICLES = {
  roadster: {
    name: 'roadster',
    plain: 'car',
    put: (sim: Yard, x: number, z: number) => buildRoadster(sim, x, z, { wheel: 'wheel-offroad' }),
  },
  plane: { name: 'plane', plain: 'plane', put: buildPlane },
  buggy: { name: 'dune buggy', plain: 'buggy', put: buildBuggy },
  skiff: { name: 'sand skiff', plain: 'skiff', put: buildSkiff },
}
/** The car and the flyer that wait in the building yard. */
export const startersOf = (i: Island) => ({ car: VEHICLES[i.vehicles.car].put, flyer: VEHICLES[i.vehicles.flyer].put })
export const vehicleNames = (i: Island) => `${VEHICLES[i.vehicles.car].name} and ${VEHICLES[i.vehicles.flyer].name}`
type Spot = readonly [number, number]
export const CAR_SPOT: Spot = [0, 2],
  FLYER_SPOT: Spot = [9.8, -1]
/** The first of these spots, or anywhere else in the yard, with nothing built in it. Measures the pieces themselves, so it works while the game is paused. */
export function freeSpot(sim: Yard, first: Spot, halfX: number, halfZ: number): Spot | null {
  const taken = [...sim.build.parts.values()].flatMap(p =>
    p.links.map(l => {
      const w = sim.build.worldPose(l),
        b = boundsOf(p.def, w.quat)
      return { x0: b.min.x + w.pos.x, x1: b.max.x + w.pos.x, z0: b.min.z + w.pos.z, z1: b.max.z + w.pos.z }
    }),
  )
  const tries: Spot[] = [first]
  for (let z = -12; z <= 13; z += 1.25) for (let x = -12.5; x <= 12.5; x += 1.25) tries.push([x, z])
  return (
    tries.find(
      ([x, z]) => !taken.some(b => b.x0 < x + halfX && b.x1 > x - halfX && b.z0 < z + halfZ && b.z1 > z - halfZ),
    ) ?? null
  )
}
