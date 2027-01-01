// Coordinates shared by the sealed vault, its four shutters and the two pressure plates.
export const hall = {
  floor: 9.6,
  extension: 46,
  start: -162,
  step: 20,
  offset: 5.35,
  travel: 3.94,
  strike: 1.14,
  hear: 0.87,
  previewBell: 2.5,
  previewOwl: 0.46,
  previewCall: 1.58,
  cycle: 6.2,
}
export const forkZ = index => hall.start - index * hall.step
export const laneX = side => (side === 1 ? -1 : 1) * hall.offset
export const archZ = index => forkZ(index) - hall.step / 2
// On a match the chosen panel lifts. Slide both jambs apart and carry
// the unopened door with the center post, leaving room for spread wings.
// -1 / +1 are the outer posts, 0 is the shared pillar.
export function slide(opened, index, post = 0) {
  const start = 5 + 2 * index
  const left = opened[start] || 0,
    right = opened[start + 1] || 0
  return hall.travel * (post ? post * (left + right) : left - right)
}
export const forkMask = index => (index === 0 ? 13 : 16) // gold, gears & edge / a friend's signal
// Read the same blend in the optional Brain view and at the pressure plate.
// Negative or exactly balanced leans careful / shy. No gate or choice enters it.
export function forkBalance(index, [bold, curious, close, friendly]) {
  if (!index) return bold - 0.5 - 0.38 * (curious - 0.5) - 0.23 * (close - 0.5)
  return friendly - 0.5 + 0.16 * (curious - 0.5) + 0.19 * (close - 0.5) - 0.09
}
export const validFork = checkpoint => (checkpoint === 1 || checkpoint === 2 ? checkpoint : 0)

// Both the inlay and the clock demonstration follow this center line.
export function footprint(side, i) {
  const dz = 10 - i * 0.5
  const t = Math.max(0, Math.min(1, (10 - Math.abs(dz)) / 6.8))
  return { x: laneX(side) * t * t * (3 - 2 * t), dz }
}
export const facing = [
  { ink: 0x943a27, rim: 0xffaa32, pearl: 0xffef9f },
  { ink: 0x162e78, rim: 0x69dfff, pearl: 0xd6fcff },
  { ink: 0x5b3782, rim: 0xc19afa, pearl: 0xffe0ae },
  { ink: 0x055555, rim: 0x56edbf, pearl: 0xc4fdec },
]
