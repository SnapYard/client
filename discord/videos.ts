import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, statSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { fetchFeed, FULL, type Video } from './feed.ts'
import { Refused, Rest, TooBusy } from './rest.ts'

/** Posts the new videos of one YouTube channel in one channel of one server, each of them once. */

const MINUTE = 60_000
/** YouTube keeps an answer for 15 minutes, so looking more often would find little sooner. */
const EVERY = 5 * MINUTE,
  /** The longest between two looks, after things went wrong. */
  LONGEST = 30 * MINUTE,
  /** After so long a video that could not be posted is no longer news. */
  LATE = 3 * 24 * 60 * MINUTE,
  /** The most that are posted from one look. Of more than that, the newest are. */
  AT_ONCE = 5,
  REMEMBERED = 500

/** An address that can write in one channel, and the role that it calls. Whoever has it can post there. */
export interface Hook {
  id: string
  token: string
  role: string
}
export const writeHook = (h: Hook) => `https://discord.com/api/webhooks/${h.id}/${h.token} ${h.role}\n`
export function readHook(text: string): Hook {
  const [, id, token, role] =
    /^https:\/\/discord\.com\/api\/webhooks\/(\d{17,20})\/([\w-]{50,100}) (\d{17,20})$/.exec(text.trim()) ?? []
  if (!id) throw new Error('what is in the file for videos is not what “manage.ts videos make” writes')
  return { id, token, role }
}

/** What is known from one start to the next. */
interface Book {
  channel: string
  /** Older ones were there before us, whether or not the list had room for them. */
  floor: number
  seen: string[]
  /** Still to be posted, and since when. */
  waiting: Record<string, number>
  /** Written down before it is posted. If it is still here at a start, nobody knows whether it was. */
  sending?: string
}
const isBook = (v: unknown): v is Book => {
  const b = v as Partial<Book> | null
  return (
    !!b &&
    typeof b.channel === 'string' &&
    typeof b.floor === 'number' &&
    Array.isArray(b.seen) &&
    !!b.waiting &&
    typeof b.waiting === 'object'
  )
}
/** On the disk before this returns, and never half of it. */
function write(file: string, b: Book) {
  const next = `${file}.new`,
    f = openSync(next, 'w', 0o600)
  try {
    writeSync(f, JSON.stringify(b))
    fsyncSync(f)
  } finally {
    closeSync(f)
  }
  renameSync(next, file)
}

