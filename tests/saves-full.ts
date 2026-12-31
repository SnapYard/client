import { readFileSync } from 'node:fs'
import type { Stored } from '../src/game/store.ts'
import { fromStored } from '../src/game/stored.ts'

/**
 * A browser with something under every key that a player's work is kept under: what the launch build left, a second world, copies that
 * were put aside in both, and the cards with the names of the worlds. The keys are written out, because they are part of the promise:
 * a build that looks for a world under another name has lost it.
 */
const text = (name: string) =>
  fromStored(readFileSync(new URL(`fixtures/saves/launch/${name}.json`, import.meta.url), 'utf8'))
export const SAVE = 'snapyard-3',
  SECOND = 'a1b2c3d4e5',
  NAMES = { first: 'Old one', [SECOND]: 'Rae’s garage' },
  LAUNCH = JSON.parse(text(SAVE)) as Stored
const { island, desert } = LAUNCH.places
/** What is kept of both worlds and of the player, by its key. */
export const FULL: Record<string, string> = {
  [SAVE]: text(SAVE),
  'snapyard-builds': text('snapyard-builds'),
  'snapyard-times': text('snapyard-times'),
  ...(JSON.parse(text('others')) as Record<string, string>),
  'snapyard-lost-desert': JSON.stringify(desert),
  'snapyard-card-first': JSON.stringify({ name: NAMES.first, at: 1_798_400_000_000 }),
  [`snapyard-card-${SECOND}`]: JSON.stringify({ name: NAMES[SECOND], made: 1_798_300_000_000, at: 1_798_410_000_000 }),
  [`snapyard-w-${SECOND}`]: JSON.stringify({
    world: 'desert',
    places: { desert, island: { ...island, stamp: 'second' } },
  }),
  [`snapyard-w-${SECOND}-lost-island`]: JSON.stringify(island),
  [`snapyard-w-${SECOND}-swapped-island`]: '0',
}
/** Everything that is kept but these keys. */
export const allBut = (kept: ReadonlyMap<string, string>, ...keys: string[]) =>
  Object.fromEntries([...kept].filter(([k]) => !keys.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)))
/** The islands under a key, as they are written. */
export const placesIn = (text: string | undefined) => JSON.stringify(JSON.parse(text ?? '{}').places)
