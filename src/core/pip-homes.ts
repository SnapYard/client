import type { placer } from './starter.ts'
import { PLATE, STUD } from './units.ts'

export const HOMES = { keep: 'Crown Keep', cottage: 'Berry Cottage', star: 'Star Lodge' } as const
export type Home = keyof typeof HOMES
type Put = ReturnType<typeof placer>
const sides = [-1, 1]

/** Rows of bricks in the walls. With the most, the room is as high as it is wide. */
export const ROWS = { least: 4, most: 8 }
/** Meters from the middle of the room to its side walls. */
const HALF_ROOM = 5 * STUD
/** Meters of air that a body has to spare, above it and on either side. */
const SPARE = 0.05
/** Meters from the floor to the underside of the roof. */
export const roofOver = (rows: number) => (rows * 3 + 1) * PLATE
/** The rows that a home needs for a body, by the height and the half width of the space it takes up, or 0 if none is large enough. */
export function rowsFor(body: { height: number; radius: number }) {
  if (body.radius + SPARE > HALF_ROOM) return 0
  for (let rows = ROWS.least; rows <= ROWS.most; rows++) if (roofOver(rows) >= body.height + SPARE) return rows
  return 0
}

// Stud grid, plate heights, door facing +Z. The void under the roof is the
// den. There is no invisible bed or special indestructible house piece.
// Heights are those of a home of four rows. Each further row lifts all that
// is above the walls, and makes what stands beside them taller too.
export function buildHome(put: Put, home: Home, rows = ROWS.least) {
  const more = rows - ROWS.least
  const above: Put = (id, color, x, y, z, turn) => put(id, color, x, y + more * 3, z, turn)
  const castle = home === 'keep',
    space = home === 'star'
  const trim = castle ? 'Navy' : space ? 'Teal' : 'Rust'
  const stone = castle ? 'Light Gray' : space ? 'White' : 'Tan'
  // The inside and outside of the back wall share a small brick mosaic.
  // Keep the doorway and the sleeping floor completely free of ornaments.
  const mosaic = castle
    ? ['NNWWWWWWNN', 'NNYYYYYYNN', 'NNYYYYYYNN', 'NNYNYYNYNN']
    : space
      ? ['TTTTOOTTTT', 'TTTWWWWTTT', 'TTWWBBWWTT', 'TTTTWWTTTT']
      : ['WWWWRRWWWW', 'WWWRRRRWWW', 'WWRRRRRRWW', 'WWRRWWRRWW']
  const paints: Record<string, string> = {
    N: 'Navy',
    Y: 'Yellow',
    R: 'Red',
    W: 'White',
    T: 'Teal',
    B: 'Clear Blue',
    O: 'Orange',
  }
  for (let row = 0; row < rows; row++) {
    const y = row * 3,
      color = row === 0 ? trim : row === rows - 1 ? 'White' : stone
    let x = -5
    for (const strip of mosaic[row]?.match(/(.)\1*/g) ?? []) {
      put('brick-1x' + strip.length, paints[strip[0]], x + strip.length / 2, y, -5.5)
      x += strip.length
    }
    if (!mosaic[row]) {
      // Plain wall, with the joints of each row over the bricks of the one below.
      const s = (rows - row) % 2 ? 1 : -1
      put('brick-1x8', stone, s, y, -5.5)
      put('brick-1x2', stone, -4 * s, y, -5.5)
    }
    for (const s of sides) {
      put('brick-1x8', color, 5.5 * s, y, -2, 2)
      if (!castle) put('brick-1x4', color, 5.5 * s, y, 4, 2)
    }
  }
  above('plate-1x8', trim, -1, 12, -5.5)
  above('plate-1x2', trim, 4, 12, -5.5)
  for (const s of sides) {
    above('plate-1x8', trim, 5.5 * s, 12, -2, 2)
    if (!castle) above('plate-1x4', trim, 5.5 * s, 12, 4, 2)
  }
  if (castle) towers(put, above, rows)
  for (const z of [-4, 0, 4]) above('plate-4x12', castle ? 'Dark Gray' : space ? 'Navy' : 'White', 0, 13, z)
  if (castle) ramparts(above)
  else if (space) observatory(put, above, more)
  else berry(put, above)
}

function towers(put: Put, above: Put, rows: number) {
  for (const s of sides) {
    const x = s * 7
    put('brick-4x4', 'Navy', x, 0, 4)
    for (let row = 1; row < rows; row++) {
      const y = row * 3
      put('brick-2x4', 'Light Gray', x, y, 3)
      put('brick-1x4', 'Navy', x, y, 4.5)
      put('brick-1x2', row === rows - 1 ? 'Dark Gray' : 'Clear Yellow', x, y, 5.5)
      for (const d of sides) put('brick-1x1', 'White', x + d * 1.5, y, 5.5)
    }
    above('plate-4x4', 'Yellow', x, 12, 4)
    above('plate-2x4', 'Navy', s * 7, 13, 4, 2)
    above('plate-1x4', 'Navy', s * 8.5, 13, 4, 2)
  }
}

