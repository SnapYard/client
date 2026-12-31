import { isColor } from '../core/catalog.ts'
import { isScore, type Score } from '../core/course.ts'
import { type KeptFort, PLACES } from '../core/kept-fort.ts'
import { isKit, type Kit } from '../core/kit.ts'
import { type Look, tidy } from '../core/look.ts'
import type { Sim } from '../core/sim.ts'
import { tidyPerson } from '../net/messages.ts'
import type { Settings } from '../ui/ui.ts'
import { chosen, endTrial, enter, exists, fileOf, FIRST, got, keep, lostOf, SAVE, swappedOf, touch } from './realm.ts'

/** Personal builds, scores and names have their own keys. The worlds are in realm.ts. */
const BUILDS = 'snapyard-builds',
  FORTS = 'snapyard-forts',
  DISCOVERY = 'snapyard-found-',
  NAME = 'snapyard-name',
  /** The best times on this computer, by island and course. They are kept apart from the island, so clearing it leaves them alone. */
  TIMES = 'snapyard-times',
  /** Whether somebody is signed in here, so that others need not fetch what signing in takes. */
  SIGNED = 'snapyard-signed',
  /** After the name of a key: what was in it that could not be read, so that the next save does not take its place. */
  UNREAD = '-unread',
  BROWSER = 'snapyard-browser',
  HOSTING = 'snapyard-hosting',
  STARTING = 'snapyard-starting'

export interface Place {
  engineering?: import('../core/engineering.ts').Book
  /** The destinations whose own pieces have been put up here. What was done to them since is kept. */
  stocked?: string[]
  /** How a save said that of Volcano Island before there were others. */
  outpost?: boolean
  build?: ReturnType<Sim['build']['save']>
  at?: number[]
  yaw?: number
  /** The seat we were in. */
  seat?: number
  /** Another one for each time that somebody has played here and it was saved, so that a tab can tell whose save this is. */
  stamp?: string
}
/** All that is saved in one go. A new thing goes here and in `BELONGS`, and has to be optional to read: older saves do not have it. */
export interface Stored {
  world: string
  places: Record<string, Place>
  slots: { id: string; color: number }[]
  settings: Settings
  look: Look
  outfits: Look[]
}
/** Whether a thing is another in each world, or the player's in all of them. The first world's key has both, the others' keys only their own. */
const BELONGS: Record<keyof Stored, 'world' | 'player'> = {
  world: 'world',
  places: 'world',
  slots: 'player',
  settings: 'player',
  look: 'player',
  outfits: 'player',
}
export const FIELDS = Object.keys(BELONGS) as (keyof Stored)[]
type Islands = Pick<Partial<Stored>, 'world' | 'places'>
/** What belongs to a world, and the rest, with whatever a newer version has beside it. */
function parted(all: Partial<Stored>) {
  const islands: Record<string, unknown> = {},
    ours: Record<string, unknown> = { ...all }
  for (const f of FIELDS)
    if (BELONGS[f] === 'world') {
      islands[f] = all[f]
      delete ours[f]
    }
  return { islands: islands as Islands, ours: ours as Partial<Stored> }
}
/** What was set here before, over what suits a device where nothing was: full shadows are more than many a phone can do. */
export const startSettings = (set: Partial<Settings> | undefined, touch: boolean): Settings => ({
  quality: touch ? 'medium' : 'high',
  sound: true,
  music: true,
  emoteFX: true,
  breakage: true,
  ...set,
})
endTrial()
/** The world that this tab plays in, its name while it has found no room for its card, and whether a party's leader never said it should be this one. */
let realm = chosen(),
  waiting = '',
  unasked = false
