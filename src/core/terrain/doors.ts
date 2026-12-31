/**
 * Stone doors that a puzzle opens. Each sinks into the ground, for everybody, and stays there until the puzzle is put up
 * again. One that `rises` goes up instead: a shutter, or whatever a hoist lifts.
 */
import { COLORS, colorIndex } from '../catalog.ts'
import { num, row, said, shape, text, type Check } from '../check.ts'
import { doorIn, doorKinds } from '../models.ts'
import { puzzleKey } from '../puzzles.ts'
import type { Offshore } from './offshore.ts'

export interface DoorSpec {
  id: string
  /** A door from a pack of models. */
  model?: string
  /** In place of a model, until it has one: a plain block so wide, high and thick, in meters. */
  size?: [width: number, height: number, thickness: number]
  /** The color of such a block, by its name among the pieces' colors. */
  color?: string
  /** The middle of its foot when it is shut: x, meters of height, z. */
  at: [x: number, y: number, z: number]
  /** Radians. */
  turn?: number
  /** The id of the puzzle that opens it. */
  opens: string
  /** Meters that it goes up when it opens, in place of sinking. What is under it is free as it goes. */
  rises?: number
  /** Seconds that it takes. */
  seconds?: number
  /** The recording of it. */
  sound?: string
  /** The room behind it, in meters: how wide it is, with the door in the middle, and how far it reaches from the door. */
  room?: [width: number, depth: number]
}
export interface Door {
  /** `<destination>/<door>`. */
  key: string
  /** Empty for a plain block, which has a `color`. */
  model: string
  color?: number
  /** The middle of its foot when it is shut, in the world. */
  x: number
  y: number
  z: number
  turn: number
  /** Width, height and thickness, and how far it sinks, in meters. */
  size: readonly [number, number, number]
  sinks: number
  /** How far it goes up instead. One that sinks has none. */
  rises?: number
  /** How long it takes to sink, and the recording of that. */
  seconds: number
  sound: string
  room: readonly [number, number]
  /** The key of the puzzle that opens it. */
  opens: string
  /** How far it is open: 0 is shut, and 1 is all the way down, with nothing solid left, or all the way up. */
  open: number
}
/** Seconds that a door takes whose file does not say. */
export const OPENING = 4
/** The height of its foot now. */
export const footAt = (d: Door) => d.y + (d.rises || -d.sinks) * d.open
/** The color of a block whose file names none. */
const BLOCK = 'Tan'

/** The room behind a door whose file does not say, and half the width of a figure, in meters. */
const ROOM = [6, 6] as const,
  BODY = 0.33
/** Whether somebody with their feet here keeps a door from shutting: they are in the room behind it, or over the slot it comes up through. Its front faces the room you come from. */
export function holds(d: Door, p: { x: number; y: number; z: number }) {
  const [w, h, t] = d.size,
    [wide, deep] = d.room,
    up = p.y - d.y
  if (up < -1 || up > h * 1.5) return false // under the floor, or on the roof
  const s = Math.sin(d.turn),
    c = Math.cos(d.turn),
    x = p.x - d.x,
    z = p.z - d.z,
    behind = -(x * s + z * c),
    aside = Math.abs(x * c - z * s)
  return (behind > 0 && behind < deep && aside < wide / 2) || (Math.abs(behind) < t / 2 + BODY && aside < w / 2 + BODY)
}

export const doorsOf = (lands: Offshore[]): Door[] =>
  lands.flatMap(o =>
    (o.spec.doors ?? []).flatMap(d => {
      // A plain block sinks until its top is under the ground.
      const m = d.model ? doorIn(d.model) : d.size && { size: d.size, sinks: d.size[1] + 0.05 },
        [x, y, z] = d.at
      if (!m) return []
      const { size, sinks } = m
      return {
        key: `${o.spec.id}/${d.id}`,
        model: d.model ?? '',
        ...(d.model ? {} : { color: colorIndex(d.color ?? BLOCK) }),
        ...(d.rises ? { rises: d.rises } : {}),
        x: o.x + x,
        y,
        z: o.z + z,
        turn: d.turn ?? 0,
        size,
        sinks,
        seconds: d.seconds ?? OPENING,
        sound: d.sound ?? 'stone-door',
        room: d.room ?? ROOM,
        opens: puzzleKey(o.spec, d.opens),
        open: 0,
      }
    }),
  )

const spot = num(-104, 104)
const FIELDS = shape({
  id: text(20, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  'model?': (v, at, say) => {
    if (typeof v !== 'string' || !doorIn(v)) say(`${at} should be one of: ${doorKinds().join(', ')}`)
  },
  'size?': row(num(0.2, 30), num(0.2, 30), num(0.1, 10)),
  'color?': (v, at, say) => {
    if (typeof v !== 'string' || !COLORS.some(c => c.name === v)) say(`${at}: there is no color called ${said(v)}`)
  },
  at: row(spot, num(-6, 160), spot),
  'turn?': num(-100, 100),
  opens: text(20),
  'rises?': num(0.2, 30),
  'seconds?': num(1, 20),
  'sound?': text(30, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  'room?': row(num(1, 100), num(1, 100)),
})
export const DOOR: Check = (v, at, say) => {
  let sound = true
  FIELDS(v, at, s => {
    sound = false
    say(s)
  })
  const d = v as DoorSpec
  if (!sound) return
  if (!d.model === !d.size) say(`${at} needs either a model or a size`)
  if (d.color && d.model) say(`${at}.color is for a plain block: a model has its own`)
}
