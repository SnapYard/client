/** Everything an island can have standing on it. The models are in blender/scenery.py and blender/desert.py. */

/** The files in public/assets that hold the models. An island loads the ones it uses. */
export type ModelFile =
  'voyage' | 'scenery' | 'desert' | 'eagle' | 'siege' | 'course' | 'foes' | 'castle' | 'arena' | 'stadium'

/** The three Blender models of each plant use the same choice for drawing and physics. */
export const plantVariant = (tint: number) => Math.floor(tint * 97) % 3

export interface Plant {
  file: ModelFile
  /** Tiles kept clear around it. */
  space: number
  /** How far off it is drawn, and how far off it has a shadow, in meters. */
  far: number
  shadow: number
  /** What you bump into: a cylinder's radius and half its height. */
  trunk?: [number, number]
}
export const SCENERY = {
  pine: { file: 'scenery', space: 3, far: 900, shadow: 162, trunk: [0.34, 3] },
  oak: { file: 'scenery', space: 3, far: 900, shadow: 162, trunk: [0.34, 2] },
  birch: { file: 'scenery', space: 3, far: 900, shadow: 162, trunk: [0.2, 2] },
  bush: { file: 'scenery', space: 0, far: 170, shadow: 68 },
  rock: { file: 'scenery', space: 0, far: 150, shadow: 68, trunk: [0.4, 0.2] },
  boulder: { file: 'scenery', space: 2, far: 900, shadow: 162, trunk: [0.95, 0.6] },
  flower: { file: 'scenery', space: 0, far: 75, shadow: 28 },
  reed: { file: 'scenery', space: 0, far: 110, shadow: 28 },
  palm: { file: 'desert', space: 3, far: 900, shadow: 162, trunk: [0.3, 3] },
  cactus: { file: 'desert', space: 2, far: 420, shadow: 110, trunk: [0.36, 1.1] },
  crag: { file: 'desert', space: 3, far: 900, shadow: 162, trunk: [1.05, 0.9] },
  stone: { file: 'desert', space: 0, far: 170, shadow: 68, trunk: [0.4, 0.2] },
  scrub: { file: 'desert', space: 0, far: 170, shadow: 40 },
  bones: { file: 'desert', space: 3, far: 700, shadow: 162 },
} satisfies Record<string, Plant>
export type SceneryKind = keyof typeof SCENERY

/** Solid shapes in a building's own space: center, then half sizes. */
export type Block = [x: number, y: number, z: number, hx: number, hy: number, hz: number]
export interface BuildingSpec {
  file: ModelFile
  /** Must match the model. */
  blocks?: Block[]
  /** Upright cylinders: middle height, half height, radius. */
  drums?: [y: number, half: number, radius: number][]
  /** Meters of level ground from its middle to each side. */
  foot: number
  /** Nothing grows this close, for round ones. The rest keep a square clear. */
  clear?: number
  /** How light its bricks are, 0 to 1. */
  tint: number
}
/** Solid steps rising toward `dx`, `dz`: how many, how high and deep each is, half their width, and where the foot is. */
const steps = (
  n: number,
  rise: number,
  run: number,
  half: number,
  x: number,
  z: number,
  dx: number,
  dz: number,
): Block[] =>
  Array.from({ length: n }, (_, i) => {
    const h = ((i + 1) * rise) / 2,
      d = (i + 0.5) * run
    return [x + dx * d, h, z + dz * d, dx ? run / 2 : half, h, dz ? run / 2 : half]
  })