/** The world that is open here. */
export const openHere = () => realm
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** What is kept under a key, or null. Where that is not what `good` asks for, a copy is put aside first. */
function recall<T>(key: string, good: (v: unknown) => v is T): T | null {
  let v: unknown
  try {
    const text = got(key)
    if (!text) return null
    v = JSON.parse(text)
  } catch {
    // Damaged, or no storage.
  }
  if (good(v)) return v
  putAside(key)
  return null
}
/** The names that copies under a key go by, the first of them first. */
const nth = (key: string, n: number) => (n ? `${key}/${n + 1}` : key)
/** The copies under a key, the oldest first. */
function copies(key: string) {
  const all: string[] = []
  for (let text; (text = got(nth(key, all.length)));) all.push(text)
  return all
}
/** Adds a copy, unless the same one is there. None ever takes the place of another. Whether it is kept. */
function copy(key: string, text: string) {
  const all = copies(key)
  return all.includes(text) || keep(nth(key, all.length), text)
}
/**
 * Copies what is under a key to where no save reaches it. Where there is no room for a copy it moves there, unless some of it
 * can be read: then that must stay where it is.
 */
function putAside(key: string, move = true) {
  try {
    const text = got(key),
      to = key + UNREAD
    if (!text || copy(to, text) || !move) return
    localStorage.removeItem(key)
    if (!copy(to, text)) keep(key, text)
  } catch {
    // no storage: nothing to lose
  }
}
/** What this tab goes by: the islands of its world, and the clothes, bar and settings of the player, which are with the first world. */
export function read(): Partial<Stored> {
  if (realm === FIRST) return readFile(SAVE)
  const { islands } = parted(readFile(fileOf(realm)))
  return { ...readOurs().all, ...islands }
}
function readFile(key: string): Partial<Stored> {
  const all: Partial<Stored> = recall(key, plain) ?? {},
    { places, outfits } = all as Record<string, unknown>,
    islands = Object.entries(plain(places) ? places : {}),
    good = islands.filter(([, p]) => plain(p))
  if (
    (places !== undefined && !plain(places)) ||
    good.length < islands.length ||
    (outfits !== undefined && !Array.isArray(outfits))
  ) {
    putAside(key, false)
    all.places = Object.fromEntries(good) as Stored['places']
  }
  return all
}
/** Looks as they were stored, where they have something in them that this version does not. */
const asStored = new WeakMap<Look, Look>()
/** A stored look made safe to wear. Until it is changed it is saved again as it was, with what we do not have. */
export function readLook(raw: unknown): Look {
  const look = tidy(raw)
  if (plain(raw) && JSON.stringify(raw) !== JSON.stringify(look)) asStored.set(look, raw as Look)
  return look
}
const untidied = (l: Look) => asStored.get(l) ?? l
/** Whether it worked: storage can be full or blocked. */
export function write(all: Partial<Stored>) {
  const { look, outfits } = all,
    tidied = {
      ...all,
      ...(look && { look: untidied(look) }),
      ...(Array.isArray(outfits) && { outfits: outfits.map(untidied) }),
    }
  if (realm === FIRST) return keep(SAVE, JSON.stringify(tidied))
  const { islands, ours } = parted(tidied)
  // The islands last: whoever hears that it did not work may count on them being as they were.
  return writeOurs(ours) && writeRealm(islands)
}
/** The first world's key as it is now, without changing anything in it, for a tab that plays in another. */
function readOurs() {
  let text: string | null = null,
    all: unknown
  try {
    text = got(SAVE)
    all = JSON.parse(text ?? '{}')
  } catch {
    // Damaged, or no storage.
  }
  return { text, all: (plain(all) ? all : {}) as Partial<Stored>, whole: plain(all) }
}
/** Saves the player's own things from another world. The first one's islands beside them stay as they are, and if nothing is new, all does. */
function writeOurs(ours: Partial<Stored>) {
  const { text, all, whole } = readOurs()
  try {
    if (text && (!whole || (all.outfits !== undefined && !Array.isArray(all.outfits))) && !copy(SAVE + UNREAD, text))
      return false
  } catch {
    return false
  }
  const now = JSON.stringify({ ...all, ...ours })
  return now === text || keep(SAVE, now)
}
/** Saves the islands of another world than the first. One that was deleted is not written again. */
function writeRealm(islands: Islands) {
  if (gone()) return true
  if (waiting && !enter(realm, waiting, unasked)) return false
  waiting = ''
  const key = fileOf(realm),
    all = recall(key, plain) ?? {}
  return keep(key, JSON.stringify({ ...all, ...islands }))
}
/** Whether this world was deleted in another tab. */
const gone = () => !waiting && !exists(realm)
/**
 * Saves one island in the world that is open, over everything else as it is now: another tab may have saved since this page opened. Three rules keep what is there.
 * 1. Where nobody has played here since it was opened or last saved, `idle`, and it has changed, the other one is newer and stays.
 * 2. Where somebody has, but its stamp is one that this tab neither read nor wrote, it stays as well, and `overtaken` says so.
 * 3. Whatever could not be read has been put aside before now (`read`, `writeLost`), and what a newer version keeps beside the things
 *    we know stays.
 */
