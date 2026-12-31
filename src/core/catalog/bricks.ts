import { addTo, none } from './part.ts'
import type { PartDef } from './types.ts'

/** Bricks, plates and tiles. */
export const BRICKS: PartDef[] = []
const part = addTo(BRICKS)

for (const [a, b] of [
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [1, 6],
  [1, 8],
  [2, 2],
  [2, 3],
  [2, 4],
  [2, 6],
  [2, 8],
  [4, 4],
])
  part(`brick-${a}x${b}`, `Brick ${a}×${b}`, 'Bricks', 'box', b, a, 3, 'block basic')
part('brick-1x1x5', 'Pillar 1×1×5', 'Bricks', 'box', 1, 1, 15, 'column post tall tower')
part('brick-1x2x5', 'Tall Brick 1×2×5', 'Bricks', 'box', 2, 1, 15, 'wall column')
for (const [a, b] of [
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [1, 6],
  [1, 8],
  [2, 2],
  [2, 3],
  [2, 4],
  [2, 6],
  [2, 8],
  [2, 12],
  [4, 4],
  [4, 6],
  [4, 8],
  [4, 12],
  [6, 6],
  [6, 8],
  [6, 12],
  [8, 8],
  [8, 16],
  [16, 16],
])
  part(
    `plate-${a}x${b}`,
    `Plate ${a}×${b}`,
    'Plates',
    'box',
    b,
    a,
    1,
    a * b >= 32 ? 'flat base baseplate chassis floor deck' : 'flat thin',
  )
for (const [a, b] of [
  [1, 1],
  [1, 2],
  [1, 4],
  [1, 6],
  [2, 2],
  [2, 4],
  [4, 4],
])
  part(`tile-${a}x${b}`, `Tile ${a}×${b}`, 'Tiles', 'box', b, a, 1, 'smooth flat finish', { studs: none })
part('grille-1x2', 'Grille Tile 1×2', 'Tiles', 'grille', 2, 1, 1, 'vent radiator', { studs: none })
