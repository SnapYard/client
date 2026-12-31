import type { Category, PartDef } from './catalog.ts'
import { STUD } from './units.ts'

const BUILDS: Category[] = ['Bricks', 'Plates', 'Tiles', 'Slopes', 'Stairs', 'Round', 'Special', 'Panels']
export const isBrickwork = (d: PartDef) => BUILDS.includes(d.category) && !d.game

/** What a piece costs in a match: a coin for each brick's worth of one stud. */
export const price = (d: PartDef) =>
  d.game ? 0 : Math.max(1, Math.round(Math.min(d.volume / (STUD * STUD * 0.42), (d.w * d.d * d.h) / 3)))
