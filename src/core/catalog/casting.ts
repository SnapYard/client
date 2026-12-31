import { addTo, box, cyl, none } from './part.ts'
import type { PartDef } from './types.ts'

/** The casting floor of a foundry: the crucible, the plate that is cast from it, the bed of sand that it is poured on, and the frame around that. The models are in `blender/parts_casting.py`. */
export const CASTING: PartDef[] = []
const part = addTo(CASTING)
const tags = 'foundry forge casting furnace iron '

/** A pot on four feet. The metal in it has the color of the piece. Shields on its sides and a plate over its mouth are for the number that a puzzle gives it. */
part(
  'crucible-4x4',
  'Crucible 4×4',
  'Special',
  'crucible',
  4,
  4,
  7,
  tags + 'pot ladle cauldron molten metal lava liquid glow hot fire',
  {
    tint: 'Orange',
    studs: none,
    // One stud under each foot.
    tubes: (x, z) => (x === 0 || x === 3) && (z === 0 || z === 3),
    mass: 60,
    volume: 0.45,
    shapes: [
      cyl(1.78, 0.75, 6.2),
      ...[-1.5, 1.5].flatMap(x => [-1.5, 1.5].map(z => box(0.76, 0.76, 0, 2.6, x, z))),
      box(1.6, 1.6, 6.2, 6.95),
    ],
    signs: { top: { up: 0.958, size: 0.47 }, side: { up: 0.402, out: 0.655, lean: 0.122, size: 0.415 } },
  },
)
part('cast-plate-4x4', 'Cast Plate 4×4', 'Tiles', 'cast_plate', 4, 4, 1, tags + 'metal ingot slab smooth floor satin', {
  tint: 'Orange',
  studs: none,
  mass: 9,
})
part('mould-bed-4x4', 'Mold Bed 4×4', 'Plates', 'mould_bed', 4, 4, 1, tags + 'sand flask mold base board', {
  tint: 'Dark Gray',
  mass: 6,
})
/** The edge lies with the bed on its +z side. The corner is the same all around. */
part(
  'casting-edge-4x1',
  'Casting Edge 4×1',
  'Special',
  'casting_edge',
  4,
  1,
  2,
  tags + 'frame border trim flask rail',
  {
    tint: 'Black',
    studs: none,
    mass: 5,
  },
)
part(
  'casting-corner-1x1',
  'Casting Edge Corner',
  'Special',
  'casting_corner',
  1,
  1,
  2,
  tags + 'frame border trim flask',
  {
    tint: 'Black',
    studs: none,
    mass: 1.5,
  },
)