/** 44 by 28 studs and 3.36 m high: a wide stair in front, one up each flank from behind, and a wall behind the flag. */
const FORT: BuildingSpec = {
  file: 'arena',
  foot: 13,
  tint: 0.5,
  blocks: [
    [0, 1.68, 0, 7.7, 1.68, 4.9],
    ...steps(12, 0.28, 0.7, 2.45, 0, -13.3, 0, 1),
    [0, 5.88, 4.2, 4.9, 2.52, 0.7],
    ...[-1, 1].flatMap((s): Block[] => [
      ...steps(12, 0.28, 0.7, 1.05, s * 8.75, 9.1, 0, -1),
      [s * 8.75, 1.68, -0.7, 1.05, 1.68, 1.4],
      [s * 6.3, 6, 3.6, 1.4, 6, 1.4],
      [s * 5.075, 3.78, -4.55, 2.625, 0.42, 0.35],
      [s * 7.35, 3.78, -3.15, 0.35, 0.42, 1.05],
      [s * 7.35, 3.78, 1.75, 0.35, 0.42, 1.05],
    ]),
  ],
}
export const BUILDINGS = {
  hall: {
    file: 'desert',
    foot: 4.6,
    tint: 0.54,
    blocks: [
      [0, 2.1, 0, 3.5, 2.1, 2.8],
      [0, 5, 0, 2.2, 0.9, 2.2],
    ],
  },
  tower: {
    file: 'desert',
    foot: 3.4,
    tint: 0.54,
    blocks: [
      [0, 5.25, 0, 1.4, 5.25, 1.4],
      [0, 11.5, 0, 1.75, 1.1, 1.75],
    ],
  },
  dew: {
    file: 'desert',
    foot: 3.4,
    tint: 0.54,
    blocks: [
      [0, 1.05, 0, 1.75, 1.05, 1.75],
      [0, 3.6, 0, 0.4, 1.6, 0.4],
    ],
  },
  gate: {
    file: 'desert',
    foot: 3.4,
    tint: 0.54,
    blocks: [
      [-4.9, 3.6, 0, 1.4, 3.6, 1.4],
      [4.9, 3.6, 0, 1.4, 3.6, 1.4],
      [0, 8, 0, 6.3, 0.8, 1.05],
    ],
  },
  shade: {
    file: 'desert',
    foot: 3.4,
    tint: 0.54,
    blocks: [
      [-1.93, 1.4, -1.93, 0.18, 1.4, 0.18],
      [1.93, 1.4, -1.93, 0.18, 1.4, 0.18],
      [-1.93, 1.4, 1.93, 0.18, 1.4, 0.18],
      [1.93, 1.4, 1.93, 0.18, 1.4, 0.18],
      [0, 2.95, 0, 2.3, 0.12, 2.3],
    ],
  },
  rampart: {
    file: 'castle',
    foot: 5.3,
    tint: 0.5,
    blocks: [
      [0, 3.36, 0, 5.25, 3.36, 1.75],
      [0, 7.14, -1.4, 5.25, 0.42, 0.35],
    ],
  },
  stair: {
    file: 'castle',
    foot: 5,
    tint: 0.5,
    blocks: [...steps(24, 0.28, 0.7, 1.05, -9.45, 0, 1, 0), [8.4, 3.36, 0, 1.05, 3.36, 1.05]],
  },
  bastion: { file: 'castle', foot: 3.5, tint: 0.5, drums: [[6.5, 6.5, 2.8]] },
  gatehouse: {
    file: 'castle',
    foot: 7.2,
    tint: 0.5,
    blocks: [
      [-5.425, 6.1, 0, 1.575, 6.1, 2.8],
      [5.425, 6.1, 0, 1.575, 6.1, 2.8],
      [0, 10.3, 0, 7, 1.9, 2.8],
      [-6.1, 7, -2.6, 1.35, 7, 1.35],
      [6.1, 7, -2.6, 1.35, 7, 1.35],
    ],
  },
  terrace: {
    file: 'castle',
    foot: 18,
    tint: 0.5,
    blocks: [
      [0, 2.1, 0, 17.5, 2.1, 7],
      ...steps(15, 0.28, 0.7, 4.9, 0, -17.5, 0, 1),
      [-11.2, 4.62, -6.65, 6.3, 0.42, 0.35],
      [11.2, 4.62, -6.65, 6.3, 0.42, 0.35],
      ...[-5.215, 5.215].flatMap(x =>
        Array.from({ length: 10 }, (_, i): Block => {
          const h = (0.8 + (i + 0.5) * 0.44) / 2
          return [x, h, -16.95 + i * 1.1, 0.3, h, 0.55]
        }),
      ),
    ],
  },
  keep: {
    file: 'castle',
    foot: 11,
    tint: 0.5,
    blocks: [
      [0, 8, 0, 10.5, 8, 7],
      [0, 20, 0.7, 7, 5.5, 4.9],
      [0, 31, 1.05, 3.85, 6, 3.15],
    ],
  },
  cottage: { file: 'castle', foot: 3.4, tint: 0.5, blocks: [[0, 1.5, 0, 2.8, 1.5, 2.1]] },
  'fort-blue': FORT,
  'fort-red': FORT,
  'fort-green': FORT,
  'fort-yellow': FORT,
  // Solid down to the river bed, so nobody can walk underneath. Each end is 8 steps of a plate.
  bridge: {
    file: 'arena',
    foot: 9,
    tint: 0.5,
    blocks: [
      [0, -1.44, 0, 2.8, 2.56, 3.5],
      ...[-1, 1].flatMap((s): Block[] =>
        Array.from({ length: 8 }, (_, i): Block[] => {
          const h = (i + 1) * 0.14,
            z = s * (8.75 - i * 0.7)
          return [
            [0, h / 2 - 2, z, 2.8, h / 2 + 2, 0.35],
            ...[-2.625, 2.625].map((x): Block => [x, h + 0.35, z, 0.175, 0.35, 0.35]),
          ]
        }).flat(),
      ),
    ],
  },
  cover: { file: 'arena', foot: 2, tint: 0.5, blocks: [[0, 0.72, 0, 1.75, 0.72, 0.35]] },
  pillar: { file: 'arena', foot: 1.2, tint: 0.5, blocks: [[0, 2.2, 0, 0.75, 2.2, 0.75]] },
  lighthouse: {
    file: 'scenery',
    foot: 3.4,
    clear: 7,
    tint: 0.6,
    drums: [
      [0.63, 0.63, 2.45],
      [6, 6, 1.8],
    ],
  },
} satisfies Record<string, BuildingSpec>
export type BuildingKind = keyof typeof BUILDINGS
