// The store of a page from before a player could have several worlds, as it was then: such a tab may be open still. Never change it.
// Only its names for things are ours, as it shares the rest of the game with us. What it stores has the old ones: see stored.ts.
import { isColor } from '../src/core/catalog.ts'
import { isScore, type Score } from '../src/core/course.ts'
import { isKit, type Kit } from '../src/core/kit.ts'
import { type Look, tidy } from '../src/core/look.ts'
import type { Sim } from '../src/core/sim.ts'
import { tidyPerson } from '../src/net/messages.ts'
import type { Settings } from '../src/ui/ui.ts'
import { fromStored, toStored } from '../src/game/stored.ts'

/** The workshop layout starts on fresh islands. Personal builds, scores and names have their own keys. */
const SAVE = 'snapyard-3',
  BUILDS = 'snapyard-builds',
  DISCOVERY = 'snapyard-found-',
  NAME = 'snapyard-name',
  /** The best times on this computer, by island and course. They are kept apart from the island, so clearing it leaves them alone. */
  TIMES = 'snapyard-times',
  /** Whether somebody is signed in here, so that others need not fetch what signing in takes. */
  SIGNED = 'snapyard-signed',
  /** An island that could not be read, by its id, so that it is not lost under a new one. */
  LOST = 'snapyard-lost-',
  /** Which of the copies of an island last changed places with it, by the island's id, until another is put aside. */
  SWAPPED = 'snapyard-swapped-',
  /** After the name of a key: what was in it that could not be read, so that the next save does not take its place. */
  UNREAD = '-unread',
  BROWSER = 'snapyard-browser',
  HOSTING = 'snapyard-hosting',
  STARTING = 'snapyard-starting'

export interface Place {
  engineering?: import('../src/core/engineering.ts').Book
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
export interface Stored {
  world: string
  places: Record<string, Place>
  slots: { id: string; color: number }[]
  settings: Settings
  look: Look
  outfits: Look[]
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
export function read(): Partial<Stored> {
  const all: Partial<Stored> = recall(SAVE, plain) ?? {},
    { places, outfits } = all as Record<string, unknown>,
    islands = Object.entries(plain(places) ? places : {}),
    good = islands.filter(([, p]) => plain(p))
  if (
    (places !== undefined && !plain(places)) ||
    good.length < islands.length ||
    (outfits !== undefined && !Array.isArray(outfits))
  ) {
    putAside(SAVE, false)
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
  const { look, outfits } = all
  return keep(
    SAVE,
    JSON.stringify({
      ...all,
      ...(look && { look: untidied(look) }),
      ...(Array.isArray(outfits) && { outfits: outfits.map(untidied) }),
    }),
  )
}
/**
 * Saves one island, over everything else as it is now: another tab may have saved since this page opened. Three rules keep what is there.
 * 1. Where nobody has played here since it was opened or last saved, `idle`, and it has changed, the other one is newer and stays.
 * 2. Where somebody has, but its stamp is one that this tab neither read nor wrote, it stays as well, and `overtaken` says so.
 * 3. Whatever could not be read has been put aside before now (`read`, `writeLost`), and what a newer version keeps beside the things
 *    we know stays.
 */
export function writePlace(id: string, place: Place, ours: Omit<Stored, 'places'>, idle = false) {
  const all = read(),
    there = all.places?.[id],
    changed = !!there && JSON.stringify(there) !== JSON.stringify((JSON.parse(known) as Stored['places'])[id])
  if (!idle || !changed) overtaken = newerThere(id, there)
  if ((idle && changed) || overtaken) return write({ ...all, ...ours, slots: all.slots ?? ours.slots })
  // Where nobody has played there is no new stamp, not on a first save either: a tab that only closes must not look newer than the one played in.
  const stamp = idle ? there?.stamp : newStamp(),
    places = { ...all.places, [id]: { ...there, ...place, stamp } }
  if (!write({ ...all, ...ours, places })) return false
  known = JSON.stringify(places)
  stamps.set(id, stamp)
  return true
}
const newStamp = () => Math.random().toString(36).slice(2)
/** Whether another tab has saved this island since this one read or wrote it. One without a stamp is from an older version: then nobody can tell. */
const newerThere = (id: string, there?: Place) => !!there?.stamp && there.stamp !== stamps.get(id)
/** Whether the last save here left the island alone, because of that. */
export let overtaken = false
export const OVERTAKEN =
  'This island was changed in another tab, so what you build here is not saved. Reload the page for the newer one'
/**
 * Keeps a copy of an island that could not be read whole, beside any that are there. Whether there is one.
 * Where there is no room for a copy the island moves there, unless it is not to, or what is saved is another by now.
 */
export function writeLost(id: string, place: Place, move = true) {
  const key = LOST + id,
    text = JSON.stringify(place)
  try {
    const had = copies(key).includes(text),
      added = () => {
        if (!copy(key, text)) return false
        if (!had && got(SWAPPED + id)) keep(SWAPPED + id, '')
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
    const texts = copies(LOST + id)
    return { texts, last: texts[Number(got(SWAPPED + id) || -1)] }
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
  overtaken = now !== JSON.stringify((JSON.parse(known) as Stored['places'])[id])
  if (overtaken || !there || at < 0) return null
  const place = JSON.parse(text) as Place,
    places = { ...all.places, [id]: place },
    to = whole || lost.indexOf(text) < at ? at : lost.length,
    key = nth(LOST + id, to),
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
  keep(SWAPPED + id, String(to))
  known = JSON.stringify(places)
  stamps.set(id, place.stamp)
  return place
}
/** What the browser has under a key, with our names for things. */
function got(key: string) {
  const text = localStorage.getItem(key)
  return text && fromStored(text)
}
function keep(key: string, text: string) {
  try {
    localStorage.setItem(key, toStored(text))
    return true
  } catch {
    return false
  }
}
/** What was kept when the page opened. */
export const stored = read()
/** The islands as this tab last read or wrote them, which tells whether another tab has saved one since. */
let known = JSON.stringify(stored.places ?? {})
const stamps = new Map(Object.entries(stored.places ?? {}).map(([id, p]) => [id, p?.stamp]))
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
