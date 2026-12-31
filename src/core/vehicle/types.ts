import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import type { Group, Link, Part } from '../build.ts'

export interface Controls {
  throttle: number
  steer: number
  brake: boolean
  boost: boolean
  turn: number
  /** Channels held down, one bit each. */ on: number
}
export const IDLE: Controls = { throttle: 0, steer: 0, brake: false, boost: false, turn: 0, on: 0 }

export interface WheelState {
  part: Part
  axle: Link
  /** Radians per second, positive rolling forward. */
  omega: number
  angle: number
  steer: number
  /** Travel along the strut from the built position, meters; positive is up into the body. */
  lift: number
  /** Travel before smoothing for display. */
  stroke: number
  /** Only the second wheel on a sprung axle links back to the first. */
  opposite?: WheelState
  contact: boolean
  point: Vector3
  normal: Vector3
  slip: number
  load: number
  dx: number
  dy: number
  /** +1 when the wheel's outward axis is the vehicle's right. */
  side: number
  driven: boolean
  steered: boolean
  center: Vector3
  up: Vector3
}
export interface BalloonState {
  /** 0 folded into the pod, 1 fully up. */
  fill: number
  /** From the top of the pod to the mouth when up, in the build's frame: several balloons spread into a bunch. */
  spread: Vector3
  /** Trails behind the motion, in the world. */
  lean: Vector3
  ball: RAPIER_NS.Collider | null
  size: number
}
export interface PadState {
  /** 0 switched off, 1 at full power. */
  fill: number
  /** Meters from its underside to what is beneath it. */
  gap: number
  /** Where it is from the middle of the weight, and the share of the weight it carries. Worked out at each step. */
  x?: number
  z?: number
  share?: number
}
export interface Machine {
  groups: Set<Group>
  parts: Set<Part>
  wheels: WheelState[]
  drivenWheels: WheelState[]
  engines: Part[]
  marine: Part[]
  thrusters: Part[]
  balloons: Part[]
  /** Hover pads. */
  pads: Part[]
  motors: Part[]
  seat: Part | null
  frameLink: Link
  localForward: Vector3
  localRight: Vector3
  midRight: number
  allSteer: boolean
  wheelbase: number
  track: number
  middle: number
  area: number
  /** Height of the solid parts above the seat, for the camera under a roof. */
  aboveSeat: number
  /** How far the solid parts reach behind the seat, in meters, for the camera behind a long build. */
  behindSeat: number
  power: number
  torque: number
  redline: number
  controls: Controls
  /** Channels the driving keys are holding down in the air, one bit each. */
  auto: number
  /** S is held, and no thruster pushes backwards. Hover pads brake then, and at a standstill the thrusters run in reverse. */
  backs: boolean
  /** Where it has come to rest on its hover pads. */
  spot: { x: number; z: number } | null
  occupied: boolean
  steer: number
  speed: number
  rpm: number
  gear: number
  load: number
  moving: boolean
  /** Hanging from its balloons or over its hover pads, with no wheel on the ground. The driving keys work the thrusters then. */
  aloft: boolean
  /** Any of its hover pads is powered. */
  hovering: boolean
}
