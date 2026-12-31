// Says what is wrong with the files in islands/, a line for each fault: the file, then the field. Silent when all are sound.
// Usage: npm run places. Vite runs it for `npm run dev`, `npm run build` and the scenes, and tests/places.test.ts for `npm run check`.
import { existsSync } from 'node:fs'
import RAPIER from '@dimforge/rapier3d-compat'
import { thing } from '../src/core/check.ts'
import { checkCrowd, surveyWalks } from '../src/core/destination-crowd.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { surveyIsland } from '../src/core/island-land.ts'
import { checkIsland, type Island } from '../src/core/island.ts'
import { checkModels, farFile, type ModelPack } from '../src/core/models.ts'
import { filesIn, unreadable } from '../src/places/disk.ts'
import { american, british } from '../src/places/spelling.ts'

const faults: string[] = []
/** Checks each file of a folder, and that its name is the one it gives itself. */
function look(folder: string, field: string, check: (v: unknown) => string[]) {
  for (const [path, written] of Object.entries(filesIn(folder))) {
    const v = american(written)
    for (const w of british(written)) faults.push(`${path}: ${w}`)
    const name = path.slice(folder.length + 1, -'.json'.length),
      own = thing(v) ? v[field] : undefined
    let wrong: string[]
    try {
      wrong = check(v)
    } catch (e) {
      // What this one names may be in a file that is broken, and that has been said by now.
      wrong = faults.length ? [] : [`could not be checked: ${(e as Error).message}`]
    }
    if (typeof own === 'string' && own !== name) {
      wrong.push(`${field} is ${own}, and the file is called ${name}. They must be the same`)
      if (existsSync(new URL(`../${folder}/${own}.json`, import.meta.url)))
        wrong.push(`${field} is ${own}, and ${folder}/${own}.json has that already`)
    }
    for (const w of wrong) faults.push(`${path}: ${w.trim()}`)
  }
}
/** The files that are sound by themselves, to hold each other one against. */
const sound = <T>(folder: string, check: (v: unknown) => string[]) =>
  Object.values(filesIn(folder))
    .map(v => american(v))
    .filter(v => {
      try {
        return !check(v).length
      } catch {
        return false
      }
    }) as T[]
const packs = sound<ModelPack>('islands/models', v => checkModels(v, [])),
  islands = Object.values(filesIn('islands'))
    .map(v => american(v))
    .filter(thing) as unknown as Island[],
  destinations = sound<Destination>('islands/destinations', v => checkDestination(v, islands, []))

look('islands/models', 'pack', v => {
  const wrong = checkModels(v, packs)
  if (wrong.length) return wrong
  const { pack } = v as ModelPack,
    // Its models, and beside them what it is seen as from afar, which the game starts with.
    missing = [pack, farFile(pack)].filter(f => !existsSync(new URL(`../public/assets/${f}.glb`, import.meta.url)))
  return missing.map(f => `pack: there is no public/assets/${f}.glb. Run: node blender/build.mjs ${pack}`)
})
// How things stand is only looked at in a file that is right in itself.
look('islands', 'id', v => {
  const wrong = checkIsland(v)
  return wrong.length ? wrong : surveyIsland(v as Island)
})
await RAPIER.init()
look('islands/destinations', 'id', v => {
  const wrong = checkDestination(v, islands, destinations)
  if (wrong.length) return wrong
  const d = v as Destination,
    world = islands.find(i => i.id === d.world)
  return [...checkCrowd(d, RAPIER), ...surveyWalks(d, RAPIER, world)]
})
for (const [path, why] of Object.entries(unreadable)) faults.push(`${path}: is not JSON: ${why}`)
if (faults.length) {
  console.log(faults.join('\n'))
  process.exitCode = 1
}
