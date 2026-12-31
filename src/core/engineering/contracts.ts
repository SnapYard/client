import { capacity, cargoNeeded, checkLoad, stride } from './delivery.ts'
import { type Job, benches } from './sites.ts'

export interface Choice {
  name: string
  /** Number of pieces drawn from the kit. Assemblies such as a pair of wheels draw both. */
  cost: number
  tip: string
  icon: string
}
export interface Socket {
  name: string
  picks: Choice[]
}
export interface Contract {
  giver: number
  name: string
  pitch: string
  goal: string
  win: string
  max: number
  /** Extra stars for economy and performance. */
  lean: number
  target: string
  starter: string
  tray: Socket[]
}

const pick = (name: string, cost: number, tip: string, icon: string): Choice => ({ name, cost, tip, icon })
const part = (name: string, ...picks: Choice[]): Socket => ({ name, picks })
const engine = part(
  'Engine',
  pick('Mid engine', 1, 'Compact and central. Keeps weight between the axles.', 'engine-small'),
  pick('Rear engine', 1, 'More load over the drive wheels. Watch the pitch.', 'engine-small'),
  pick('Front engine', 1, 'Keeps the nose down on a steep slope.', 'engine-small'),
)
const tires = (front: boolean) =>
  part(
    (front ? 'Front' : 'Rear') + ' wheels',
    pick('Street pair', 2, 'Light and predictable on level ground.', 'wheel-road'),
    pick('Slick pair', 2, 'Wider tires for a harder launch.', 'wheel-slick'),
    pick('Trail pair', 3, 'Tall tires with a low gear on the rear pair. More clearance, more weight.', 'wheel-offroad'),
    pick('Kart pair', 2, 'Very light. Very little ground clearance.', 'wheel-small'),
  )
const axle = (front: boolean) =>
  part(
    (front ? 'Front' : 'Rear') + ' axle',
    pick('Rigid', 1, 'Wide wheelbase. Passes bumps into the frame.', front ? 'axle-steer' : 'axle'),
    pick('Sprung', 2, 'Long travel absorbs landings.', front ? 'axle-sprung-steer' : 'axle-sprung'),
    pick('Short base', 2, 'Springs one stud in. Quicker to pitch.', front ? 'axle-sprung-steer' : 'axle-sprung'),
  )
const nose = (bumper: number, plow: number, cage: number) =>
  part(
    'Nose',
    pick('Bumper', bumper, 'A light crash bar across the front.', 'rally-bumper'),
    pick('Plow', plow, 'A sloping steel nose on a reinforced mount.', 'slope45-2x4'),
    pick('Crash cage', cage, 'A tall guard with a braced bumper. Heaviest up front.', 'rally-bar'),
  )
const tail = part(
  'Tail',
  pick('Spoiler', 2, 'Pushes the rear down as speed builds.', 'rally-wing'),
  pick('Ballast', 4, 'Two bricks and two plates over the driven axle.', 'brick-1x4'),
)
const chassis = [engine, axle(true), tires(true), axle(false), tires(false)]
// The two timed jobs supply nose assemblies. Even the cage can fit a lean build.
const timedCar = [...chassis, nose(2, 3, 4), tail]
const floats = (name: string, pieces = 1) =>
  part(
    name,
    pick('Short float', pieces, 'Less weight but less reserve buoyancy.', 'pontoon-2x8'),
    pick('Long float', pieces, 'More lift along the full hull.', 'pontoon-2x14'),
  )
