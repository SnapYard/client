import type * as THREE from 'three'
import { MODELS, type BakedLight } from '../core/models.ts'
import type { Assets, Piece } from './assets.ts'
import type { BakedFiles } from './baked.ts'

/** How what comes after the start is fetched and read. Each `fetch` has asked more than once by the time it fails. */
interface Ways {
  fetchModels(pack: string): Promise<THREE.Object3D[]>
  fetchLight(light: BakedLight): Promise<BakedFiles>
  nameOf(node: THREE.Object3D): string
  piecesOf(node: THREE.Object3D): Piece[]
}

/** The light of a pack's landmark, if it has any. */
export const packLight = (pack: string) => MODELS.find(m => m.pack === pack)?.light

/** Without its light a landmark is drawn like any other: plainer, but there. */
export const unlit = (e: unknown) => {
  console.error('No baked light:', e)
  return null
}

/** `Assets.ensurePack`: it puts what comes into `scenery` and `baked`, and keeps `later` and `owed` up to date. */
export function packs(into: Pick<Assets, 'scenery' | 'baked' | 'later' | 'owed'>, ways: Ways) {
  const { scenery, baked, later, owed } = into,
    { fetchModels, fetchLight, nameOf, piecesOf } = ways,
    coming = new Map<string, Promise<void>>()
  const keep = (files: BakedFiles) => baked.set(files.light.of[0].site, files)
  async function whole(pack: string) {
    const lit = packLight(pack),
      [nodes, light] = await Promise.all([fetchModels(pack), lit ? fetchLight(lit).catch(unlit) : null])
    // A model at a time, with the picture drawn in between: all at once they hold it up for several frames. What it
    // looks like from afar is here from its own file, and whatever is drawn with that stays as it is.
    const made: [string, Piece[]][] = []
    let since = performance.now()
    for (const node of nodes) {
      if (scenery.has(nameOf(node))) continue
      made.push([nameOf(node), piecesOf(node)])
      if (performance.now() - since < 4) continue
      await new Promise(requestAnimationFrame)
      since = performance.now()
    }
    for (const [k, v] of made) scenery.set(k, v)
    if (light) keep(light)
    else if (lit) owed.add(pack)
    later.delete(pack)
  }
  async function light(pack: string) {
    // To the back of the line, so that one whose light never comes does not keep the others from theirs.
    owed.delete(pack)
    owed.add(pack)
    keep(await fetchLight(packLight(pack)!))
    owed.delete(pack)
  }
  return (pack: string) => {
    if (!later.has(pack) && !owed.has(pack)) return Promise.resolve()
    let on = coming.get(pack)
    if (!on) {
      on = (later.has(pack) ? whole(pack) : light(pack)).finally(() => coming.delete(pack))
      coming.set(pack, on)
    }
    return on
  }
}
