import type * as THREE from 'three'
import { RAIDERS, HEROES } from '../core/heroes.ts'
import { staff } from '../core/engineering/crew.ts'
import { destinationsOf } from '../core/destination-list.ts'
import type { Island } from '../core/island.ts'
import { CLOTHES } from '../core/look/files.ts'
import { DESERT_OUTFITS, lookOf, OUTFITS, type Look } from '../core/look.ts'
import type { Assets, Piece } from './assets.ts'
import { worn } from './dress.ts'
import { clothOf } from './figure/clothes.ts'
import { limbs } from './figure/joints.ts'

/** What is in each file of clothes, as the build read it from the files: see `wardrobe.ts` beside `vite.config.ts`. */
export type Holdings = Record<string, string[]>
/** Seconds before what did not come is asked for again: as long as for a destination. */
const AGAIN = 20

/** The files that have the clothes of these looks. Dressing somebody asks for models by name: here it is only heard what it asks for. */
export function filesOf(looks: Look[], holds: Holdings): string[] {
  const asked = new Set<string>(),
    wardrobe = { get: (name: string) => void asked.add(name.split('@')[0]) },
    nobody = { figure: new Map(), wardrobe } as unknown as Assets
  for (const l of looks) worn(nobody, l, true)
  // Gear is everybody's: a rider's winches are on every figure.
  return CLOTHES.filter(kind => !holds[kind] || holds[kind].some(name => name.startsWith('gear/') || asked.has(name)))
}
/** Whoever an island draws as soon as it starts, apart from the players. Nothing if that is not written down where it can be asked. */
function there(island: Island): Look[] | null {
  if (island.football) return null
  if (island.battle) return (island.battle.contest ? RAIDERS : HEROES).map(h => h.look)
  return island.engineering ? staff.map(s => s.look) : []
}
/** Who lives at the destinations of an island, each with the outfit they give. */
const residents = (island: Island) =>
  destinationsOf(island)
    .flatMap(d => d.people ?? [])
    .flatMap(p => [p.look, ...(p.quest ? [p.quest.reward.look] : [])])
    .map(lookOf)

/**
 * The files that a start waits for, and the others in the order in which they are fetched after it: first what those who live here
 * wear, and then what most of the ready-made outfits have something from. `own` is what the player has on. Without it, or if the
 * build did not say what is in the files, the start waits for all of them.
 */
export function packed(island: Island, own?: Look, holds: Holdings | null = built()): [now: string[], later: string[]] {
  const others = there(island)
  if (!own || !others || !holds) return [CLOTHES, []]
  const now = filesOf([own, ...others], holds),
    uses = [...OUTFITS, ...DESERT_OUTFITS].flatMap(o => filesOf([o.look], holds)),
    often = (kind: string) => uses.filter(k => k === kind).length,
    order = [...filesOf(residents(island), holds), ...[...CLOTHES].sort((a, b) => often(b) - often(a))]
  return [now, [...new Set(order)].filter(kind => !now.includes(kind))]
}
const built = (): Holdings | null => (typeof __WARDROBE__ === 'undefined' ? null : __WARDROBE__)

/** How a file is fetched, and how what is in it is read. A `fetch` has asked more than once by the time it fails. */
interface Ways {
  fetch(kind: string): Promise<{ scene: THREE.Object3D }>
  nameOf(node: THREE.Object3D): string
  piecesOf(node: THREE.Object3D): Piece[]
  wait?(seconds: number): Promise<void>
}
const pause = (seconds: number) => new Promise<void>(done => setTimeout(done, seconds * 1000))

/** The clothes that are here, and those still to come. Nobody is dressed in a look before `has` says that all of it is here. */
export class Closet {
  /** The models, as `slot/item@bone`. */
  readonly models = new Map<string, Piece[]>()
  /** The files still to come, the next one first. */
  readonly later: Set<string>
  private readonly holds: Holdings
  private readonly ways: Ways
  private readonly coming = new Map<string, Promise<boolean>>()
  private readonly known = new WeakMap<Look, string[]>()
  private fitting: Promise<unknown> = Promise.resolve()
  constructor(later: string[], ways: Ways, holds = built() ?? {}) {
    this.later = new Set(later)
    this.ways = ways
    this.holds = holds
  }
  /** Whether all of a look is here, or without one all there is to wear. */
  has(...looks: Look[]) {
    return !this.missing(looks).length
  }
  private missing(looks: Look[]) {
    if (!this.later.size) return []
    const need = looks.length ? new Set(looks.flatMap(l => this.needs(l))) : this.later
    return [...need].filter(kind => this.later.has(kind))
  }
  /** The files of one look, worked out once: some ask in every picture. */
  private needs(l: Look) {
    let files = this.known.get(l)
    if (!files) this.known.set(l, (files = filesOf([l], this.holds)))
    return files
  }
  /**
   * Once `has` is true of these looks. What is missing is fetched at once, ahead of the rest. If it does not come, `failed` hears
   * of it, and it is asked for again until it does.
   */
  async ready(looks: Look[] = [], failed?: () => void) {
    for (let need = this.missing(looks); need.length; need = this.missing(looks)) {
      const came = await Promise.all(need.map(kind => this.fetch(kind)))
      if (came.every(Boolean)) continue
      failed?.()
      await this.wait()
    }
  }
  /** Fetches the rest, one file at a time, so that the game goes on evenly meanwhile. */
  async rest() {
    while (this.later.size) {
      for (const kind of [...this.later]) await this.fetch(kind)
      if (this.later.size) await this.wait()
    }
  }
  /**
   * Makes the cloth of a look, and cuts the rest to the joints that it bends at, a few at a time: whoever puts it on after that
   * takes much less of a picture's time. One look after another, and never two people dressed in one picture.
   */
  fit(look: Look) {
    const work = async () => {
      const clothes = worn({ figure: new Map(), wardrobe: this.models } as unknown as Assets, look, true)
      clothOf(clothes)
      await new Promise(requestAnimationFrame)
      let since = performance.now()
      for (const w of clothes) {
        limbs(w)
        if (performance.now() - since < 4) continue
        await new Promise(requestAnimationFrame)
        since = performance.now()
      }
      await new Promise(requestAnimationFrame)
    }
    // This only saves time: if it goes wrong, that look is put on all the same, and so are those after it.
    return (this.fitting = this.fitting
      .then(work)
      .catch((e: unknown) => console.error('Clothes were not made ahead:', e)))
  }
  private wait() {
    return (this.ways.wait ?? pause)(AGAIN)
  }
  /** Whether it came. */
  private fetch(kind: string) {
    let on = this.coming.get(kind)
    if (!on) {
      on = this.bring(kind)
        .then(
          () => true,
          (e: unknown) => {
            console.error(`The clothes in ${kind} did not come:`, e)
            return false
          },
        )
        .finally(() => this.coming.delete(kind))
      this.coming.set(kind, on)
    }
    return on
  }
  private async bring(kind: string) {
    if (!this.later.has(kind)) return
    const { scene } = await this.ways.fetch(kind),
      made: [string, Piece[]][] = []
    // A few models at a time, with the picture drawn in between, as with a destination's (late.ts).
    let since = performance.now()
    for (const node of scene.children) {
      made.push([this.ways.nameOf(node), this.ways.piecesOf(node)])
      if (performance.now() - since < 4) continue
      await new Promise(requestAnimationFrame)
      since = performance.now()
    }
    // All at once: nobody finds half of a file.
    for (const [name, pieces] of made) this.models.set(name, pieces)
    this.later.delete(kind)
  }
}
