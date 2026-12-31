import { type Book, LIKES } from '../points/book.ts'
import type { Rules } from '../points/rules.ts'
import { isId } from '../settings.ts'
import type { Rest } from '../rest.ts'
import type { Earning } from './earning.ts'
import type { Place } from './place.ts'
import { playBot } from './start.ts'

interface Person {
  id?: string
  bot?: boolean
}
type Holder = Person & { member?: { roles?: string[] } }
/** What is read of a message. What it says is not among it: Discord leaves that empty for this bot. */
export interface Posted {
  id?: string
  channel_id?: string
  type?: number
  webhook_id?: string
  application_id?: string
  nonce?: unknown
  author?: Person
  member?: { roles?: string[] }
  mentions?: Holder[]
  /** Who used the command that a message answers. */
  interaction_metadata?: { type?: number; user?: Person }
  /** The older form of the same, which also names the command. */
  interaction?: { name?: string }
}

/** Reads builds, games and reactions out of what is posted, and has them counted. */
export class Posts {
  /** The play bot: its application, and the user that it posts as, once `begin` has asked. */
  private readonly app: string
  private player = ''
  private readonly book: Book
  private readonly rules: Rules
  private readonly place: Place
  private readonly earning: Earning
  private readonly now: () => number
  constructor(app: string, book: Book, rules: Rules, place: Place, earning: Earning, now: () => number) {
    this.app = app
    this.book = book
    this.rules = rules
    this.place = place
    this.earning = earning
    this.now = now
  }
  /** Finds out who the play bot is in this server. */
  async begin(rest: Rest, home: string) {
    this.player = await playBot(rest, this.app, home)
  }
  /** A message was posted: a build that somebody shows, or the play bot saying that a game began. */
  message(m: Posted) {
    const author = m.author?.id
    if (!isId(author) || !isId(m.id)) return
    if (author === this.player || m.application_id === this.app) return this.game(m)
    // An answer to somebody else, a notice of Discord's and what a webhook posts are not builds.
    if (m.channel_id !== this.place.builds || m.author?.bot || m.webhook_id || m.type !== 0) return
    if (this.book.leavesOut(author)) return
    const days = this.rules.earn.liked.days!
    this.book.posts.set(m.id, { author, at: Math.floor(this.now() / 1000), liked: [] })
    this.book.prune(this.now(), days)
    this.earning.save()
    this.earning.gain(author, 'shown', m.member?.roles)
  }
  /**
   * The play bot posted. Who began the game is whoever used the command that the message answers, which Discord says by itself, or else
   * whom the play bot names in the message's nonce: their number, alone or with something after a dot to make each nonce another. Without
   * either, nobody is known to have begun it, and everybody mentioned was called.
   */
  private game(m: Posted) {
    if (m.interaction && m.interaction.name !== 'play') return
    const called = (m.mentions ?? []).filter(p => isId(p.id) && !p.bot),
      asked = m.interaction_metadata,
      said = typeof m.nonce === 'string' ? (/^(\d{17,20})(\.[\w-]*)?$/.exec(m.nonce)?.[1] ?? '') : '',
      named = called.some(p => p.id === said) ? said : '',
      starter = asked?.type === 2 && isId(asked.user?.id) && !asked.user.bot ? asked.user.id : named
    if (starter) this.earning.gain(starter, 'play', called.find(p => p.id === starter)?.member?.roles)
    for (const p of called) if (p.id !== starter) this.earning.gain(p.id!, 'joined', p.member?.roles)
  }
  /** Somebody reacted. It counts once for each person and post, never for the author, and never from a bot. */
  reaction(d: Record<string, unknown>) {
    const post = d.channel_id === this.place.builds ? this.book.posts.get(String(d.message_id)) : undefined,
      who = d.user_id,
      // Without a word of who somebody is, they might be a bot.
      by = (d.member as { user?: Person } | undefined)?.user
    if (!post || !isId(who) || who === post.author || !by || by.bot) return
    // To count once, a reaction has to be remembered, and of whoever is not counted nothing is.
    if (post.liked.includes(who) || post.liked.length >= LIKES || this.book.leavesOut(who)) return
    if (post.at < Math.floor(this.now() / 1000) - this.rules.earn.liked.days! * 86_400) return
    post.liked.push(who)
    this.earning.save()
    this.earning.gain(post.author, 'liked')
  }
  /** Messages were deleted. */
  deleted(ids: unknown[]) {
    let gone = 0
    for (const id of ids) if (this.book.posts.delete(String(id))) gone++
    if (gone) this.earning.save()
  }
}