export function writePlace(id: string, place: Place, ours: Omit<Stored, 'places'>, idle = false) {
  const all = read(),
    there = all.places?.[id]
  overtaken = gone()
  if (overtaken) return write({ ...all, ...ours, world: all.world })
  const changed = !!there && JSON.stringify(there) !== JSON.stringify((JSON.parse(known) as Stored['places'])[id])
  if (!idle || !changed) overtaken = newerThere(id, there)
  if ((idle && changed) || overtaken) return write({ ...all, ...ours, slots: all.slots ?? ours.slots })
  // Where nobody has played there is no new stamp, not on a first save either: a tab that only closes must not look newer than the one played in.
  const stamp = idle ? there?.stamp : newStamp(),
    places = { ...all.places, [id]: { ...there, ...place, stamp } }
  if (!write({ ...all, ...ours, places })) return false
  known = JSON.stringify(places)
  stamps.set(id, stamp)
  if (!idle) touch(realm)
  return true
}
export const newStamp = () => Math.random().toString(36).slice(2)
/** Whether another tab has saved this island since this one read or wrote it. One without a stamp is from an older version: then nobody can tell. */
const newerThere = (id: string, there?: Place) => !!there?.stamp && there.stamp !== stamps.get(id)
/** Whether what is saved of an island is another tab's, and newer than what this one has. */
export const outOfDate = (id: string) => newerThere(id, read().places?.[id])
/** Whether the last save here left the island alone, because of that. */
export let overtaken = false
export const OVERTAKEN =
  'This island was changed in another tab, so what you build here is not saved. Reload the page for the newer one'
export const DELETED = 'This world was deleted in another tab, so what you build here is not saved'
/** Why something waits until the island can be saved: the browser may be full, or keep nothing for this site. */
export const unsaved = (so: string) =>
  `This browser could not save this island, so ${so} yet. Delete a saved build to make room, or allow this site to keep data`
/** Why the last save left the island alone. */
export const notSaved = () => (gone() ? DELETED : OVERTAKEN)
/**
 * Keeps a copy of an island that could not be read whole, beside any that are there. Whether there is one.
 * Where there is no room for a copy the island moves there, unless it is not to, or what is saved is another by now.
 */
export function writeLost(id: string, place: Place, move = true) {
  // What is left of a deleted world is not kept either.
  if (gone()) return false
  const key = lostOf(realm, id),
    text = JSON.stringify(place)
  try {
    const had = copies(key).includes(text),
      added = () => {
        if (!copy(key, text)) return false
        if (!had && got(swappedOf(realm, id))) keep(swappedOf(realm, id), '')
        return true
      }
    if (added()) return true
    const all = read(),
      { [id]: there, ...places } = all.places ?? {}
    if (!move || JSON.stringify(there) !== text || !write({ ...all, places })) return false
    if (added()) return true
    write(all)
  } catch {
    // no storage
  }
  return false
}
/** The copies of an island as they were stored, the oldest first, and the one of them that it last changed places with. */
export function readLost(id: string): { texts: string[]; last?: string } {
  try {
    const texts = copies(lostOf(realm, id))
    return { texts, last: texts[Number(got(swappedOf(realm, id)) || -1)] }
  } catch {
    return { texts: [] }
  }
}
/**
 * Puts a copy where the island is saved, and the island where the copy was: the same again puts both back. A copy that can only
 * be read in part, not `whole`, also stays where it is, and the island goes beside it. The island as it is saved now, or null
 * where nothing was changed: for want of room, or because another tab has saved this island since, and then `overtaken` says so.
 */
