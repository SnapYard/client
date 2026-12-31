// Keeps the points of one Discord server, gives the roles of its tiers and answers its commands there. See README.md here.
import { Gateway, type Pace } from './gateway.ts'
import type { Interaction } from './message.ts'
import { Answers } from './points/answers.ts'
import { Book } from './points/book.ts'
import { hold, Inbox } from './points/desk.ts'
import { dayOf } from './points/earn.ts'
import { carry } from './points/hand.ts'
import { whoLeft } from './points/leaving.ts'
import { Linked } from './points/linked.ts'
import { Ladder } from './points/roles.ts'
import { readRules, type Rules } from './points/rules.ts'
import { Company } from './points/talk.ts'
import { Refused, type Rest } from './rest.ts'
import { speakAs } from './speak.ts'
import { Earning } from './steward/earning.ts'
import { Fitting } from './steward/fitting.ts'
import { Place } from './steward/place.ts'
import { type Posted, Posts } from './steward/posts.ts'
import { type StewardSettings, stewardSettings } from './steward/settings.ts'
import { register } from './steward/start.ts'
import { type Server, Voices } from './voices.ts'

export { type StewardSettings, stewardSettings } from './steward/settings.ts'

/**
 * What it asks to hear of: the server with its roles and channels, who is in which voice channel, that a message was posted, and that
 * somebody reacted to one. None of these is privileged, and it never asks for what messages say.
 */
export const INTENTS = (1 << 0) | (1 << 7) | (1 << 9) | (1 << 10)
/** Ends the program so that nothing starts it again: what is wrong has to be put right by hand. */
const HOPELESS = 78
const REASON = 'Snapyard tiers'

export interface Told {
  note?(text: string): void
  over?(why: string): void
  /** For tests: where Discord is, how it is called, and what the time is. */
  api?: string
  pace?: Pace
  now?(): number
  /** Milliseconds between two looks at the voice channels, and at what the tool has left. 0 for never: then somebody calls by hand. */
  every?: { minute: number; desk: number }
}
type Said = Record<string, unknown>

/**
 * The steward: one line to Discord as the bot that looks after the server, the points, and the roles that they lead to. This joins the
 * parts, which are in steward/ and points/, and takes each thing that Discord says to the one that it is for.
 */
export class Steward {
  readonly book: Book
  readonly rules: Rules
  readonly ladder: Ladder
  readonly voices = new Voices()
  readonly answers: Answers
  readonly line: Gateway
  /** What it has done, as numbers. */
  readonly count = { awards: 0, points: 0, tiers: 0, elsewhere: 0, unsaved: 0, byHand: 0 }
  private readonly s: StewardSettings
  private readonly rest: Rest
  private readonly app: string
  private readonly me: string
  private readonly release: () => void
  private readonly note: (text: string) => void
  private readonly now: () => number
  private readonly every: { minute: number; desk: number }
  private readonly company: Company
  private readonly inbox: Inbox
  private readonly place: Place
  private readonly fitting: Fitting
  private readonly earning: Earning
  private readonly posts: Posts
  private timers: ReturnType<typeof setInterval>[] = []
  /** The UTC day on which it last looked for members who have left. */
  private swept = 0
  private stopping: Promise<void> | null = null
  /** What it does when Discord says that something happened in its server. Whatever is not here is not looked at. */
  private readonly events = new Map<string, (d: Said) => void>([
    [
      'GUILD_CREATE',
      d => {
        this.voice()
        this.voices.server(d as Server)
        this.place.lookSoon()
      },
    ],
    [
      'GUILD_DELETE',
      d => {
        this.voices.left(this.home)
        if (!d.unavailable) this.line.fail('the bot has been taken out of the server')
      },
    ],
    [
      'VOICE_STATE_UPDATE',
      d => {
        // What was earned until now is counted before anybody moves.
        this.voice()
        this.voices.moved(d)
      },
    ],
    ['MESSAGE_CREATE', d => this.posts.message(d as Posted)],
    ['MESSAGE_DELETE', d => this.posts.deleted([d.id])],
    ['MESSAGE_DELETE_BULK', d => this.posts.deleted(Array.isArray(d.ids) ? d.ids : [])],
    ['MESSAGE_REACTION_ADD', d => this.posts.reaction(d)],
    ['INTERACTION_CREATE', d => void this.answers.answer(d as unknown as Interaction)],
    [
      'GUILD_MEMBER_UPDATE',
      d => {
        if ((d.user as { id?: string } | undefined)?.id === this.me) this.place.lookSoon()
      },
    ],
    ...['GUILD_UPDATE', 'GUILD_ROLE_CREATE', 'GUILD_ROLE_UPDATE', 'GUILD_ROLE_DELETE'].map(
      type => [type, () => this.place.lookSoon()] as const,
    ),
    ...['CHANNEL_CREATE', 'CHANNEL_UPDATE', 'CHANNEL_DELETE'].map(type => [type, () => this.place.lookSoon()] as const),
  ])

