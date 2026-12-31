import { type Interaction, type Message, PRIVATE, say } from '../message.ts'
import { Refused, type Rest } from '../rest.ts'
import type { Book } from './book.ts'
import { streakOf } from './earn.ts'
import { count, describe, eventAt, nextTier, type Rules } from './rules.ts'

/** The commands as Discord is told of them. They are for one server, so nothing says where else they may be used. */
export const COMMANDS = [
  { type: 1, name: 'rank', description: 'Your points, your tier and how far it is to the next' },
  { type: 1, name: 'top', description: 'The ten members with the most points' },
  { type: 1, name: 'points', description: 'What earns points in this server' },
  {
    type: 1,
    name: 'forget',
    description: 'Remove everything I keep about you, and stop counting your points',
    // Discord sends nothing before this is chosen, so a slip of the finger removes nothing.
    options: [{ type: 5, name: 'sure', description: 'Your points cannot be brought back', required: true }],
  },
  { type: 1, name: 'count', description: 'Count your points again, after /forget' },
]
/** Discord waits three seconds for an answer. One that comes later is worth nothing. */
const SOON = 2500
/** Milliseconds that somebody's name is remembered for the list, in memory only. */
const FRESH = 600_000
/** How many of the highest are asked after, so that ten are left when some have gone from the server. */
const LOOKED = 25

