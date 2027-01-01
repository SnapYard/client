import { tidyName } from '../core/kit.ts'
import { fromStored, toStored } from './stored.ts'

/**
 * A player's worlds: every island's builds together, under a name. The page calls one a world. Here it is a realm, because `world` in
 * the code is already an island's id, and an open game on the relay.
 *
 * The first is what a browser kept before there were others: under the same key, in the same format, together with what belongs to the
 * player in every world. Nothing about it was changed, so a page from before works on it as ever, and sees nothing of the others.
 */
/** Optional test entrance keeps island builds and the active world separate. */
export const playYard =
  import.meta.env?.DEV === true &&
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).get('pip') === '1'
const prefix = playYard ? 'snapyard-preview-' : 'snapyard-'
export const FIRST = 'first',
  /** How many worlds a player may make. */
  MOST = 4,
  /** What the first world is kept under, and the clothes, bar and settings that all of them share. */
  SAVE = prefix + '3',
  /** An island that could not be read, by its id, so that it is not lost under a new one. */
  LOST = prefix + 'lost-',
  /** Which of the copies of an island last changed places with it, by the island's id, until another is put aside. */
  SWAPPED = prefix + 'swapped-',
  /** An island as it stood before others came to it, by its id, and when they did: see before.ts. */
  BEFORE = prefix + 'before-',
  VISIT = prefix + 'visit'
/** Each world has a card of its own with its name, so that two tabs never write over one another's. */
const CARD = prefix + 'card-',
  OTHER = prefix + 'w-',
  /** The world that is open: in this tab, and the last one in any for a tab that is new. */
  OPEN = prefix + 'world',
  TRIAL = prefix + 'trial',
  /** A new world needs so many characters free, or it would soon stop the others from being saved. Its islands take 113,000 before anything is built. */
  ROOM = 300_000
/**
 * What is noted about a world itself, beside its islands. A new thing goes here, and has to be optional: older cards do not have it. Whoever
 * changes a card writes the rest of it back as it was (`rename`, `touch`), so nothing that a newer version adds is lost.
 */
interface Card {
  name?: string
  /** When it was made, and when somebody last played in it. */
  made?: number
  at?: number
  /** The first world was deleted. Its key stays, for the player's own things. */
  gone?: boolean
  /** It was made for a party whose leader did not say where to play. The next such party may use it again. */
  unasked?: boolean
}
export interface Realm {
  id: string
  name: string
  /** When it was last played in, or 0. */
  at: number
}

/** Where a world is kept. */
export const fileOf = (id: string) => (id === FIRST ? SAVE : OTHER + id)
export const lostOf = (id: string, island: string) => (id === FIRST ? LOST : `${OTHER}${id}-lost-`) + island
export const swappedOf = (id: string, island: string) => (id === FIRST ? SWAPPED : `${OTHER}${id}-swapped-`) + island
export const beforeOf = (id: string, island: string) => (id === FIRST ? BEFORE : `${OTHER}${id}-before-`) + island
export const visitOf = (id: string) => (id === FIRST ? VISIT : `${OTHER}${id}-visit`)

export const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
export function look(key: string): unknown {
  try {
    return JSON.parse(got(key) ?? 'null')
  } catch {
    return null // damaged, or no storage
  }
}
/** What the browser has under a key, with our names for things. */
export function got(key: string) {
  const text = localStorage.getItem(key)
  return text && fromStored(text)
}
export function keep(key: string, text: string) {
  try {
    localStorage.setItem(key, toStored(text))
    return true
  } catch {
    return false
  }
}
export function keysFrom(start: string) {
  const all: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(start)) all.push(key)
    }
  } catch {
    // no storage: nothing there
  }
  return all
}
const cardOf = (id: string): Card => {
  const card = look(CARD + id)
  return plain(card) ? card : {}
}
export const islandsIn = (id: string) => {
  const file = look(fileOf(id))
  return plain(file) && plain(file.places) ? Object.entries(file.places) : []
}
const idsOfOthers = () =>
  keysFrom(CARD)
    .map(k => k.slice(CARD.length))
    .filter(id => /^[a-z0-9]{10}$/.test(id))
/**
 * The first world stays until it is deleted, and is there again if a page from before there were several saves an island in it after that,
 * or if nothing else is left.
 */