export function swapLost(id: string, text: string, whole: boolean): Place | null {
  const all = read(),
    there = all.places?.[id],
    now = JSON.stringify(there),
    lost = readLost(id).texts,
    at = lost.lastIndexOf(text)
  overtaken = gone() || now !== JSON.stringify((JSON.parse(known) as Stored['places'])[id])
  if (overtaken || !there || at < 0) return null
  const place = JSON.parse(text) as Place,
    places = { ...all.places, [id]: place },
    to = whole || lost.indexOf(text) < at ? at : lost.length,
    key = nth(lostOf(realm, id), to),
    was = lost[to] ?? '',
    save = () => write({ ...all, places })
  // Other tabs tell by the stamp that this is not the island that they had.
  place.stamp ??= newStamp()
  // The one that gets smaller goes first, so that there is room for the other. If there is none, all is put back.
  if (was && now.length > was.length) {
    if (!save()) return null
    if (!keep(key, now)) {
      write(all)
      return null
    }
  } else {
    if (!keep(key, now)) return null
    if (!save()) {
      if (was) keep(key, was)
      else localStorage.removeItem(key)
      return null
    }
  }
  keep(swappedOf(realm, id), String(to))
  known = JSON.stringify(places)
  stamps.set(id, place.stamp)
  return place
}
/** What was kept when the page opened. */
export const stored = read()
/** The islands as this tab last read or wrote them, which tells whether another tab has saved one since. */
let known: string, stamps: Map<string, string | undefined>
function know() {
  known = JSON.stringify(stored.places ?? {})
  stamps = new Map(Object.entries(stored.places ?? {}).map(([id, p]) => [id, p?.stamp]))
}
know()
/**
 * Has this tab play in another world, before anything of an island was read: once there is a game, the page loads again instead.
 * `name` is for one that is new, in case there was no room for its card. It is then tried again with each save. `nobodySaid`: a party's
 * leader did not say that it should be this one.
 */
export function openRealm(id: string, name = '', nobodySaid = false) {
  realm = id
  waiting = exists(id) ? '' : name
  unasked = nobodySaid
  Object.assign(stored, parted(read()).islands)
  know()
}
// A color that is not there could not be drawn. The slot goes back to its first piece.
if (Array.isArray(stored.slots)) stored.slots = stored.slots.map(s => (isColor(s?.color) ? s : { id: '', color: 0 }))

/** Saved builds have a place of their own, so they are only written when they change and every island shares them. */
export const readKits = (): Kit[] => storedKits().filter(isKit)
const storedKits = () => recall(BUILDS, Array.isArray) ?? []
/** Those that this version cannot read are not shown, and stay behind the others. */
export function writeKits(kits: Kit[]) {
  const others = storedKits().filter(k => !isKit(k) && plain(k) && !kits.some(o => o.id === k.id))
  return keep(BUILDS, JSON.stringify([...kits, ...others]))
}

const storedForts = () => recall(FORTS, Array.isArray) ?? []
/** What is in each of the places for a siege's forts, or null. It may be something that this version cannot read. */
export const readForts = (): unknown[] => {
  const all: unknown[] = storedForts()
  return Array.from({ length: PLACES }, (_, n) => all[n] ?? null)
}
/** Keeps a fort in one place and leaves the others as they are. False if the browser has no room. */
export function writeFort(n: number, fort: KeptFort) {
  const all: unknown[] = storedForts()
  return keep(FORTS, JSON.stringify([...readForts().map((was, i) => (i === n ? fort : was)), ...all.slice(PLACES)]))
}

