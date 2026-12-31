import { PLATE, STUD } from '../units.ts'
import { addTo, box, cyl, h2, none } from './part.ts'
import type { PartDef } from './types.ts'

/** Seats, engines, thrusters, balloons, hover pads, turntables and lamps. */
export const MACHINES: PartDef[] = []
const part = addTo(MACHINES)

part('jack', 'Build Jack', 'Machines', 'jack', 4, 4, 9, 'lift stand car vehicle start garage', {
  jack: true,
  density: 200,
  tint: 'Yellow',
  tubes: none,
})
/** The steering wheel, in meters and degrees from the seat: within reach of the figure's hands, clear of its knees. */
export const STEERING = { y: 0.5, z: -0.39, r: 0.17, tilt: 48 }
/** How far the steering wheel turns for each radian of road wheel. */
export const STEERING_RATIO = 1.3
/** Meshes a part has besides its rigid links, numbered after them: a balloon's envelope and rope, a seat's wheel. */
export const extras = (d: PartDef) =>
  d.shutter ??
  (d.axle?.springs
    ? 2 * d.axle.springs
    : d.lift && !d.gravity
      ? 2
      : d.seat || d.prop || d.marine === 'motor' || d.marine === 'rudder'
        ? 1
        : 0)
/** The hub of a propeller, in meters from the middle of its foot. It turns about z. */
export const PROP = { y: 0.4, z: -1.5 * STUD - 0.07, r: 0.86 }
part('seat', 'Driver Seat', 'Machines', 'seat', 2, 2, 5, 'chair cockpit drive pilot control steering wheel', {
  seat: true,
  studs: none,
  mass: 22,
  p: STEERING,
  shapes: [box(2, 2, 0, 1.2), box(2, 0.4, 1.2, 5, 0, 0.8)],
  volume: 4 * 2 * STUD * STUD * PLATE,
})
part('engine-small', 'Compact Engine', 'Machines', 'engine', 2, 2, 4, 'motor power small inline four', {
  engine: { power: 65e3, torque: 1500, redline: 6500 },
  studs: none,
  mass: 70,
  tint: 'Red',
  p: { v8: 0 },
})
part('engine-v8', 'V8 Engine', 'Machines', 'engine', 4, 3, 5, 'motor power big muscle race', {
  engine: { power: 240e3, torque: 4200, redline: 7200 },
  studs: none,
  mass: 170,
  tint: 'Red',
  p: { v8: 1 },
})
part(
  'thruster',
  'Rocket Thruster',
  'Flying',
  'thruster',
  2,
  4,
  5,
  'jet engine plane airplane turbine exhaust boost booster nitro fly',
  {
    thrust: 9000,
    studs: none,
    mass: 48,
    shapes: [box(1.9, 4, 0, 4.8)],
  },
)
part(
  'thruster-small',
  'Small Thruster',
  'Flying',
  'thruster',
  1,
  2,
  3,
  'jet engine booster steer turn fly nudge maneuvering',
  {
    thrust: 900,
    studs: none,
    mass: 8,
    p: { scale: 0.5 },
    shapes: [box(0.9, 2, 0, 2.4)],
  },
)
part(
  'propeller',
  'Propeller Engine',
  'Flying',
  'propeller',
  2,
  3,
  5,
  'plane airplane aircraft helicopter rotor airscrew motor fly',
  {
    thrust: 9000,
    prop: true,
    engine: { power: 65e3, torque: 1500, redline: 5200 },
    studs: none,
    mass: 64,
    tint: 'Red',
    p: PROP,
    shapes: [box(1.9, 3, 0, 5)],
  },
)
/** `p` sizes the envelope in meters, for the mesh and the physics alike: it rides on a rope above its pod. */
const balloon = (
  id: string,
  name: string,
  tags: string,
  n: number,
  lift: number,
  mass: number,
  rope: number,
  radius: number,
) =>
  part(
    id,
    name,
    'Flying',
    'balloon',
    n,
    n,
    3,
    `float lift fly aircraft helium hot air retractable inflate deploy airship ${tags}`,
    {
      lift,
      mass,
      studs: none,
      tint: 'Red',
      p: { rope, radius, center: radius * 1.56 },
    },
  )
balloon('balloon-small', 'Small Balloon', 'little mini light', 1, 2500, 7, 0.5, 0.72)
balloon('balloon', 'Large Balloon', 'big heavy', 2, 9000, 20, 0.7, 1.25)
/** These lift just what the balloons do, but take studs on top and need no room above. */
const core = (id: string, name: string, tags: string, n: number, lift: number, mass: number) =>
  part(
    id,
    name,
    'Flying',
    'antigravity',
    n,
    n,
    3,
    `anti gravity antigrav float lift fly hover levitate ufo repulsor ${tags}`,
    { lift, gravity: true, mass, tint: 'Light Gray' },
  )
core('antigravity-small', 'Small Antigravity Core', 'little mini light', 1, 2500, 7)
core('antigravity', 'Large Antigravity Core', 'big heavy', 2, 9000, 20)
/** `ride` is in meters from the underside, and `load` is in newtons: 625 for each stud, about what the antigravity core of the same name lifts. */
const pad = (id: string, name: string, tags: string, n: number, h: number, ride: number, mass: number) =>
  part(
    id,
    name,
    'Flying',
    'hover',
    n,
    n,
    h,
    `hover float cushion glide skim hovercraft skimmer levitate sled ${tags}`,
    { hover: { ride, load: 625 * n * n }, mass, tubes: none, tint: 'Light Gray' },
  )
pad('hover-pad-small', 'Small Hover Pad', 'little mini light', 2, 2, 0.5, 12)
pad('hover-pad', 'Large Hover Pad', 'big heavy', 4, 3, 0.65, 45)
part('weight', 'Ballast Brick 2×2', 'Machines', 'weight', 2, 2, 3, 'heavy weight counterweight iron', {
  mass: 420,
  tint: 'Black',
})
const turn = (id: string, name: string, tags: string, motor: boolean, n: number) =>
  part(id, name, 'Machines', 'turntable', n, n, 2, `spin rotate swivel ${tags}`, {
    links: 2,
    joint: { axis: [0, 1, 0], pos: [0, PLATE, 0], motor },
    shapes: [cyl(n / 2 - 0.02, 0, 0.95), box(n, n, 1.05, 2, 0, 0, 1)],
    p: { motor: motor ? 1 : 0 },
  })
turn('turntable', 'Turntable 2×2', 'free bearing', false, 2)
turn('turntable-motor', 'Motor Turntable 4×4', 'motor powered crane', true, 4)
part('hinge', 'Hinge 1×2', 'Machines', 'hinge', 2, 1, 2, 'door flap tilt pivot bend', {
  links: 2,
  joint: { axis: [1, 0, 0], pos: [0, PLATE, h2], motor: false, limits: [0, Math.PI * 0.75] },
  shapes: [box(2, 1, 0, 0.95), box(2, 1, 1.05, 2, 0, 0, 1)],
})
part('lamp-head', 'Headlight', 'Machines', 'lamp', 1, 1, 3, 'light lamp headlamp front beam', {
  light: 'head',
  tint: 'White',
  p: { tail: 0 },
})
part('lamp-tail', 'Tail Light', 'Machines', 'lamp', 1, 1, 3, 'light lamp rear brake stop', {
  light: 'tail',
  tint: 'Black',
  p: { tail: 1 },
})
