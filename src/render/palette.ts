import { GROUNDS, type Island } from '../core/island.ts'
import { Ground } from '../core/terrain.ts'

/** What each kind of ground looks like, in the world and on the map. */
export const paletteFor = (i: Island): Record<number, number[]> =>
  Object.fromEntries(
    GROUNDS.map(g => [
      Ground[(g[0].toUpperCase() + g.slice(1)) as keyof typeof Ground],
      i.colors[g].map(c => parseInt(c.slice(1), 16)),
    ]),
  )
