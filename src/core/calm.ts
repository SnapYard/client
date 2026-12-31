/**
 * Water under a roof. The sea comes in by the entrance of a room, and its waves die away over the first meters. Farther in,
 * the water only breathes. It is worked out from the rooms of the world, the place and the time, and from nothing else, so
 * friends in one world agree. What floats feels it through `waterHeight`, and the water shader draws it from the text that
 * `stillness` gives.
 */
import { smooth } from './noise.ts'
import type { Room } from './terrain/rooms.ts'

export type Roof = Pick<Room, 'x' | 'y' | 'z' | 'half' | 'high' | 'out' | 'reach' | 'inner'>
/** For a world where nothing has a roof. */
export const NO_ROOFS: readonly Roof[] = []
/** Meters in from the entrance that the sea is still felt, less and less. */
export const INWARD = 7
/** Meters of wall in which the calm inside meets the sea outside. The stone hides it. */
const WALL = 1.5
/** How the water breathes inside: the height of each wave in meters, how it lies east and south, and its pace. */
export const BREATH = [
  [0.011, 0.061, 0.034, 0.55],
  [0.006, -0.083, 0.117, 0.81],
] as const

/** The rooms that have the sea for a floor, or might: those that start near its level and rise well out of it. */
export const roofsOf = (rooms: readonly Room[]): readonly Roof[] => rooms.filter(r => r.y < 2 && r.y + r.high > 1)

/** How still the water is: 0 in the open, and 1 well inside. */
export function calmAt(roofs: readonly Roof[], x: number, z: number) {
  let calm = 0
  for (const r of roofs) {
    const dx = x - r.x,
      dz = z - r.z,
      along = dx * r.out[0] + dz * r.out[1],
      // Half as wide as the room is, across the way in.
      wide = r.out[0] ? r.half[1] : r.half[0],
      side = wide - Math.abs(dx * r.out[1] + dz * r.out[0])
    if (side <= -WALL || along >= r.reach + WALL || along <= -r.reach - WALL) continue
    calm = Math.max(
      calm,
      // A room that is entered from another has that room's still water at its door.
      (r.inner ? smooth(-WALL, 0, r.reach - along) : smooth(0, INWARD, r.reach - along)) *
        smooth(-WALL, 0, r.reach + along) *
        smooth(-WALL, 0, side),
    )
  }
  return calm
}

const f = (n: number) => n.toFixed(6)
/** The same for the shader: an expression in the names it has for the place, east and south. */
export function stillness(roofs: readonly Roof[], x: string, z: string) {
  const one = (r: Roof) => {
    const [ox, oz] = r.out,
      dx = `(${x}-(${f(r.x)}))`,
      dz = `(${z}-(${f(r.z)}))`,
      along = `(${dx}*(${f(ox)})+${dz}*(${f(oz)}))`,
      side = `(${f(ox ? r.half[1] : r.half[0])}-abs(${ox ? dz : dx}))`,
      [from, to] = r.inner ? [-WALL, 0] : [0, INWARD]
    return `smoothstep(${f(from)},${f(to)},${f(r.reach)}-${along})*smoothstep(${f(-WALL)},0.0,${f(r.reach)}+${along})*smoothstep(${f(-WALL)},0.0,${side})`
  }
  return roofs.reduce((all, r) => `max(${all},${one(r)})`, '0.0')
}
