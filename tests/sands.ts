// A dry world with one destination out in the sand, for the tests about such places.
import { readFileSync } from 'node:fs'
import type { Destination } from '../src/core/destination.ts'
import type { ModelPack } from '../src/core/models.ts'
import { FAR, Terrain } from '../src/core/terrain.ts'

const file = (name: string) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'))
export const shelf = file('sun-shelf') as Destination,
  shrine = file('shrine-models') as ModelPack,
  dry = new Terrain('desert', [shelf]),
  [land] = dry.offshore,
  { mark } = dry.landings[0]
/** The same numbers every time. */
let seed = 7
export const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** A spot in the open sand. */
export const spot = () => {
  for (;;) {
    const x = (random() * 2 - 1) * (FAR - 6),
      z = (random() * 2 - 1) * (FAR - 6)
    if (dry.isWild(x, z)) return { x, z }
  }
}
// oxlint-disable-next-line typescript/no-explicit-any -- these tests break a destination in ways its type forbids
export const changed = (f: (d: any) => void) => {
  const d = structuredClone(shelf)
  f(d)
  return d
}
