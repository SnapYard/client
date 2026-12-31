import type { Rest } from '../rest.ts'
import type { Book } from './book.ts'
import { dayOf } from './earn.ts'

/** Days that somebody's points wait for them after they were first found to have left the server. */
export const GRACE = 30

/**
 * Looks at who is in the server, and gives the members who have been away for so long that they are to be forgotten. Whoever is newly away
 * is marked with the day, and whoever is back loses the mark. Throws if the list cannot be had or is not whole: then nobody is marked.
 */
export async function whoLeft(book: Book, rest: Rest, home: string, me: string, now: () => number) {
  const here = new Set<string>()
  for (let after = '0'; ;) {
    const some = await rest.get<{ user?: { id: string } }[]>(`/guilds/${home}/members?limit=1000&after=${after}`)
    for (const { user } of some) if (user) here.add(user.id)
    const last = some.at(-1)?.user?.id
    if (some.length < 1000 || !last) break
    after = last
  }
  // The bot is a member itself.
  if (!here.has(me)) throw new Error('the list of members is not whole')
  const day = dayOf(now()),
    left: string[] = []
  for (const [id, m] of book.all())
    if (here.has(id)) delete m.gone
    else if (day - (m.gone ??= day) >= GRACE) left.push(id)
  return left
}