  constructor(
    s: StewardSettings,
    rules: Rules,
    book: Book,
    bot: { rest: Rest; app: string; me: string; release(): void },
    { note = console.log, over = () => {}, pace, now = Date.now, every = { minute: 60_000, desk: 1500 } }: Told = {},
  ) {
    const home = s.keys.home
    this.s = s
    this.rules = rules
    this.book = book
    this.rest = bot.rest
    this.app = bot.app
    this.me = bot.me
    this.release = bot.release
    this.note = text => note(bot.rest.hide(text))
    this.now = now
    this.every = every
    this.ladder = new Ladder(bot.rest, home, rules, this.note)
    this.company = new Company(this.voices, home)
    this.place = new Place(bot.rest, home, bot.me, this.ladder, rules.builds)
    this.fitting = new Fitting(book, this.ladder, now)
    const links = s.links ? new Linked(s.links) : null
    this.earning = new Earning({
      book,
      rules,
      ladder: this.ladder,
      fitting: this.fitting,
      links,
      now,
      count: this.count,
    })
    this.posts = new Posts(s.keys.apps.play, book, rules, this.place, this.earning, now)
    this.inbox = new Inbox(s.file, job => {
      this.count.byHand++
      return carry(job, { book, rules, ladder: this.ladder, rest: bot.rest, home, now })
    })
    this.answers = new Answers(bot.rest, book, rules, home, {
      now,
      channel: name => this.place.linkTo(name),
      linked: () => !!links,
      seen: (user, holds) => this.earning.seen(user, holds),
      forget: user => this.leaveOut(user),
      count: async user => {
        const was = book.countAgain(user)
        if (was) await book.save()
        return was
      },
    })
    this.line = new Gateway(
      bot.rest,
      s.keys.token('admin'),
      INTENTS,
      {
        note: this.note,
        hear: (type, d) => this.hear(type, d),
        over: why => {
          // What is known is written down, and the file is free for the tool.
          void this.stop()
          over(why)
        },
      },
      pace,
    )
  }
  private get home() {
    return this.s.keys.home
  }
  /** Looks at the server, which fails if the bot is not in it, and then begins to listen. */
  async begin() {
    try {
      await this.place.look()
    } catch (e) {
      if (!(e instanceof Refused) || e.status < 403 || e.status > 404) throw e
      throw new Error(`The bot is not in the server that DISCORD_HOME names, or may not look at it: ${e.message}`, {
        cause: e,
      })
    }
    await register(this.rest, this.app, this.home, this.note)
    await this.posts.begin(this.rest, this.home)
    await this.earning.connections()
    this.inbox.clear()
    void this.sweep()
    this.line.start()
    if (this.every.minute) this.timers.push(setInterval(() => this.minute(), this.every.minute))
    if (this.every.desk) this.timers.push(setInterval(() => void this.desk(), this.every.desk))
  }
  /** Lets the pending writes and role changes finish, and lets go of the file. Whoever asks again waits for the same. */
  stop() {
    return (this.stopping ??= this.end())
  }
  private async end() {
    this.timers.forEach(clearInterval)
    this.place.stop()
    this.line.stop()
    // What the tool handed over and is half done is finished before the file is let go of.
    await this.inbox.idle()
    // Whoever has connected an account earns their bonus now or after the next start, and never once the file is somebody else's.
    await this.earning.idle()
    await this.fitting.idle()
    await this.book.save().catch(() => this.count.unsaved++)
    this.release()
  }
  /** Takes up what the tool has left for it. */
  desk() {
    return this.inbox.look()
  }

  private hear(type: string, d: Said) {
    if (type === 'READY') {
      this.voices.clear()
      const { id } = (d.application ?? {}) as { id?: string }
      if (id !== this.app)
        this.line.fail('the token is not that of the bot that looks after your server. See discord/README.md')
      return
    }
    if (type === 'RESUMED') return
    // It serves one server. Whatever happens in another is not looked at.
    if ((/^GUILD_(CREATE|UPDATE|DELETE)$/.test(type) ? d.id : d.guild_id) !== this.home) this.count.elsewhere++
    else this.events.get(type)?.(d)
  }

