import { serverTimestamp } from 'firebase/database'
import { blockOf } from '../blocks.ts'
import type { Whereabouts } from './social.ts'
import type { Mine, Watch } from './watch.ts'

/**
 * What each change writes: paths in the database with what goes there, `null` for what is taken away. All of a change goes in one
 * write, because the rules in `accounts/` look at all of it together. `me` is our own number.
 */
type Writes = Record<string, unknown>

/** Takes a name, and gives up the one we had. The same name in other letters is only written again. */
export function naming(me: string, name: string, old: string): Writes {
  const now = serverTimestamp()
  return {
    [`people/${me}/name`]: name,
    ...(old.toLowerCase() === name.toLowerCase()
      ? {}
      : {
          [`names/${name.toLowerCase()}`]: { uid: me },
          [`claims/${me}`]: now,
          ...(old ? { [`names/${old.toLowerCase()}`]: { uid: 'gone', left: now } } : {}),
        }),
  }
}
export function request(me: string, to: string): Writes {
  const now = serverTimestamp()
  return { [`requests/${to}/${me}`]: now, [`sent/${me}/${to}`]: now, [`asks/${me}`]: { at: now, to } }
}
/** Both ways around, whatever there is of a request between us. */
export const noRequest = (me: string, uid: string): Writes => ({
  [`requests/${me}/${uid}`]: null,
  [`sent/${uid}/${me}`]: null,
  [`requests/${uid}/${me}`]: null,
  [`sent/${me}/${uid}`]: null,
})
export function friendship(me: string, uid: string): Writes {
  const now = serverTimestamp()
  return { ...noRequest(me, uid), [`friends/${me}/${uid}`]: now, [`friends/${uid}/${me}`]: now }
}
export const noFriend = (me: string, uid: string): Writes => ({
  [`friends/${me}/${uid}`]: null,
  [`friends/${uid}/${me}`]: null,
  [`invites/${me}/${uid}`]: null,
  [`invites/${uid}/${me}`]: null,
})
/** `name` is what they are called, as far as we know. */
export const blocking = (me: string, uid: string, name: unknown): Writes => ({
  ...noRequest(me, uid),
  ...noFriend(me, uid),
  [`blocked/${me}/${uid}`]: blockOf(name),
})
export function invitation(me: string, to: string, w: Whereabouts): Writes {
  const now = serverTimestamp()
  return {
    [`invites/${to}/${me}`]: { c: w.code, i: w.island, n: w.name.slice(0, 24), at: now },
    [`asks/${me}`]: { at: now, to },
  }
}
/** Takes away everything of ours, and every mention of us in somebody else's lists. */
export function nothingLeft(me: string, m: Mine): Writes {
  const keys = (w: Watch<unknown>) => Object.keys(w.value ?? {}),
    name = m.name.value,
    others = new Set([m.friends, m.requests, m.sent, m.invites].flatMap(keys)),
    all: Writes = { [`hidden/${me}`]: null, [`status/${me}`]: null }
  for (const u of others) Object.assign(all, noRequest(me, u), noFriend(me, u))
  for (const u of keys(m.blocked)) all[`blocked/${me}/${u}`] = null
  if (name) {
    all[`people/${me}`] = null
    all[`names/${name.toLowerCase()}`] = { uid: 'gone', left: serverTimestamp() }
  }
  return all
}

/** Milliseconds between requests or invitations. The rules allow one every two seconds. */
const PACE = 2300
/** Whose turn it is to send a request or an invitation. */
export class Pace {
  private last = -1e9
  /** Whether this page has not sent any yet. */
  get first() {
    return this.last < 0
  }
  /** Waits until we may send another. */
  async turn() {
    const wait = this.last + PACE - performance.now()
    this.last = Math.max(performance.now(), this.last + PACE)
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
  }
}