// Red heart inlaid above the gate, framed by two watchtowers.
function ramparts(put: Put) {
  for (const s of sides) {
    const x = s * 7
    put('plate-4x4', 'White', x, 14, 4)
    put('brick-4x4', 'Light Gray', x, 15, 4)
    put('brick-2x4', 'White', x, 18, 3)
    put('brick-2x4', 'White', x, 21, 3)
    put('window-1x2', 'Navy', x, 18, 5.5)
    for (const d of sides) for (const y of [18, 21]) put('brick-1x2', 'White', x + d * 1.5, y, 5, 2)
    put('plate-4x4', 'Navy', x, 24, 4)
    put('round-plate-4x4', 'Yellow', x, 25, 4)
    put('cone-6x6', 'Blue', x, 26, 4)
    for (const y of [14, 17]) put('brick-1x8', 'Light Gray', s * 5.5, y, -2, 2)
    for (const z of [-5, -1]) put('brick-1x2', 'White', 5.5 * s, 20, z, 2)
    put('brick-2x4', 'White', s * 3, 14, -5)
    put('brick-2x2', 'White', s * 4, 17, -5)
    put('brick-2x2', 'Blue', s * 4, 20, -5)
  }
  put('brick-2x2', 'White', 0, 14, -5)
  put('brick-2x2', 'White', 0, 17, -5)
  put('round-plate-2x2', 'Yellow', 0, 20, -5)
  for (const y of [21, 24]) put('round-1x1', 'Navy', -0.5, y, -5.5)
  put('brick-1x1', 'Navy', -0.5, 27, -5.5)
  put('plate-1x4', 'Yellow', 1, 30, -5.5)
  put('brick-1x4', 'Red', 1, 31, -5.5)
  put('tile-1x4', 'Red', 1, 34, -5.5)
  // Split the inlay into runs rather than a separate piece per pixel.
  for (const [i, line] of ['YYRRYY', 'YRRRRY', 'RRRRRR', 'RRYYRR'].entries()) {
    let x = -3
    for (const run of line.match(/R+|Y+/g)!) {
      put('brick-1x' + run.length, run[0] === 'R' ? 'Red' : 'Yellow', x + run.length / 2, 14 + i * 3, 5.5)
      x += run.length
    }
    for (const s of sides) put('brick-1x2', i === 3 ? 'White' : 'Navy', s * 4, 14 + 3 * i, 5.5)
  }
  put('plate-1x8', 'White', 0, 26, 5.5)
  for (const s of sides) put('brick-1x2', 'White', 3 * s, 27, 5.5)
  put('brick-1x2', 'White', 0, 27, 5.5)
}

// Gabled roof, small attic window, a brick chimney and matching planters.
function berry(put: Put, above: Put) {
  for (const s of sides) {
    const x = 7 * s
    put('round-plate-2x2', 'Rust', x, 0, 6)
    put('round-2x2', 'Orange', x, 1, 6)
    put('round-plate-2x2', 'Yellow', x, 4, 6)
    put('dome-2x2', 'Spring Green', x, 5, 6)
    put('round-1x1', 'Leaf Green', s * 7.5, 0, 4.5)
    put('round-plate-1x1', s > 0 ? 'Red' : 'Yellow', s * 7.5, 3, 4.5)
  }
  for (let i = 0; i < 3; i++) {
    const y = 14 + i * 3,
      r = 5 - 2 * i
    for (const s of sides)
      for (const z of [-4, 0, 4]) above('slope45-2x4', i === 1 ? 'Rust' : 'Red', s * r, y, z, -s * 2)
    if (i === 2) break
    for (const s of sides) {
      above('brick-2x8', 'Tan', s, y, 0, 2)
      if (!i) {
        above('brick-2x8', 'White', s * 3, y, 0, 2)
        above('brick-2x2', 'Tan', s * 3, y, 5)
      }
      above('brick-2x2', i ? 'Red' : 'Yellow', s, y, 5)
    }
  }
  above('plate-2x12', 'Rust', 0, 23, 0, 2)
  for (const z of [0, 4]) above('tile-2x4', 'Red', 0, 24, z, 2)
  for (const y of [24, 27]) above('brick-2x2', 'Rust', 0, y, -4)
  above('plate-2x4', 'White', 0, 30, -4)
  above('tile-2x2', 'Dark Gray', 0, 31, -4)
}

// A glass observatory and two little rocket beacons on launch pads.
function observatory(put: Put, above: Put, more: number) {
  above('plate-8x8', 'Teal', 0, 14, -1)
  above('dome-8x8', 'Clear Blue', 0, 15, -1)
  above('plate-2x12', 'Sky', 0, 14, 5)
  for (const s of sides) {
    above('brick-2x4', 'White', 4 * s, 15, 5)
    above('tile-2x4', 'Teal', 4 * s, 18, 5)
    above('plate-2x2', 'Orange', s, 15, 5)
    above('grille-1x2', 'Navy', s, 16, 5.5)
    for (const z of [1, -5]) {
      above('plate-2x2', 'Navy', s * 5, 14, z)
      above('dome-2x2', 'Orange', s * 5, 15, z)
    }
    const x = s * 7
    put('round-plate-4x4', 'Navy', x, 0, 8)
    put('round-2x2', 'Dark Gray', x, 1, 8)
    put('round-plate-2x2', 'Teal', x, 4, 8)
    for (let i = 0; i < 4 + more; i++) put('round-2x2', i % 2 ? 'White' : i ? 'Clear Blue' : 'Orange', x, 5 + i * 3, 8)
    above('cone-2x2', 'Orange', x, 17, 8)
    for (const d of sides) put('slope45-2x1', 'Sky', x + 1.5 * d, 1, 8)
  }
}
