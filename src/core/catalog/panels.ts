import { addTo, box, none, prism } from './part.ts'
import type { PartDef } from './types.ts'

/** Windows, fences and thin walls. */
export const PANELS: PartDef[] = []
const part = addTo(PANELS)

part('windscreen-2x4', 'Windshield 2×4×2', 'Panels', 'windscreen', 4, 2, 6, 'screen glass car window', {
  studs: (_x, z) => z === 1,
  density: 60,
  tint: 'Clear',
  shapes: [
    prism(4, [
      [-1, 0],
      [1, 0],
      [1, 0.8],
      [-1, 0.8],
    ]),
    prism(4, [
      [-1, 0.8],
      [-0.6, 0.8],
      [0.6, 6],
      [0.2, 6],
    ]),
    box(4, 1, 5, 6, 0, 0.5),
  ],
})
part('window-1x2', 'Window 1×2×2', 'Panels', 'window', 2, 1, 6, 'glass clear pane', { density: 80 })
part('window-1x4', 'Window 1×4×3', 'Panels', 'window', 4, 1, 9, 'glass clear pane large', { density: 70 })
part('fence-1x4', 'Fence 1×4', 'Panels', 'fence', 4, 1, 6, 'railing grille bars barrier', { density: 70 })
part('panel-1x4', 'Panel 1×4×2', 'Panels', 'panel', 4, 1, 6, 'wall thin side door', {
  studs: none,
  density: 90,
  shapes: [box(4, 1, 0, 1), box(4, 0.24, 1, 6, 0, 0.38)],
})