/** What a video's title looks like in a message: nothing in it can call anybody, or be a link or a format. */
const quiet = (title: string) =>
  [...title]
    .slice(0, 200)
    .join('')
    .replace(/[\\*_~`|<>[\]()#:]/g, '\\$&')
export function words(v: Video, role: string) {
  const content = `${role ? `<@&${role}> ` : ''}${v.short ? 'A new Short' : 'New'} on our YouTube channel: **${quiet(v.title) || 'a video'}**\nhttps://www.youtube.com/watch?v=${v.id}`
  return { content, allowed_mentions: { parse: [], roles: role ? [role] : [] } }
}

export interface VideoSettings {
  channel: string
  hook: Hook
  /** The file to remember in. */
  file: string
}
/** Nothing if no channel is named: then nobody asked for this. */
export function videoSettings(env: Record<string, string | undefined>): VideoSettings | null {
  const channel = env.YOUTUBE_CHANNEL?.trim(),
    from = env.DISCORD_VIDEOS_FILE,
    folder = env.DISCORD_VIDEOS_STATE || env.STATE_DIRECTORY?.split(':')[0]
  if (!channel) return null
  if (!/^UC[\w-]{22}$/.test(channel))
    throw new Error('YOUTUBE_CHANNEL must be the id of a channel: UC and 22 more letters')
  if (!from) throw new Error('DISCORD_VIDEOS_FILE does not name the file that “manage.ts videos make” wrote')
  if (!folder) throw new Error('DISCORD_VIDEOS_STATE does not name a folder to remember in')
  let text: string
  try {
    text = readFileSync(from, 'utf8')
    if (statSync(from).mode & 0o077 && !env.CREDENTIALS_DIRECTORY)
      throw new Error(`others on this computer may read ${from}. Run: chmod 600 ${from}`)
  } catch (e) {
    const { code, message } = e as NodeJS.ErrnoException
    throw new Error(code ? `the file for videos could not be read: ${code}` : message, { cause: e })
  }
  return { channel, hook: readHook(text), file: join(folder, 'videos.json') }
}

interface Where {
  note?(text: string): void
  /** For tests: where Discord and YouTube are, what the time is, and how often to look. */
  api?: string
  feed?: string
  now?(): number
  every?: number
}
/** Codes of a line that was never open, so that nothing can have been sent on it. */
const UNSENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT'])

export class Videos {
  private readonly s: VideoSettings
  private readonly rest: Rest
  private readonly note: (text: string) => void
  private readonly feed: string | undefined
  private readonly now: () => number
  private readonly every: number
  private book: Book | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private stopped = false
  private fails = 0
  /** Discord has said that the address is no longer one, and wants no more calls to it. */
  private gone = false
  constructor(s: VideoSettings, { note = console.log, api, feed, now = Date.now, every = EVERY }: Where = {}) {
    this.s = s
    // It speaks as no bot. The address is all that it has, and is kept out of whatever is said.
    this.rest = new Rest(s.hook.token, api)
    this.note = text => note(`Videos: ${this.rest.hide(text)}`)
    this.feed = feed
    this.now = now
    this.every = every
    this.recall()
  }
  private recall() {
    const { file, channel } = this.s
    if (!existsSync(file)) return
    let b: unknown
    try {
      b = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      b = null
    }
    if (!isBook(b)) this.note('what was remembered cannot be read, so this begins again and posts nothing old')
    else if (b.channel === channel) this.book = b
  }
  private save() {
    const b = this.book!
    b.seen = b.seen.slice(-REMEMBERED)
    try {
      write(this.s.file, b)
    } catch (e) {
      throw new Error(`nothing can be remembered (${(e as NodeJS.ErrnoException).code}), so nothing is posted`, {
        cause: e,
      })
    }
  }
  private done(id: string) {
    const b = this.book!
    delete b.waiting[id]
    delete b.sending
    if (!b.seen.includes(id)) b.seen.push(id)
  }

  /** Looks once, and posts what is new. Throws if that did not work and is worth another try. */
  async look() {
    if (this.book?.sending) {
      const id = this.book.sending
      this.done(id)
      this.save()
      this.note(`it is not certain that ${id} was posted. It is not posted again: look in the channel`)
    }
    const list = await fetchFeed(this.s.channel, this.feed)
    if (!this.book) {
      const oldest = Math.min(...list.map(v => v.published))
      this.book = {
        channel: this.s.channel,
        floor: list.length >= FULL ? oldest : list.length ? 0 : this.now(),
        seen: list.map(v => v.id),
        waiting: {},
      }
      try {
        this.save()
      } catch (e) {
        this.book = null
        throw e
      }
      this.note(`${list.length} are there already. The next new one is posted`)
      return
    }
    const news = this.sort(this.book, list)
    if (news.length && !this.gone) await this.post(news)
  }
  /** Finds what is still to be posted, the oldest first. */
  private sort(b: Book, list: Video[]) {
    const was = JSON.stringify(b),
      seen = new Set(b.seen)
    for (const v of list)
      if (!seen.has(v.id)) {
        if (v.published < b.floor) this.done(v.id)
        else b.waiting[v.id] ??= this.now()
      }
    // Taken down before it was posted.
    for (const id of Object.keys(b.waiting)) if (!list.some(v => v.id === id)) delete b.waiting[id]
    const news = list.filter(v => v.id in b.waiting).toSorted((a, z) => a.published - z.published),
      late = news.filter(v => this.now() - b.waiting[v.id] > LATE),
      left = news.filter(v => !late.includes(v)),
      over = left.splice(0, Math.max(0, left.length - AT_ONCE))
    for (const v of [...late, ...over]) this.done(v.id)
    if (late.length) this.note(`gave up on ${late.length} that could not be posted for three days`)
    if (over.length) this.note(`${over.length} more came at once than are posted, and are passed over`)
    if (JSON.stringify(b) !== was) this.save()
    return left
  }
  private async post(news: Video[]) {
    const { id, token, role } = this.s.hook,
      at = `/webhooks/${id}/${token}`,
      how = { open: true, patience: 20_000 },
      b = this.book!
    let called = false,
      no: unknown
    try {
      // While Discord is down this fails, and nothing has been risked.
      await this.rest.get(at, how)
      for (const v of news) {
        const call: boolean = !v.short && !called
        b.sending = v.id
        try {
          this.save()
        } catch (e) {
          delete b.sending
          throw e
        }
        try {
          await this.rest.ask('POST', `${at}?wait=true`, words(v, call ? role : ''), how)
          this.note(`posted ${v.id}`)
          called ||= call
        } catch (e) {
          if (!this.refused(e))
            this.note(`Discord did not say whether ${v.id} was posted. It is not posted again: look in the channel`)
          else {
            delete b.sending
            this.save()
            // One that it does not like need not keep the others waiting.
            if (!(e instanceof Refused) || e.status !== 400) throw e
            no = e
            continue
          }
        }
        this.done(v.id)
        this.save()
      }
    } catch (e) {
      if (!(e instanceof Refused) || ![401, 403, 404].includes(e.status)) throw e
      this.gone = true
      this.note(
        `${e.message}. Nothing more is posted until there is a new address: see “Posting new videos” in discord/README.md`,
      )
      return
    }
    if (no) throw no
  }
  /** Whether it is certain that nothing was posted. */
  private refused(e: unknown) {
    if (e instanceof Refused) return e.status < 500
    return e instanceof TooBusy || UNSENT.has((e as { cause?: { code?: string } }).cause?.code ?? '')
  }

  start() {
    void this.turn()
    return this
  }
  private async turn() {
    try {
      await this.look()
      if (this.fails) this.note('works again')
      this.fails = 0
    } catch (e) {
      this.fails++
      this.note(`${e instanceof Error ? e.message : 'it failed'}. Trying again later`)
    }
    if (this.stopped) return
    const wait = Math.min(Math.max(LONGEST, this.every), this.every * 2 ** Math.max(0, this.fails - 1))
    this.timer = setTimeout(() => void this.turn(), wait * (0.9 + Math.random() / 5))
    this.timer.unref()
  }
  stop() {
    this.stopped = true
    clearTimeout(this.timer)
  }
}

/** Begins, if the settings ask for it. Whatever is wrong with them is said, and the rest of the bot goes on. */
export function startVideos(env: Record<string, string | undefined> = process.env, where: Where = {}) {
  try {
    const s = videoSettings(env)
    return s && new Videos(s, where).start()
  } catch (e) {
    const note = where.note ?? console.log
    note(`Videos: off, because ${e instanceof Error ? e.message : 'the settings could not be read'}`)
    return null
  }
}