/** What Volcano Island's finds were called before destinations had files of their own. */
const EARLIER: Record<string, string> = {
  'volcano-island/crown': 'crown',
  'volcano-island/plans': 'plans',
  'volcano-island/finn/taken': 'watch',
  'volcano-island/finn/ring0': 'eastLight',
  'volcano-island/finn/ring1': 'westLight',
  'volcano-island/finn/ring2': 'southLight',
  'volcano-island/finn/reward': 'pilot',
}
/** One flag per find, so two people exploring different saves in tabs never undo one another's rewards.
 * A find or a quest goes by the keys its destination gives it; `voyage` is having been told about sailing. */
export function found(what: string) {
  try {
    const was = Object.hasOwn(EARLIER, what) ? EARLIER[what] : ''
    return got(DISCOVERY + what) === 'yes' || (!!was && got(DISCOVERY + was) === 'yes')
  } catch {
    return false
  }
}
export function discover(what: string) {
  return keep(DISCOVERY + what, 'yes')
}
/** How far somebody is with what is not found yet, in the words of whoever keeps it there, or an empty text. */
export function halfway(what: string) {
  try {
    const text = got(DISCOVERY + what) ?? ''
    return text === 'yes' ? '' : text
  } catch {
    return ''
  }
}
export function keepHalfway(what: string, text: string) {
  return keep(DISCOVERY + what, text)
}

export function readTimes(): Record<string, Score[]> {
  const boards = Object.entries(recall(TIMES, plain) ?? {})
  if (!boards.every(([, l]) => Array.isArray(l) && l.every(isScore))) putAside(TIMES, false)
  return Object.fromEntries(boards.map(([k, l]) => [k, Array.isArray(l) ? l.filter(isScore) : []]))
}
export function writeTimes(all: Record<string, Score[]>) {
  return keep(TIMES, JSON.stringify(all))
}

/** A random name for this browser, which tells the relay one visitor from another in the same house. */
export function browserName() {
  let id = ''
  try {
    id = got(BROWSER) ?? ''
  } catch {
    // Without storage it lasts until the page closes.
  }
  if (!/^[\w-]{8,64}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('')
    keep(BROWSER, id)
  }
  return id
}
export function readName() {
  try {
    return tidyPerson(got(NAME))
  } catch {
    return '' // no storage: no name
  }
}
/** Without storage it lasts until the page closes. */
export function writeName(name: string) {
  return keep(NAME, name)
}

/** A click on Start continues through the reload in this tab only. A later refresh returns to the menu. */
export function startAfterTravel(id: string) {
  try {
    sessionStorage.setItem(STARTING, id)
  } catch {
    // Without session storage the right island will still open at its menu.
  }
}
export function takeStart() {
  try {
    const id = sessionStorage.getItem(STARTING)
    sessionStorage.removeItem(STARTING)
    return id
  } catch {
    return null
  }
}

/** The island to open for everyone once it has loaded, after traveling there to host. Only this tab keeps it. */
export function writeHosting(id: string) {
  try {
    sessionStorage.setItem(HOSTING, id)
  } catch {
    // no storage: it opens when they press Public
  }
}
export function takeHosting() {
  try {
    const id = sessionStorage.getItem(HOSTING)
    sessionStorage.removeItem(HOSTING)
    return id
  } catch {
    return null
  }
}

export function readSigned() {
  try {
    return got(SIGNED) === 'yes'
  } catch {
    return false
  }
}
export function writeSigned(on: boolean) {
  if (on !== readSigned()) keep(SIGNED, on ? 'yes' : 'no')
}

/** What somebody has found out already, with fingers or in a fight, and needs no telling. */
const LEARNED = 'snapyard-touch'
export const learned = new Set<string>()
try {
  for (const x of (got(LEARNED) ?? '').split(' ')) learned.add(x)
} catch {
  // private browsing: they are told again next time
}
export function learn(what: 'move' | 'look' | 'place' | 'board' | 'sling' | 'aim' | 'ride' | `skill-${string}`) {
  if (learned.has(what)) return
  learned.add(what)
  try {
    localStorage.setItem(LEARNED, [...learned].join(' ').trim())
  } catch {
    // as above
  }
}
