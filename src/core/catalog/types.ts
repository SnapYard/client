import type { Vector3 } from 'three'

export type Category =
  | 'Bricks'
  | 'Plates'
  | 'Tiles'
  | 'Slopes'
  | 'Stairs'
  | 'Round'
  | 'Special'
  | 'Panels'
  | 'Wheels'
  | 'Racing'
  | 'Flying'
  | 'Boats'
  | 'Machines'

/** stud mates with tube, pin (axle end) mates with hub (wheel center). */
export type ConnectorType = 'stud' | 'tube' | 'pin' | 'hub'

export interface Connector {
  type: ConnectorType
  /** The point where the two halves meet, in part space. */
  pos: Vector3
  /** Outward direction. Mated connectors point at each other. */
  dir: Vector3
  /** Which rigid half of the part this belongs to (turntables have two). */
  link: number
}

export type Shape =
  | { kind: 'box'; half: [number, number, number]; pos: [number, number, number]; link: number }
  | {
      kind: 'cylinder'
      halfHeight: number
      radius: number
      axis: 'x' | 'y'
      pos: [number, number, number]
      link: number
    }
  | { kind: 'hull'; points: number[]; link: number }

export interface WheelSpec {
  radius: number
  width: number
  grip: number
}
export interface AxleSpec {
  steer: boolean
  travel: number
  sag: number
  damping: number
  /** Number of coilovers. A single mount has its only pin on local +X. */
  springs?: 1 | 2
  /** Anti-roll bar stiffness relative to one spring. */
  bar?: number
}
export interface EngineSpec {
  power: number
  torque: number
  redline: number
}
export interface HoverSpec {
  /** How high it carries its underside, in meters. It feels the ground up to twice that. */
  ride: number
  /** What it can hold at that height, in newtons. With more it rides lower. */
  load: number
}
export interface JointSpec {
  axis: [number, number, number]
  pos: [number, number, number]
  motor: boolean
  limits?: [number, number]
}

/**
 * Where a puzzle draws the number of a piece that has one, in meters: on a plate that lies on top, and on four that stand
 * on its sides. `up` is over the foot of the piece, `out` from the middle of it, `lean` how far back one leans, in
 * radians, and `size` the length of its side.
 */
export interface SignSpec {
  top: { up: number; size: number }
  side: { up: number; out: number; lean: number; size: number }
}

export interface PartDef {
  id: string
  name: string
  category: Category
  /** Mesh recipe used by the Blender generator. */
  mesh: string
  /** Footprint in studs and height in plates. */
  w: number
  d: number
  h: number
  tags: string
  mass: number
  connectors: Connector[]
  shapes: Shape[]
  links: number
  /** Rough outer volume in m3, used for buoyancy. */
  volume: number
  /** Color applied when the player has not chosen one for this kind of part. */
  tint?: string
  /** A flat piece with a groove along its top: the two ways that the groove is open to, in the piece's own x and z. */
  channel?: readonly (readonly [number, number])[]
  /** How many sections roll into the head of an automatic garage door. */
  shutter?: number
  /** The workbench at the back of a service bay. */
  workshop?: boolean
  /** Painted together at a repair bench. */
  bodywork?: boolean
  wheel?: WheelSpec
  axle?: AxleSpec
  engine?: EngineSpec
  joint?: JointSpec
  /** A `float` is a narrow pontoon. A `hull` is a section of a ship: broad enough to right itself, and it cuts the water where a pontoon planes. */
  marine?: 'float' | 'hull' | 'motor' | 'rudder'
  seat?: boolean
  jack?: boolean
  /** Made to slide along the ground: slippery, and fixed on as firmly as a wheel. */
  runner?: boolean
  thrust?: number
  /** How far up its push points, in degrees, for a jet that blows down as well as back. */
  raise?: number
  /** Pushes with a propeller, not a flame. */
  prop?: boolean
  /** Newtons, for a balloon that is fully up or an antigravity core that is on. */
  lift?: number
  /** Lifts by itself, lit up, with no balloon to send up. */
  gravity?: boolean
  /** Rides on a cushion over the ground or the water. */
  hover?: HoverSpec
  /** `lamp` is a lit window or lantern. */
  light?: 'head' | 'tail' | 'lamp'
  /** Belongs to a match: it is never for sale, and only shows up where the game puts it. */
  game?: boolean
  /** The places for its number, on a crucible. */
  signs?: SignSpec
  /** Extra numbers for the mesh recipe. */
  p?: Record<string, number>
}