  /** Somebody asked for it with /forget. Their tier's role goes after the answer, because Discord may take its time. */
  private async leaveOut(user: string) {
    this.book.leaveOut(user)
    this.fitting.forget(user)
    await this.book.save()
    this.fitting.owe(user)
  }
  /** Once a day: whoever left the server a while ago is forgotten, and so are posts that are too old to count. */
  private async sweep() {
    this.swept = dayOf(this.now())
    if (this.book.prune(this.now(), this.rules.earn.liked.days!)) this.earning.save()
    try {
      const left = await whoLeft(this.book, this.rest, this.home, this.me, () => this.now())
      if (this.stopping) return
      for (const id of left) this.book.forget(id)
      this.earning.save()
    } catch (e) {
      // The list is asked for in parts, by the number of the last member of the part before.
      const why = e instanceof Error ? e.message.replace(/after=\d+/, 'after=…') : 'unknown fault'
      this.ladder.once(`It could not be seen who has left, so nobody is forgotten for that: ${why}`)
    }
  }
  /** Counts the time in voice channels up to now. */
  private voice() {
    const spell = this.rules.earn.voice.minutes! * 60_000,
      skip = (id: string) => this.book.leavesOut(id)
    for (const [id, n] of this.company.since(this.now(), spell, this.line.up, this.place.idle, skip))
      this.earning.gain(id, 'voice', undefined, n)
  }
  /** Once a minute: time in voice, accounts that were connected since, a server that could not be looked at, and once a day who has left. */
  minute() {
    this.voice()
    void this.earning.connections()
    this.place.retry()
    if (this.swept !== dayOf(this.now())) void this.sweep()
  }
  /** Numbers only: never who or what. */
  counts() {
    const { sessions, resumed, dropped, faults } = this.line.count,
      c = this.count,
      l = this.ladder.count,
      a = this.answers.count
    return (
      `${this.book.size} members with points. Earned: ${c.points} points in ${c.awards} awards, ${c.tiers} new tiers, ${c.byHand} done by hand. ` +
      `Roles: ${l.given} given, ${l.taken} taken, ${l.announced} announced, ${l.refused} refused. ` +
      `Asked: ${a.rank} rank, ${a.top} top, ${a.points} points, ${a.forget} forget, ${a.failed} failed. ` +
      `Elsewhere: ${c.elsewhere}. Not written: ${c.unsaved}. ` +
      `Line: ${sessions} sessions, ${resumed} picked up, ${dropped} dropped, ${faults} faults. ` +
      `Requests: ${this.rest.count.asked}, ${this.rest.count.refused} refused, ${this.rest.count.waited} waits`
    )
  }
}

/** Starts the steward. Throws in words if it cannot run: the settings, the rules, the file, the token or the server. */
export async function run(s: StewardSettings, told: Told = {}) {
  const rules = readRules(s.rules || undefined),
    held = hold(s.file)
  if ('by' in held)
    throw new Error(
      `Another program (process ${held.by}) has ${s.file} open: a steward that is already running, or the tool at work`,
    )
  try {
    const book = await Book.open(s.file),
      { rest, id: app } = await speakAs('admin', s.keys, told.api, REASON),
      me = (await rest.get<{ id: string }>('/users/@me')).id,
      steward = new Steward(s, rules, book, { rest, app, me, release: held.release }, told)
    await steward.begin()
    return steward
  } catch (e) {
    held.release()
    throw e
  }
}

if (import.meta.main) {
  let steward: Steward | undefined
  try {
    steward = await run(stewardSettings(), {
      over: why => {
        console.error(`Stopped, because ${why}`)
        process.exitCode = HOPELESS
        // The steward writes down what it knows by itself when its line is over. This waits for that, whether or not it is known here yet.
        void Promise.resolve(steward?.stop()).finally(() => setTimeout(() => process.exit(), 200))
      },
    })
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'It could not start')
    // What may be over in a minute is worth another try. What is wrong with the settings is not.
    const passing =
      e instanceof TypeError ||
      (e instanceof Error && e.name === 'TimeoutError') ||
      (e instanceof Refused && e.status >= 500)
    process.exit(passing ? 1 : HOPELESS)
  }
  const s = steward
  console.log(`The steward is running, with ${s.book.size} members in its file`)
  // What was not foreseen is counted by its kind. Its message could have somebody's number in it.
  process.on('unhandledRejection', e => console.error(`Fault: ${e instanceof Error ? e.name : 'unknown'}`))
  setInterval(() => console.log(s.counts()), 3_600_000).unref()
  for (const sign of ['SIGTERM', 'SIGINT'] as const)
    process.once(sign, () => {
      console.log(s.counts())
      void s.stop().finally(() => setTimeout(() => process.exit(0), 300))
    })
}
