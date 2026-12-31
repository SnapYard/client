/**
 * What an island is made of. Each is a JSON file in islands/: plain data, never code, so that one can be shared
 * between players and opened safely. docs/adding-an-island.md explains every field.
 */
import { islands } from '#places'
import type { Island } from './island/spec.ts'

export { laterOf, modelsOf } from './island/models.ts'
export { roadGap } from './island/road-gap.ts'
export { checkIsland } from './island/sense.ts'
export { GROUNDS, isDry, leadsOut } from './island/spec.ts'
export type {
  BuildingPlace,
  GroundName,
  GroundRule,
  Heights,
  Island,
  NoiseSpec,
  PlantRule,
  Range,
  Where,
} from './island/spec.ts'

/** The places you can go, each file in islands/, in the order the menu shows them: by `order`, then by name. */
export const ISLANDS = islands as Island[]
export const HOME = ISLANDS[0]
export const islandOf = (id: string | undefined) => ISLANDS.find(i => i.id === id) ?? HOME
