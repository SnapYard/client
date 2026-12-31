import { performance } from 'node:perf_hooks'
import { frameFromHost, parseIds } from '../frames.ts'
import { BEHIND, CLOSED, LISTED, PACE } from '../options.ts'
import { fair, strike } from '../seats.ts'
import type { Rooms } from '../rooms.ts'
import { guestOf, hostOf, type World } from './world.ts'

/** Does what a host asks for. Gives false for too much, and then they are shown out. */
type Word = (r: Rooms, w: World, b: Buffer) => boolean

/** The guest that a word names. */
const named = (b: Buffer) => (b.length <= 12 ? Number(b.subarray(1).toString()) : 0)
/** `had` says whether they had a place, for whoever has done something since that may have taken it from them. */
const sendAway = (r: Rooms, w: World, id: number, why: number, had = w.guests.has(id)) => {
  if (had) r.note(`${guestOf(w, id)} sent away by the host`)
  r.leave(w, id, why)
  return true
}

/** What a host can say to the relay itself, by its first letter. Each has been found a fair share before it is done. */
const WORDS: Record<string, Word> = {
  /** Closes the world. */
  q(r, w) {
    r.note(`${hostOf(w)} closed it`)
    r.end(w)
    return true
  },
  /** Takes a guest out. */
  x: (r, w, b) => sendAway(r, w, named(b), CLOSED.gone),
  /** Takes out one who took a place and never arrived. */
  t(r, w, b) {
    const g = w.guests.get(named(b))
    if (g) strike(w.late, g.address, performance.now())
    return sendAway(r, w, named(b), CLOSED.gone)
  },
  /** Takes a guest out and keeps them out, of its party too. */
  b(r, w, b) {
    const id = named(b),
      g = w.guests.get(id)
    if (g) {
      const names = [...(g.who ? [g.who] : []), `@${g.address}`]
      for (const n of names) w.barred.add(n)
      r.parties.bar(w, id, names)
    }
    // To keep out whoever leads the party closes the world, and then they are gone already.
    return sendAway(r, w, id, CLOSED.away, !!g)
  },
  /** Has a guest lead the party from now on. */
  l: (r, w, b) => r.parties.hand(w, named(b)),
  /** Lists the world with these words, or takes it off the list with none. */
  p(r, w, b) {
    if (b.length > LISTED.text + 1) return false
    w.text = b.subarray(1).toString()
    r.lists.stale()
    return true
  },
}
const BY_CODE = new Map(Object.entries(WORDS).map(([letter, word]) => [letter.charCodeAt(0), word]))

const M = 109,
  D = 100,
  SPACE = 32
/** The guests that the message at hand is for. One list for all of them, since there are many messages. */
const targets: number[] = []
/**
 * Passes something on to the guests that it names. It counts once for each of them, as the host's. Only the first long message after
 * somebody came, or came back, counts as theirs: that is the world, which they had the host send.
 */
function pass(r: Rooms, w: World, b: Buffer, drop: boolean) {
  const gap = b.indexOf(SPACE, 1)
  if (gap < 2 || gap > 81 || !parseIds(b, gap, targets)) return fair(w.host, PACE.host, b.length)
  let hits = 0
  for (const id of targets) if (w.guests.has(id)) hits++
  if (!fair(w.host, PACE.host, Math.max(b.length, (b.length - gap) * hits))) return false
  if (!hits) return true
  const frame = frameFromHost(b, gap),
    over: number[] = []
  for (const id of targets) {
    const g = w.guests.get(id)
    if (!g) continue
    r.lines.pass(g, frame, drop)
    if (!g.fresh || drop || frame.length <= BEHIND.some) continue
    g.fresh = false
    hits--
    r.day.charge(g.address, frame.length)
    if (r.day.greedy(g.address)) over.push(id)
  }
  r.day.charge(w.address, frame.length * hits)
  if (r.day.greedy(w.address)) r.end(w, CLOSED.busy)
  else for (const id of over) r.leave(w, id, CLOSED.busy)
  return true
}

/** Hears the host of a world. A letter that nobody knows does nothing. */
export const hostSays = (r: Rooms, w: World) => (b: Buffer) => {
  const k = b[0]
  if (k === M || k === D) return pass(r, w, b, k === D)
  if (!fair(w.host, PACE.host, b.length)) return false
  return BY_CODE.get(k)?.(r, w, b) ?? true
}