const firstIsThere = () => !cardOf(FIRST).gone || islandsIn(FIRST).length > 0 || !idsOfOthers().length
/** Whether there is a world by this id. A card that cannot be read is still the card of one. */
export function exists(id: string) {
  if (id === FIRST) return firstIsThere()
  try {
    return got(CARD + id) !== null
  } catch {
    return false
  }
}
/** The player's worlds, the one last played in first. There is always one. */
export function realms(): Realm[] {
  const ids = [...idsOfOthers(), ...(firstIsThere() ? [FIRST] : [])]
  const number = (v: unknown) => (Number.isFinite(v) ? (v as number) : 0)
  return ids
    .map(id => {
      const { name, made, at } = cardOf(id)
      return {
        id,
        name: (typeof name === 'string' && tidyName(name)) || (id === FIRST ? 'My world' : 'World'),
        at: number(at),
        since: number(at) || number(made),
      }
    })
    .sort((a, b) => b.since - a.since)
    .map(({ since: _, ...r }) => r)
}
export const nameOf = (id: string) => realms().find(r => r.id === id)?.name ?? ''
/** What cannot be read of a world is copied to names that begin so. Of the first it stays when that is deleted. */
const unreadOf = (id: string) => (id === FIRST ? [] : keysFrom(`${fileOf(id)}-unread`))
/** Whether somebody has fitted anything at a bench. Those that nobody touched are saved as well, with nothing in any socket. */
const fitted = (job: string, { design }: Record<string, unknown>) =>
  Array.isArray(design) && (job === 'delivery' ? design.length > 0 : design.some(Boolean))
/**
 * All that would be gone with a world: how many pieces stand on each island, how many jobs are done and how many begun at the benches, the
 * copies that were put aside, and whether some of it cannot be read. `bare` is one in which nothing was ever kept.
 */
export function standing(id: string) {
  const pieces: Record<string, number> = {},
    copies = keysFrom(lostOf(id, '')).length,
    file = look(fileOf(id)),
    places = plain(file) ? file.places : undefined
  let jobs = 0,
    begun = 0,
    there = false,
    unread = unreadOf(id).length > 0
  try {
    there = !!got(fileOf(id))
  } catch {
    // no storage
  }
  if (there && (!plain(file) || (places !== undefined && !plain(places)))) unread = true
  for (const [island, place] of Object.entries(plain(places) ? places : {})) {
    if (!plain(place)) {
      unread = true
      continue
    }
    if (plain(place.build) && Array.isArray(place.build.parts)) pieces[island] = place.build.parts.length
    for (const [job, b] of Object.entries(plain(place.engineering) ? place.engineering : {}))
      if (!plain(b)) continue
      else if (Number(b.stars) > 0) jobs++
      else if (fitted(job, b)) begun++
  }
  // The first world's file is there for the clothes and settings too.
  const bare = !copies && !unread && (id === FIRST ? !Object.keys(plain(places) ? places : {}).length : !there)
  return { pieces, jobs, begun, copies, unread, bare }
}
/** Whether something was put aside in a world, or of the whole of it. */
export const hasCopies = (id: string) =>
  keysFrom(lostOf(id, '')).length > 0 || keysFrom(`${fileOf(id)}-unread`).length > 0
/** Whether anything of an island was ever kept in a world. */
export const begun = (id: string) => islandsIn(id).length > 0

/** The world that this tab has open: its own, or the last one chosen in any tab, as long as that is there. The tab then keeps to it. */
export function chosen() {
  const id = lastOpen()
  stay(id)
  return id
}
function lastOpen() {
  const all = realms()
  let id = (all.find(r => r.id === FIRST) ?? all[0]).id
  for (const store of ['localStorage', 'sessionStorage'] as const)
    try {
      const last = globalThis[store].getItem(OPEN)
      if (all.some(r => r.id === last)) id = last!
    } catch {
      // no storage of that kind
    }
  return id
}
function stay(id: string) {
  try {
    sessionStorage.setItem(OPEN, id)
    return true
  } catch {
    return false
  }
}
/** Whoever picks a world has made it their own: no party that nobody answers for gets it again. */
export function claim(id: string) {
  const { unasked, ...card } = cardOf(id)
  if (unasked) keep(CARD + id, JSON.stringify(card))
}
/** Says whether the page that loads next will know. */
export function choose(id: string) {
  claim(id)
  keep(OPEN, id)
  if (!stay(id))
    try {
      // What this tab had goes before what all tabs share.
      sessionStorage.removeItem(OPEN)
    } catch {
      // no storage of that kind
    }
  return lastOpen() === id
}

