/** What the figure looks like: a small, saveable list of choices. The models are in blender/wardrobe_*.py, the printed ones in render/prints.ts. What there is to choose from is in look/, a file for each part of the body. */
import { ARMOR } from './look/armor.ts'
import { CARRIED } from './look/carried.ts'
import { CLOTHES } from './look/clothes.ts'
import { DESERT } from './look/desert-outfits.ts'
import { DYES, HAIRS, SKINS } from './look/dyes.ts'
import { FACE } from './look/face.ts'
import { HEAD } from './look/head.ts'
import { EVERYDAY } from './look/outfits.ts'
import type { Brief, Choice, Look, Slot, SlotId } from './look/types.ts'

export type { Choice, Cover, Dye, Item, Look, Slot, SlotId, Tab } from './look/types.ts'
export { TABS } from './look/types.ts'
export { DYES, HAIRS, SKINS }

/** In the order the wardrobe shows them. */
export const SLOTS: Slot[] = [...HEAD, ...FACE, ...CLOTHES, ...ARMOR, ...CARRIED]
export const slotOf = new Map(SLOTS.map(s => [s.id, s]))
export const paletteOf = (s: Slot, second = false) =>
  second || s.palette === 'dye' ? DYES : s.palette === 'skin' ? SKINS : HAIRS
export const itemOf = (s: SlotId, id: string) => slotOf.get(s)!.items.find(i => i.id === id)
export const dyeOf = (s: SlotId, c: Choice, second = false) => {
  const p = paletteOf(slotOf.get(s)!, second),
    id = c[second ? 2 : 1]
  return p.find(d => d.id === id) ?? p[0]
}
/** An item in the colors it comes in. */
export const fresh = (s: SlotId, id: string): Choice => {
  const i = itemOf(s, id) ?? slotOf.get(s)!.items[0]
  return [i.id, i.a, i.b]
}

/** Fills in a look from `item main second` notes. Anything left out is bare or plain. */
export const lookOf = (b: Brief) => tidy(outfit(b))
function outfit(b: Brief): Look {
  return Object.fromEntries(
    SLOTS.map(s => {
      const [id, a, c] = (b[s.id] ?? '').split(' '),
        base = fresh(s.id, id || s.items[0].id)
      return [s.id, [base[0], a || base[1], c || base[2]]]
    }),
  ) as Look
}
function dressed(list: [string, Brief][]) {
  return list.map(([name, b]) => ({ name, look: tidy(outfit(b)) }))
}
export const OUTFITS: { name: string; look: Look }[] = dressed(EVERYDAY)
/** Made for the dunes, and offered first there. */
export const DESERT_OUTFITS = dressed(DESERT)
/** Makes any saved or hand-made look safe: unknown items and colors go back to something real. */
export function tidy(raw: unknown): Look {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return Object.fromEntries(
    SLOTS.map(s => {
      const c = Array.isArray(from[s.id]) ? (from[s.id] as unknown[]) : [],
        [id, a, b] = fresh(s.id, typeof c[0] === 'string' ? c[0] : s.items[0].id)
      const real = (v: unknown, second: boolean, or: string) => {
        const p = paletteOf(s, second)
        return p.some(d => d.id === v) ? (v as string) : p.some(d => d.id === or) ? or : p[0].id
      }
      return [s.id, [id, real(c[1], false, a), real(c[2], true, b)]]
    }),
  ) as Look
}
export const startLook = () => structuredClone(OUTFITS[0].look)
export const sameLook = (a: Look, b: Look) => SLOTS.every(s => a[s.id].every((v, i) => v === b[s.id][i]))

/** A surprise that still hangs together: every piece shares two or three colors. */
export function shuffle(random = Math.random): Look {
  const pick = <T>(a: readonly T[]) => a[Math.floor(random() * a.length)],
    chance = (p: number) => random() < p,
    solid = DYES.filter(d => !d.finish),
    metal = DYES.filter(d => d.finish === 'metal')
  const main = pick(solid).id,
    second = pick(solid.filter(d => d.id !== main)).id,
    plate = chance(0.7) ? pick(metal).id : main,
    shine = pick(metal).id,
    hair = pick(HAIRS.slice(0, chance(0.75) ? 9 : 16)).id
  const odds: Partial<Record<SlotId, number>> = {
    head: 0.75,
    hair: 0.92,
    beard: 0.28,
    marks: 0.45,
    eyes: 0.25,
    emblem: 0.5,
    chest: 0.6,
    shoulders: 0.5,
    arms: 0.5,
    legs: 0.5,
    back: 0.75,
    held: 0.5,
  }
  const armor = new Set<SlotId>(['head', 'chest', 'shoulders', 'arms', 'legs', 'held'])
  return tidy(
    Object.fromEntries(
      SLOTS.map(s => {
        const some = s.items.filter(i => i.id !== 'none' && !i.prize),
          i = s.items[0].id === 'none' && !chance(odds[s.id] ?? 0.95) ? s.items[0] : pick(some)
        if (s.id === 'skin') return [s.id, [i.id, pick(SKINS.slice(0, chance(0.8) ? 7 : 16)).id, i.b]]
        if (s.palette === 'hair') return [s.id, [i.id, hair, second]]
        if (s.tab === 'Face' && s.id !== 'eyes') return [s.id, [i.id, i.a, i.b]]
        return [
          s.id,
          armor.has(s.id)
            ? [i.id, plate, chance(0.5) ? shine : second]
            : [i.id, s.id === 'emblem' ? shine : chance(0.6) ? main : second, chance(0.5) ? second : shine],
        ]
      }),
    ),
  )
}
