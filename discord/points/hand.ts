import { createHash } from 'node:crypto'
import type { Rest } from '../rest.ts'
import type { Book, Member } from './book.ts'
import type { Job } from './desk.ts'
import { byHand, streakOf } from './earn.ts'
import { type Ladder, sync } from './roles.ts'
import { count, nextTier, type Rules } from './rules.ts'

/** What it takes to do by hand what a maintainer asked: the tool has this when no steward runs, and otherwise the steward does. */
export interface Hands {
  book: Book
  rules: Rules
  ladder: Ladder
  rest: Rest
  home: string
  now(): number
}
/** Tells one set of rules from another, so that the tool and a steward that is running can see whether they read the same. */
export const markOf = (r: Rules) => createHash('sha256').update(JSON.stringify(r)).digest('hex').slice(0, 16)

/** One member as the file has them, in a line. */
export function lineOf(id: string, m: Member, r: Rules, now: number) {
  const next = nextTier(r, m.total, m.tier),
    streak = streakOf(m, now)
  return (
    `${id}  ${count(m.total)} points, ${m.tier || 'no tier'}` +
    (next ? `, ${count(next.from - m.total)} more for ${next.role}` : '') +
    (streak ? `, ${streak} ${streak === 1 ? 'day' : 'days'} in a row` : '')
  )
}

/**
 * Does it, and says what happened. Points are on the disk before any role is changed. Throws in words when the rules do not allow it, and
 * then nothing was changed.
 */
export async function carry(job: Job, h: Hands): Promise<string[]> {
  if (job.what === 'forget') {
    // Whatever the rules are: somebody who is to be forgotten is.
    const was = h.book.forget(job.member)
    if (was) await h.book.save()
    return [
      was ? `${job.member} is out of the file, with their posts and reactions` : `${job.member} was not in the file`,
      ...(h.book.leavesOut(job.member) ? ['They asked not to be counted, and that stays'] : []),
      ...(await h.ladder.settle(job.member, '')).filter(line => /^(Gave|Took|A role)/.test(line)),
    ]
  }
  if (job.mark !== markOf(h.rules))
    throw new Error('The rules have changed since the steward was started. Start it again, and then ask again')
  if (job.what === 'sync') return sync(h.book, h.rules, h.ladder, h.rest, h.home, false)
  if (job.n > 0 && h.book.leavesOut(job.member))
    throw new Error('They asked not to be counted, with /forget. They can be given points once they have used /count')
  // Somebody who is not in the file has nothing to take, and is not put in it for that.
  const m = job.n > 0 ? h.book.enroll(job.member) : h.book.of(job.member)
  if (!m && job.n < 0) return ['There was nothing to take', `${job.member} has no points`]
  if (!m) throw new Error('The file of points is full')
  const out = byHand(m, job.n, job.why, job.by, h.rules, h.now())
  await h.book.save()
  const roles = await h.ladder.settle(job.member, m.tier)
  if (out.reached) await h.ladder.cheer(job.member, out.reached)
  return [
    job.n > 0
      ? `Gave ${count(out.points)}${out.points === job.n ? '' : `, which is ${count(job.n)} and what came with it`}`
      : out.points
        ? `Took ${count(-out.points)}${-out.points === -job.n ? '' : ', which is all there was'}`
        : 'There was nothing to take',
    lineOf(job.member, m, h.rules, h.now()),
    ...roles,
  ]
}