/** Takes away the text that tries for room. A page that goes in the middle of trying leaves it, so each page does this first of all. */
export function endTrial() {
  try {
    localStorage.removeItem(TRIAL)
  } catch {
    // no storage
  }
}
/** Whether so many characters more would fit. */
export function roomFor(characters: number) {
  const room = keep(TRIAL, 'x'.repeat(characters))
  endTrial()
  return room
}
/** Why no world can be made, or an empty text. */
export function noMore() {
  const n = realms().length
  if (n > MOST) return `You have ${n} worlds, and ${MOST} is the most. Delete ${n - MOST + 1} to make another`
  if (n === MOST) return `${MOST} worlds is the most. Delete one to make another`
  return roomFor(ROOM)
    ? ''
    : n > 1
      ? 'No room in this browser for another world. Delete one to make another'
      : 'No room in this browser for another world'
}
const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map(n => (n % 36).toString(36)).join('')
/** Puts up the card of a world. Whether it is kept. The first gets one beside it, which says that somebody has played there until now. */
export function enter(id: string, name: string, unasked = false) {
  const now = Date.now(),
    alone = !keysFrom(CARD).length && begun(FIRST)
  if (!keep(CARD + id, JSON.stringify({ name, made: now, ...(unasked && { unasked }) } satisfies Card))) return false
  if (alone) keep(CARD + FIRST, JSON.stringify({ at: now } satisfies Card))
  return true
}
/**
 * Makes a world and gives its id, or an empty text where there is no more room for one. A party's is always made, one more than the most if
 * need be: else the only way to play would be in a world that its leader had not offered. It may then have no card yet, see `openRealm`.
 */
export function make(name: string, party = false) {
  if (!party && noMore()) return ''
  const id = newId()
  return enter(id, name) || party ? id : ''
}
/**
 * The world for a party whose leader did not say where to play. At the most worlds it is one that such a party had before, if there is one:
 * so there is never more than one beyond the most, whoever built in it. Below that it is a new one, by this name.
 */
export function makeUnasked(name: string) {
  const id = again() || newId()
  if (!exists(id)) enter(id, name, true)
  return id
}
const again = () => (realms().length < MOST ? '' : (realms().find(r => cardOf(r.id).unasked)?.id ?? ''))
/** The name of the world that such a party would get. */
export const unaskedName = (name: string) => nameOf(again()) || name
/** A name makes a world the player's own, like any other. */
export function rename(id: string, name: string) {
  const { unasked: _, ...card } = cardOf(id)
  return exists(id) && keep(CARD + id, JSON.stringify({ ...card, name: tidyName(name) }))
}
/** Notes that somebody plays in a world. Who has only the first one needs no card for it. */
export function touch(id: string) {
  const card = cardOf(id),
    now = Date.now()
  if (Math.abs(now - (card.at ?? 0)) < 60_000 || (id === FIRST && !keysFrom(CARD).length)) return
  const { gone: _, ...rest } = card
  keep(CARD + id, JSON.stringify({ ...rest, at: now }))
}
/** Deletes a world with all that is kept of it. Never the last one. A tab that has it open finds out when it saves. */
export function remove(id: string) {
  if (realms().length < 2 || !exists(id)) return false
  try {
    if (id === FIRST && !removeFirst()) return false
    for (const start of id === FIRST ? [LOST, SWAPPED, BEFORE, VISIT] : [OTHER + id])
      for (const key of keysFrom(start)) localStorage.removeItem(key)
    if (id !== FIRST) localStorage.removeItem(CARD + id)
    // Diary entries and den coordinates belong to this world. The Heart,
    // lessons and shelf belong to the player, just like the wardrobe.
    for (const key of keysFrom(playYard ? 'snapyard.heart.preview.1.' : 'snapyard.lost-heart.1.')) {
      if (key.endsWith('.yard.' + id)) localStorage.removeItem(key)
    }
  } catch {
    return false
  }
  return true
}
/**
 * Takes the islands out of the first world's file: the clothes, bar and settings in it are the player's in every world. All or nothing. The
 * card is first, because the world is there as long as it has an island. Where there is no room for the card, the islands make some.
 */
function removeFirst() {
  const all = look(SAVE),
    had = got(SAVE),
    card = got(CARD + FIRST),
    mark = () => keep(CARD + FIRST, JSON.stringify({ gone: true } satisfies Card)),
    empty = () => all === null || (plain(all) && keep(SAVE, JSON.stringify({ ...all, places: {} })))
  if (mark()) {
    if (empty()) return true
    if (card === null) localStorage.removeItem(CARD + FIRST)
    else keep(CARD + FIRST, card)
    return false
  }
  if (!empty()) return false
  if (mark()) return true
  if (had !== null) keep(SAVE, had)
  return false
}
/** Keeps islands as a world of their own. Its id, or an empty text where there is no room for them: then nothing is left of it. */
export function adopt(name: string, island: string, places: object) {
  const id = make(name, true)
  if (exists(id) && keep(OTHER + id, JSON.stringify({ world: island, places }))) {
    touch(id)
    return id
  }
  try {
    localStorage.removeItem(CARD + id)
  } catch {
    // no storage
  }
  return ''
}