const bridge = Array.from({ length: 6 }, (_, i) =>
  part(
    ['Near abutment', 'Bay 2', 'Bay 3', 'Bay 4', 'Bay 5', 'Far abutment'][i],
    pick('Planks', 2, 'Two road plates. Good near a support.', 'plate-2x6'),
    pick('Stringers', 4, 'Add a beam under each side.', 'brick-2x6'),
    pick('Truss', 7, 'Triangulated side rails carry bending loads.', 'brick-2x4'),
  ),
)
const corners = ['Front left', 'Front right', 'Back left', 'Back right']
const shock = corners.map(name =>
  part(
    name,
    pick('Skid', 1, 'One plate of flex. Needs softer feet to share the impact.', 'plate-2x4'),
    pick('Coil', 3, 'A spring and two guides cushion a hard landing.', 'axle-single'),
    pick('Crush pod', 4, 'A long collapsing leg soaks up energy.', 'wheel-small'),
  ),
)
const lift = corners.map(name =>
  part(
    name,
    pick('Small core', 1, '2.5 kN of lift. Useful for trimming a load.', 'antigravity-small'),
    pick('Large core', 3, '9 kN with two reinforcing plates.', 'antigravity'),
    pick('Twin cores', 2, '5 kN from two small cores stacked together.', 'antigravity-small'),
  ),
)
export const contracts: Record<Job, Contract> = {
  delivery: {
    name: 'First Delivery',
    giver: 0,
    pitch: 'Fit the engine and two red parcels. The back wheels do the work. Give them enough weight to grip the hill.',
    goal: 'Carry both parcels uphill to the 18 m gate in 10 s.',
    win: 'Delivery made! Try building your own car on Green Isle.',
    max: capacity,
    lean: capacity,
    target: 'Beat 5.7 seconds',
    starter: 'Rolling chassis',
    tray: [],
  },
  jump: {
    name: 'Canyon Jump',
    giver: 1,
    pitch: 'I can make that jump. My truck can’t. Build me something that lands on its wheels.',
    goal: 'Land upright without breaking the parcel.',
    win: 'The parcel made it. So did I!',
    max: 20,
    lean: 14,
    target: 'Land under 15° and 19 g',
    starter: 'Chassis + seat',
    tray: [
      ...chassis,
      nose(1, 4, 6),
      tail,
      part(
        'Protection',
        pick('Roll hoop', 2, 'Two posts add weight high behind the seat.', 'rally-bar'),
        pick('Safety cell', 5, 'A stiff cage with extra weight high up.', 'rally-bar'),
      ),
    ],
  },
  bridge: {
    name: 'Canyon Freight',
    giver: 1,
    pitch: 'The next parcel weighs a ton. I’m taking the high road this time.',
    goal: 'Keep calculated stress at or below 100% in all six bays.',
    win: 'No detour. No dent in the delivery.',
    max: 30,
    lean: 26,
    target: 'Under 90% stress',
    starter: 'Two bridge ends',
    tray: bridge,
  },
  climb: {
    name: 'Mountain Climb',
    giver: 2,
    pitch: 'The next car is full. Can you race this medicine up to the lodge?',
    goal: 'Carry the medicine over the ridge.',
    win: 'The rangers are back on their feet!',
    max: 17,
    lean: 12,
    target: 'Beat 12.5 seconds',
    starter: 'Chassis + medicine',
    tray: timedCar,
  },
  egg: {
    name: 'Egg Drop',
    giver: 2,
    pitch: 'A rescue egg needs a soft landing. Our lift is twenty meters up.',
    goal: 'Land the egg below 32 g without tipping.',
    win: 'I heard a chirp!',
    max: 18,
    lean: 16,
    target: 'Under 23 g',
    starter: 'Cradle + egg',
    tray: [
      ...shock,
      part(
        'Canopy',
        pick('Small sail', 2, 'A little drag with two fabric panels.', 'wing-left'),
        pick('Parafoil', 5, 'Large sail, four suspension lines.', 'wing-dragonfly'),
      ),
    ],
  },
  derby: {
    name: 'Breakaway Yard',
    giver: 3,
    pitch: 'Break all three walls. Fit two short axles for more pull between hits.',
    goal: 'Break three walls and cross the line.',
    win: 'That’s how we open a racetrack!',
    max: 17,
    lean: 14,
    target: 'Beat 8 seconds',
    starter: 'Chassis + seat',
    tray: timedCar,
  },
  lift: {
    name: 'Heavy Lift',
    giver: 3,
    pitch: 'Both cranes are unloading the ship. Get this generator up to the roof crew.',
    goal: 'Raise 1.8 t to 14 m and stay level.',
    win: 'Power’s back on. The welders are cheering!',
    max: 10,
    lean: 9,
    target: 'Under 6° tilt',
    starter: 'Cargo pallet + generator',
    tray: [
      ...lift,
      part(
        'Load trim',
        pick('Left', 1, 'Slide the generator a stud to the left.', 'plate-2x4'),
        pick('Right', 1, 'Slide the generator a stud to the right.', 'plate-2x4'),
      ),
    ],
  },
  rescue: {
    name: 'Lighthouse Rescue',
    giver: 4,
    pitch: 'My deckhand’s stranded. I’ll steer if you can build us a boat.',
    goal: 'Rescue the crew in 16 s. Keep tilt below 12°.',
    win: 'Pip’s safe on the pier, skipper!',
    max: 9,
    lean: 7,
    target: 'Under 13.6 s and 8° tilt',
    starter: 'Deck + helm',
    tray: [
      floats('Port hull'),
      floats('Starboard hull'),
      part(
        'Power',
        pick('Single motor', 1, 'Light, with space for a rudder each side.', 'outboard'),
        pick('Twin motors', 2, 'More thrust. More weight at the stern.', 'outboard'),
      ),
      part(
        'Steering',
        pick('Port rudder', 1, 'Single blade, slower through turns.', 'rudder'),
        pick('Twin rudders', 2, 'Two blades turn a heavy boat faster.', 'rudder'),
      ),
      part(
        'Bow',
        pick('Wave cutter', 1, 'Helps balance heavy engines at the stern.', 'boat-bow'),
        pick('Rescue deck', 2, 'Bow and spray screen with lights included.', 'boat-screen'),
      ),
      floats('Center hull', 2),
    ],
  },
  flood: {
    name: 'Float the Radio',
    giver: 4,
    pitch: 'The lock is filling fast. Keep the crew and our radio above the water.',
    goal: 'Float all the way to the top of the lock.',
    win: 'Dry boots and a working radio!',
    max: 7,
    lean: 5,
    target: 'Under 6° tilt',
    starter: 'Deck + crew + radio',
    tray: [
      floats('Outer left'),
      floats('Outer right'),
      floats('Inner left'),
      floats('Inner right'),
      part(
        'Radio mount',
        pick('Left', 1, 'Move the heavy radio toward the port side.', 'plate-2x4'),
        pick('Center', 2, 'A cross rail holds the radio in the middle.', 'plate-2x6'),
      ),
      part(
        'Splash rail',
        pick('Left', 1, 'A spray shield on the left.', 'boat-rail'),
        pick('Both rails', 2, 'Raise the middle section of both deck edges.', 'boat-rail'),
      ),
    ],
  },
}
export const indexOf = (key: unknown) => benches.findIndex(j => j === key)
export function blank(job: Job): number[] {
  return contracts[job].tray.map(() => 0)
}
export function cost(job: Job, design: number[]) {
  if (job === 'delivery') return design.length / stride
  return contracts[job].tray.reduce((n, slot, i) => n + (slot.picks[design[i] - 1]?.cost ?? 0), 0)
}
/** The courier is paid for taking extra stock. Other jobs reward economy. */
export const partsStar = (job: Job, used: number) => (job === 'delivery' ? used > 3 : used <= contracts[job].lean)
export const partsGoal = (job: Job) =>
  job === 'delivery' ? 'Carry a spare plate, light or brick' : 'Use ' + contracts[job].lean + ' pieces or fewer'
