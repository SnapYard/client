/** Whether the game is shown inside Discord, as an Activity, and what is different there. The rest of this folder is only fetched when it is. */

import { gently, picturesAgain } from './gentle.ts'

/** Discord puts these in the address of every Activity, and its SDK will not start without them. */
export const isFramed = (search: string) => {
  const q = new URLSearchParams(search)
  return !!q.get('frame_id') && !!q.get('instance_id') && ['desktop', 'mobile'].includes(q.get('platform') ?? '')
}
/** What we put in an address ourselves. Everything else in it is Discord's. */
const OURS = ['party', 'island', 'join', 'alone']
/**
 * The party of everybody who has the Activity open in one place. Discord gives them all the same instance, and nobody else knows it.
 * A party's id is 20 to 40 letters and digits, which an instance is not, so this is a fingerprint of it.
 */
export function partyOf(instance: string) {
  let id = 'd'
  for (let n = 0; n < 4; n++) {
    let h = (0x811c9dc5 ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0
    for (let i = 0; i < instance.length; i++) h = Math.imul(h ^ instance.charCodeAt(i), 0x01000193) >>> 0
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
    id += ((h ^ (h >>> 13)) >>> 0).toString(16).padStart(8, '0')
  }
  return id
}
/**
 * The address of a page inside the frame, as the rest of the game should find it. `kept` is what Discord put in the address of the first
 * page, which one that loads again on its way to another island may have lost. Unless the address says where to go, it leads to the party
 * of this instance. Null outside Discord.
 */
export function framedAddress(search: string, kept: string | null) {
  const q = new URLSearchParams(search)
  if (!isFramed(search)) {
    if (!kept || !isFramed(kept)) return null
    for (const [k, v] of new URLSearchParams(kept)) if (!q.has(k)) q.set(k, v)
  }
  const keep = new URLSearchParams(q)
  for (const k of OURS) keep.delete(k)
  if (!OURS.some(k => k !== 'island' && q.has(k))) q.set('party', partyOf(q.get('instance_id')!))
  return { search: `?${q}`, keep: keep.toString() }
}

const KEPT = 'snapyard-discord-frame'
function arrive() {
  // Discord shows the game in a frame of its own page. An address alone could be anybody's link.
  if (typeof window === 'undefined' || window.parent === window) return null
  let kept: string | null = null
  try {
    kept = sessionStorage.getItem(KEPT)
  } catch {
    // Without a store, every address has to carry it: see pageWith.
  }
  const here = framedAddress(location.search, kept)
  if (!here) return null
  try {
    sessionStorage.setItem(KEPT, here.keep)
  } catch {
    // As above.
  }
  // Before anything reads the address: this module comes first.
  if (here.search !== location.search)
    history.replaceState(history.state, '', `${location.pathname}${here.search}${location.hash}`)
  return here.keep
}
const discords = arrive()
export const FRAMED = discords !== null
if (FRAMED) {
  // Before anything asks for a file: the game asks for all its parts at once.
  globalThis.fetch = gently(globalThis.fetch.bind(globalThis), location.href)
  picturesAgain(document)
}

/** The address of this page with `more` in it. Inside Discord it also carries what Discord put there, which every page needs. */
export function pageWith(more: Record<string, string> = {}, kept = discords) {
  const q = new URLSearchParams(kept ?? '')
  for (const [k, v] of Object.entries(more)) q.set(k, v)
  const s = q.toString()
  return globalThis.location.pathname + (s ? `?${s}` : '')
}

/** Nothing in the frame may talk to another host, so the relay is reached through this path of the page's own. On Discord's developer pages it leads to the relay. */
export const RELAY_PATH = '/relay'
export const throughDiscord = (relay: string, here: { protocol: string; host: string }) =>
  relay && `${here.protocol === 'http:' ? 'ws' : 'wss'}://${here.host}${RELAY_PATH}`

/** Where the game lives on the web. Pages of ours that are linked from inside the frame are opened there. */
export const SITE = 'https://snapyard.org/'
/** The address that a browser outside can open, or an empty string for what is not a web page. */
export function outside(href: string, here: string) {
  if (!URL.canParse(href, here)) return ''
  const to = new URL(href, here)
  if (!/^https?:$/.test(to.protocol)) return ''
  return to.origin === new URL(here).origin ? new URL(to.pathname.slice(1) + to.hash, SITE).href : to.href
}