type Asking = Interaction & { member?: { roles?: string[] } }
/** What the answers need from the program around them. */
export interface AnswerNeeds {
  now(): number
  /** A channel of the server as a link, or by its name where it is not found. */
  channel(name: string): string
  /** Whether connecting an account earns its bonus here. */
  linked(): boolean
  /** Somebody asked about themselves: they are here, and these are the roles that they hold. */
  seen(user: string, holds?: string[]): void
  /** Somebody wants nothing kept about them. Over once that is on the disk. */
  forget(user: string): Promise<void>
  /** Somebody wants to be counted again. Gives whether they were not. */
  count(user: string): Promise<boolean>
}
/** A name as plain writing: nothing in it is read as formatting, a link or a mention. */
export const plainName = (name: string) =>
  name
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[!-/:-@[-`{-~]/g, '\\$&') || 'Somebody'

/** Answers the commands of the server's own bot. It never throws, and it never calls anybody. */
export class Answers {
  private readonly rest: Rest
  private readonly book: Book
  private readonly rules: Rules
  private readonly home: string
  private readonly needs: AnswerNeeds
  private readonly names = new Map<string, { name: string | null; at: number }>()
  readonly count = { rank: 0, top: 0, points: 0, forget: 0, failed: 0 }

  constructor(rest: Rest, book: Book, rules: Rules, home: string, needs: AnswerNeeds) {
    this.rest = rest
    this.book = book
    this.rules = rules
    this.home = home
    this.needs = needs
  }
  async answer(i: Asking) {
    if (i.type !== 2) return
    let heard = false
    try {
      const name = i.data?.name
      if (name === 'rank') await this.reply(i, this.rank(i))
      else if (name === 'points') await this.reply(i, this.points())
      else if (name === 'forget') await this.reply(i, await this.forget(i))
      else if (name === 'count') await this.reply(i, await this.again(i))
      else if (name === 'top') {
        // Asking after ten names can take longer than Discord waits.
        await this.send(i, { type: 5 })
        heard = true
        await this.edit(i, await this.top())
      } else await this.reply(i, say('I don’t know that command.', { flags: PRIVATE }))
    } catch {
      this.count.failed++
      const sorry = say('That did not work. Try again in a minute.', { flags: PRIVATE })
      await (heard ? this.edit(i, sorry) : this.reply(i, sorry)).catch(() => {})
    }
  }
  /** Where whoever asks stands. Only they see it. */
  private rank(i: Asking) {
    const me = i.member?.user?.id ?? '',
      r = this.rules,
      now = this.needs.now()
    this.count.rank++
    this.needs.seen(me, i.member?.roles)
    if (this.book.leavesOut(me))
      return say('You are not counted, as you asked. `/count` begins again, from nothing.', { flags: PRIVATE })
    const m = this.book.of(me)
    if (!m || (!m.total && !m.tier))
      return say('You have no points yet. `/points` says what earns them.', { flags: PRIVATE })
    const next = nextTier(r, m.total, m.tier),
      streak = streakOf(m, now),
      bonus = r.streak.bonuses.find(b => b.days > streak),
      on = eventAt(r, now)
    return say(
      [
        `You have **${count(m.total)}** ${m.total === 1 ? 'point' : 'points'}${m.tier ? ` and hold **${m.tier}**` : ''}.`,
        next ? `${count(next.from - m.total)} more for **${next.role}**.` : 'That is the highest tier.',
        (streak ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row.` : 'No days in a row right now.') +
          (bonus ? ` ${bonus.days} in a row give +${count(bonus.points)}.` : ''),
        ...(on ? [`**${on.name}** is on: everything you earn counts ${on.times} times.`] : []),
      ].join('\n'),
      { flags: PRIVATE },
    )
  }
  /** Takes out everything about whoever asks. Nobody can ask it for somebody else. */
  private async forget(i: Asking) {
    const me = i.member?.user?.id
    if (!me || !i.data?.options?.some(o => o.name === 'sure' && o.value === true))
      return say('Nothing was removed.', { flags: PRIVATE })
    this.count.forget++
    this.names.delete(me)
    await this.needs.forget(me)
    return say(
      'Done. Your points and everything else I kept about you are removed, and your tier’s role goes too. You are not counted any more. I keep only your Discord number, to know that. `/count` begins again, from nothing.\nWhat I wrote in a channel before is still there: ask a maintainer to delete it.',
      { flags: PRIVATE },
    )
  }
  private async again(i: Asking) {
    const me = i.member?.user?.id
    return say(
      me && (await this.needs.count(me))
        ? 'You are counted from now on, beginning at nothing. `/points` says what earns points, and `/forget` stops it.'
        : 'You are counted already. `/forget` stops it, and removes what I keep about you.',
      { flags: PRIVATE },
    )
  }
  /** What earns points, from the rules themselves. */
  private points() {
    this.count.points++
    const lines = describe(this.rules, {
      channel: this.needs.channel,
      when: ms => `<t:${Math.floor(ms / 1000)}:f>`,
      linked: this.needs.linked(),
      now: this.needs.now(),
    })
    // A message holds 2000 characters. What is cut is at the end: events that are far off.
    while (lines.join('\n').length > 1900) lines.pop()
    return say(lines.join('\n'), { flags: PRIVATE })
  }
  /** The ten highest who are in the server, by the names that they go by there. Their names are written, not mentioned. */
  private async top() {
    this.count.top++
    const lines: string[] = []
    for (const [id, m] of this.book.top(LOOKED)) {
      if (lines.length === 10) break
      const name = await this.nameOf(id)
      if (name !== null) lines.push(`${lines.length + 1}. ${name}: ${count(m.total)}${m.tier ? `, ${m.tier}` : ''}`)
    }
    return say(
      lines.length
        ? ['**Most points**', ...lines].join('\n')
        : 'Nobody has points yet. `/points` says what earns them.',
    )
  }
  /** What somebody is called in the server, or null if they are no longer in it. */
  private async nameOf(id: string) {
    const now = this.needs.now(),
      known = this.names.get(id)
    if (known && now - known.at < FRESH) return known.name
    let name: string | null = null
    try {
      const m = await this.rest.get<{
        nick?: string | null
        user?: { username?: string; global_name?: string | null }
      }>(`/guilds/${this.home}/members/${id}`, { patience: 10_000 })
      name = plainName(m.nick || m.user?.global_name || m.user?.username || '')
    } catch (e) {
      if (!(e instanceof Refused && e.status === 404)) throw e
    }
    if (this.names.size > 500) this.names.clear()
    this.names.set(id, { name, at: now })
    return name
  }

  private send(i: Interaction, body: { type: number; data?: Partial<Message> }) {
    return this.rest.ask('POST', `/interactions/${i.id}/${i.token}/callback`, body, { patience: SOON, open: true })
  }
  private async reply(i: Interaction, data: Message) {
    await this.send(i, { type: 4, data })
  }
  private edit(i: Interaction, { flags: _, ...m }: Message) {
    return this.rest.ask('PATCH', `/webhooks/${i.application_id}/${i.token}/messages/@original`, m, {
      patience: 30_000,
      open: true,
    })
  }
}
