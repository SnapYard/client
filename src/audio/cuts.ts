/** One small recording for Four Forts. Times are milliseconds in the original takes.
 * Both the cutter and playback use these boundaries, including the quiet tail of each hit. */
export const CUTS = {
  slice: ['playSteel', 198, 522],
  slash: ['playSteel', 1352, 1600],
  smack: ['playSteel', 2780, 3010],
  crunch: ['playSteel', 7129, 7410],
  nick: ['playSteel', 8737, 9170],
  clang: ['playSteel', 10426, 10812],
  tap: ['playSteel', 12231, 12383],
  splinter: ['playSteel', 14058, 14672],
  flag: ['flagKit', 1831, 2640],
  bolt: ['flagKit', 5401, 5857],
  fabric: ['flagKit', 7254, 7585],
  spring: ['flagKit', 10946, 11302],
  rush: ['flagKit', 12923, 13412],
  slam: ['flagKit', 14931, 15497],
  step: ['fortGear', 99, 314],
  tread: ['fortGear', 364, 525],
  slide: ['fortGear', 6294, 6831],
  brace: ['fortGear', 8061, 8666],
  buckle: ['fortGear', 9760, 10331],
  drop: ['fortGear', 11616, 12152],
  drum: ['flagArena', 3237, 3688],
  pole: ['flagArena', 5883, 6424],
  cheer: ['flagArena', 9014, 10646],
  sole: ['fortGear', 2250, 2463],
  heel: ['fortGear', 2496, 2681],
} as const
export type Cut = keyof typeof CUTS

let ms = 0
export const OFFSETS = {} as Record<Cut, { start: number; length: number }>
for (const name of Object.keys(CUTS) as Cut[]) {
  const [, a, b] = CUTS[name]
  OFFSETS[name] = { start: ms / 1000, length: (b - a) / 1000 }
  ms += b - a
}
