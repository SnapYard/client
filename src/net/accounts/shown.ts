import { blockedOnes } from '../blocks.ts'
import { tidyWords } from '../messages.ts'
import { isPartyId } from '../party-id.ts'
import type { Invite, Named, Social, Whereabouts } from './social.ts'
import type { Line, Mine, Times, Watch } from './watch.ts'

/** Milliseconds an invitation is good for. */
const GOOD = 10 * 60_000
/** What a page knows besides what it watches. `known` is whether we know who is signed in, `ahead` how far the server's clock is ahead of ours. */
interface Now {
  known: boolean
  connected: boolean
  ahead: number
}
const byName = (a: Named, b: Named) => a.name.localeCompare(b.name)

/** What a page is shown. `m` is all that is watched, or null while nobody is signed in. */
export function shown(m: Mine | null, { known, connected, ahead }: Now): Social {
  const named = (w?: Watch<Times>) =>
      Object.keys(w?.value ?? {})
        .map(uid => ({ uid, name: tidyWords(m!.names.get(uid)?.value, 16) }))
        .filter(p => p.name)
        .sort(byName),
    friends = named(m?.friends).map(p => ({ ...p, at: whereIs(m?.status.get(p.uid)?.value) }))
  return {
    phase: !known || (m && !m.name.known) ? 'wait' : !m ? 'out' : m.name.value ? 'in' : 'naming',
    connected,
    name: m?.name.value ?? '',
    hidden: !!m?.hidden.value,
    friends: friends.sort((a, b) => Number(!!b.at) - Number(!!a.at) || byName(a, b)),
    requests: named(m?.requests),
    sent: named(m?.sent),
    blocked: blockedOnes(m?.blocked.value),
    invites: invitesOf(m?.invites.value, friends, ahead),
  }
}
/** Where somebody is, by the newest of their pages. */
function whereIs(pages: Record<string, Line> | null | undefined): Whereabouts | null {
  const w = Object.values(pages ?? {}).sort((a, b) => Number(b.at) - Number(a.at))[0]
  if (!w) return null
  const code = typeof w.c === 'string' && /^[a-z0-9]{4,20}$/.test(w.c) ? w.c : ''
  return { island: tidyWords(w.i, 40), name: tidyWords(w.n, 24), free: Number(w.f) || 0, code }
}
/** Only from friends, and only while it is good. */
function invitesOf(all: Record<string, Line> | null | undefined, friends: Named[], ahead: number): Invite[] {
  const out: Invite[] = [],
    now = Date.now() + ahead
  for (const [uid, v] of Object.entries(all ?? {})) {
    const from = friends.find(f => f.uid === uid)
    if (!from || typeof v.c !== 'string' || !/^[a-z0-9]{4,20}$/.test(v.c) || now - Number(v.at) > GOOD) continue
    out.push({
      ...from,
      island: tidyWords(v.i, 40),
      place: tidyWords(v.n, 24),
      code: v.c,
      party: isPartyId(v.c),
      at: Number(v.at),
    })
  }
  return out.sort((a, b) => b.at - a.at)
}