export function valid(job: Job, d: unknown): d is number[] {
  if (job === 'delivery') return !checkLoad(d)
  const slots = contracts[job].tray
  return (
    Array.isArray(d) &&
    d.length === slots.length &&
    slots.every((p, i) => Number.isInteger(d[i]) && d[i] >= 0 && d[i] <= p.picks.length) &&
    cost(job, d) <= contracts[job].max
  )
}
/** A deliberately sparse pallet or a two-hull raft can work. Never require
 * a particular solution or silently spend the rest of a player's allowance. */
export const mainSlots = (j: Job) => (j === 'bridge' ? 6 : j === 'jump' || j === 'climb' || j === 'derby' ? 5 : 4)
export function needed(job: Job, d: number[]) {
  if (job === 'delivery') return -1
  const primary = d.slice(0, mainSlots(job))
  if ((job === 'flood' || job === 'lift') && primary.filter(Boolean).length >= 2) return -1
  return primary.indexOf(0)
}
export function missing(job: Job, d: number[]) {
  if (!valid(job, d)) return 'That design doesn’t fit this tray'
  if (job === 'delivery') return cargoNeeded(d)
  const i = needed(job, d)
  if (i < 0) return ''
  if (job === 'lift') return 'Fit at least two lift cores'
  if (job === 'flood') return 'Fit at least two floats to the deck'
  if (job === 'egg') return 'Fit a foot on each corner'
  if (job === 'bridge') return 'The truck needs a deck in every bay'
  return 'Missing ' + contracts[job].tray[i].name.toLowerCase()
}
