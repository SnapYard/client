import { addTo, none } from './part.ts'
import type { PartDef } from './types.ts'

/** The wall of sun paths: its board, its stones, the tiles that join them, and its frame. All lie flat, with their faces up, and are stood on edge with the wall. The models are in `blender/parts_sunwall.py`. */
export const SUNWALL: PartDef[] = []
const part = addTo(SUNWALL)
const tags = 'sun wall temple path puzzle ceremonial inlaid gold '

part('sun-stone', 'Sun Stone 2×2', 'Special', 'sun_stone', 2, 2, 2, tags + 'jewel gem crystal light', {
  tint: 'Blue',
  studs: none,
  mass: 3,
})
for (const long of [2, 4, 6])
  part(`sun-tile-2x${long}`, `Sun Tile 2×${long}`, 'Tiles', 'sun_tile', 2, long, 1, tags + 'smooth channel groove', {
    tint: 'Blue',
    studs: none,
    mass: 0.7 * long,
    channel: [
      [0, 1],
      [0, -1],
    ],
  })
/** Its channel runs from the -z side to the +x side. */
part('sun-tile-corner', 'Sun Tile Corner 2×2', 'Tiles', 'sun_tile_corner', 2, 2, 1, tags + 'smooth channel turn', {
  tint: 'Blue',
  studs: none,
  mass: 1.4,
  channel: [
    [0, -1],
    [1, 0],
  ],
})
for (const [w, d] of [
  [8, 8],
  [8, 6],
  [4, 8],
  [4, 6],
])
  part(
    `sunwall-board-${w}x${d}`,
    `Sun Board ${w}×${d}`,
    'Plates',
    'sunwall_board',
    w,
    d,
    1,
    tags + 'basalt grid base',
    {
      tint: 'Black',
      mass: 0.35 * w * d,
    },
  )
/** These stand with -z up the wall, and the field on the +z side of the edge. */
part('sunwall-edge', 'Sun Wall Edge 4×1', 'Special', 'sunwall_edge', 4, 1, 3, tags + 'frame border trim', {
  tint: 'Teal',
  studs: none,
  mass: 4,
})
part('sunwall-sun', 'Sun Wall Medallion 4×4', 'Special', 'sunwall_sun', 4, 4, 3, tags + 'frame panel disc', {
  tint: 'Teal',
  studs: none,
  mass: 14,
})
part('sunwall-lotus', 'Sun Wall Lotus 4×5', 'Special', 'sunwall_lotus', 4, 5, 3, tags + 'frame panel flower', {
  tint: 'Teal',
  studs: none,
  mass: 17,
})
