import { beforeOf, exists, fileOf, got, islandsIn, keep, keysFrom, look, plain, roomFor, visitOf } from './realm.ts'
import { newStamp, openHere, read } from './store.ts'

/**
 * A world as it stood before others came to it. Whoever is let in can take anything apart, and what they leave is saved over what was
 * there. So each island that others come to is copied first, beside the world: one copy of each, that no save during the visit reaches.
 * A visit lasts from the first who comes until the world has been closed to others for `PAUSE`, and a match that its party plays is part of it. Who comes back sooner, after the page
 * loaded again for instance, is still on the same visit: else what they had broken would take the place of the copy.
 */
export const PAUSE = 30 * 60_000
/**
 * So many characters have to stay free beside a copy, about a fifth of what a browser keeps for a site: else there is none. What somebody
 * builds next matters more than a copy, which must not be why it cannot be saved.
 */
const SPARE = 1_000_000
interface Visit {
  /** When the first of them came, and when the island was last open to them. */
  at: number
  seen: number
}
const visitIn = (id: string): Visit | null => {
  const v = look(visitOf(id))
  return plain(v) && Number.isFinite(v.at) && Number.isFinite(v.seen) ? (v as unknown as Visit) : null
}
/** The islands that were copied, with what they are kept under and their text. */
const copiesIn = (id: string) =>
  keysFrom(beforeOf(id, '')).map(key => ({
    key,
    island: key.slice(beforeOf(id, '').length),
    text: got(key) ?? '',
  }))
type Copies = ReturnType<typeof copiesIn>
const drop = (all: Copies) => all.forEach(c => localStorage.removeItem(c.key))
const putBack = (all: Copies) => all.forEach(c => keep(c.key, c.text))

/** Whether the visit that a world has a copy from before of goes on: not where that copy is of an earlier visit, and only had to stay. */
export function isOn(id: string) {
  const visit = visitIn(id)
  return !!visit && Math.abs(Date.now() - visit.seen) < PAUSE && copiesIn(id).length > 0
}
/**
 * Copies an island of the world that is open, as it is saved now, before anybody else can change it. The copies of an earlier visit go.
 * Whether what others do can be taken back: where there is no room for the copy, all stays as it was.
 */
export function setAside(island: string) {
  const id = openHere()
  try {
    const place = read().places?.[island],
      was = visitIn(id),
      now = Date.now(),
      had = copiesIn(id),
      goesOn = !!was && isOn(id),
      key = beforeOf(id, island),
      visit: Visit = { at: goesOn ? was.at : now, seen: now }
    if (!place || !exists(id)) return false
    if (goesOn && had.some(c => c.key === key)) return keep(visitOf(id), JSON.stringify(visit))
    if (!goesOn) drop(had)
    if (keep(key, JSON.stringify(place)) && roomFor(SPARE) && keep(visitOf(id), JSON.stringify(visit))) return true
    localStorage.removeItem(key)
    if (!goesOn) putBack(had)
  } catch {
    // no storage
  }
  return false
}
/** Notes that a world is open to others still. */
export function goesOn(id: string) {
  const visit = visitIn(id)
  if (visit && exists(id)) keep(visitOf(id), JSON.stringify({ ...visit, seen: Date.now() } satisfies Visit))
}
/**
 * When the visit began that a world has a copy from before of, or null without one. It is 0 where there is no note of the visit, because the
 * page went before it was written: the copy is good even so.
 */
export const keptAt = (id: string) => (keysFrom(beforeOf(id, '')).length ? (visitIn(id)?.at ?? 0) : null)

const piecesOf = (place: unknown) =>
  plain(place) && plain(place.build) && Array.isArray(place.build.parts) ? place.build.parts.length : 0
/** The islands that would go back, with how many pieces stood there and how many do now. */
export function changes(id: string) {
  const now = Object.fromEntries(islandsIn(id))
  return copiesIn(id).map(({ key, island }) => ({ island, was: piecesOf(look(key)), now: piecesOf(now[island]) }))
}
/**
 * Puts the copied islands back where they are saved. The others were not visited, and stay as they are. It is all or nothing, and the copy
 * is used up. A tab that has one of the islands open tells by the stamp that it is not the one it had, and saves nothing over it.
 */
export function restore(id: string) {
  try {
    const copies = copiesIn(id),
      file = look(fileOf(id))
    if (!copies.length || !exists(id) || !plain(file)) return false
    const places = { ...(plain(file.places) ? file.places : {}) }
    for (const { island, text } of copies) {
      const place: unknown = JSON.parse(text)
      if (!plain(place)) return false
      places[island] = { ...place, stamp: newStamp() }
    }
    const text = JSON.stringify({ ...file, places })
    if (!keep(fileOf(id), text)) {
      // There is no room for both.
      drop(copies)
      if (!keep(fileOf(id), text)) {
        putBack(copies)
        return false
      }
    }
    forget(id)
    return true
  } catch {
    return false
  }
}
/** Deletes the copy. */
export function forget(id: string) {
  try {
    drop(copiesIn(id))
    localStorage.removeItem(visitOf(id))
  } catch {
    // no storage
  }
}
