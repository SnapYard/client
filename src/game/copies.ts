import type { SaveData } from '../core/build.ts'
import { understood } from '../core/build/saving.ts'
import { stock } from '../core/pit.ts'
import { fromTheGate, fromTheRock } from '../core/from-the-rock.ts'
import { RISEN, risen } from '../core/sanctuary.ts'
import { Sim } from '../core/sim.ts'
import { Terrain } from '../core/terrain.ts'
import type { Place } from './store.ts'

/**
 * Puts up the pieces that were saved of an island, and those that its destinations have gained since. Says whether `all` the
 * player's pieces are there, and whether nothing at all was lost on us, `whole`. What would start inside the mountain is set down beside its
 * pier, or in front of the gate on top if it was parked where that stands now. `moved` says where that took whoever was on it, and `sea`
 * whether it was to the pier. Throws where it cannot be read.
 */
export function putUp(sim: Sim, { build: saved, stocked, outpost }: Place) {
  const { build } = sim
  build.load(saved!)
  // Pieces that this version does not know are left out.
  const read = build.parts.size >= saved!.parts.length,
    // Only what was left there before the mountain was: whatever a player does at it since is theirs, and stays.
    sea = !stocked?.includes(RISEN),
    moved = clearOf(sea ? fromTheRock : fromTheGate, sim, saved!),
    clear = understood(build, saved!),
    own = [...build.parts.values()].filter(p => !p.kept),
    // A save from before there were other destinations says only that Volcano Island's pieces are up.
    now = risen(sim, stock(sim, stocked ?? (outpost ? ['volcano-island'] : []))),
    // A puzzle that is no more takes along what the player had fixed to it.
    all = read && own.every(p => build.parts.has(p.id))
  return { all, whole: all && clear, stocked: now, moved: moved?.along, sea }
}

/** Whatever goes wrong with it, the island is up: rather in the rock than not at all. */
function clearOf(rock: typeof fromTheRock, sim: Sim, saved: SaveData) {
  try {
    const moved = rock(sim, saved)
    if (moved) sim.build.load(moved.data)
    return moved
  } catch (e) {
    console.warn('Could not take the builds out of the mountain', e)
    sim.build.load(saved)
    return null
  }
}

/** A copy of an island that was put aside, and can be put up. */
export interface Copy {
  text: string
  pieces: number
  whole: boolean
}
/** What came of trying each copy that is there. It takes a moment, and is only done for somebody who has one. */
const tried = new Map<string, Copy | null>()
/**
 * The copy to bring back: the one that the island last changed places with, so that it can always be taken back, or else the
 * one with the most pieces. Each is tried in a world of its own, as the game would put it up.
 */
export function best(
  { build: { rapier }, terrain: { island } }: Sim,
  { texts, last }: { texts: string[]; last?: string },
): Copy | null {
  for (const text of tried.keys()) if (!texts.includes(text)) tried.delete(text)
  const look = (text: string) => {
    let copy = tried.get(text)
    if (copy === undefined) tried.set(text, (copy = attempt(new Sim(rapier, new Terrain(island)), text)))
    return copy
  }
  return (
    (last && look(last)) ||
    texts.map(look).reduce((most, copy) => (copy && copy.pieces >= (most?.pieces ?? 0) ? copy : most), null)
  )
}
function attempt(sim: Sim, text: string): Copy | null {
  try {
    const { whole } = putUp(sim, JSON.parse(text) as Place),
      pieces = sim.build.parts.size
    return pieces ? { text, pieces, whole } : null
  } catch {
    return null
  } finally {
    sim.physics.free()
  }
}
