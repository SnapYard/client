import { randomInt } from 'node:crypto'
import { type Game, HOME } from './islands.ts'
import { button, type Interaction, type Message, PRIVATE, row, say } from './message.ts'
import type { Rest } from './rest.ts'
import type { Settings } from './settings.ts'
import type { Voices } from './voices.ts'

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** Milliseconds between invitations to one voice channel, and how many one person may send in how long. */
const LIMITS = { channel: 30_000, person: 5, spell: 300_000 }
/** So many that a message can hold them all. */
const CALLED = 70
/** Discord waits three seconds for an answer. One that comes later is worth nothing. */
const SOON = 2500

/** A link that brings everybody together. Its id is as hard to guess as a password of 24 letters. */
export function partyLink(site: string, island: string) {
  const id = Array.from({ length: 24 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return `${site}/?party=${id}&island=${island}`
}
const FOUR = 'Four play together. A fifth starts a second party.'
/** Discord's marks for being allowed to write in a channel, and for being allowed everything. */
const WRITES = (1n << 11n) | (1n << 3n)
/** Whether whoever gave the command may write where they gave it. Outside a server there is nobody to forbid it. */
function writes(i: Interaction) {
  if (!i.member) return true
  try {
    return (BigInt(i.member.permissions ?? '0') & WRITES) !== 0n
  } catch {
    return false
  }
}

/** Answers the commands. It remembers who called whom only as long as the limits need. */
export class Play {
  private readonly rest: Rest
  private readonly voices: Voices
  private readonly games: Game[]
  private readonly settings: Pick<Settings, 'site' | 'source'>
  private readonly now: () => number
  /** Commands that somebody else answers, always in private. */
  private readonly others: Record<string, (i: Interaction) => Promise<Message>>
  private readonly calledAt = new Map<string, number>()
  private readonly calls = new Map<string, number[]>()
  readonly count = { voice: 0, place: 0, refused: 0, tooSoon: 0, about: 0, failed: 0 }

  constructor(
    rest: Rest,
    voices: Voices,
    games: Game[],
    settings: Pick<Settings, 'site' | 'source'>,
    now: () => number = () => performance.now(),
    others: Play['others'] = {},
  ) {
    this.rest = rest
    this.voices = voices
    this.games = games
    this.settings = settings
    this.now = now
    this.others = others
  }

  /** Never throws: whatever goes wrong is told to whoever asked, if there is still time for it. */
  async answer(i: Interaction) {
    if (i.type !== 2) return
    let heard = false
    try {
      const deferred = await this.command(i, () => (heard = true))
      if (!deferred) heard = true
    } catch {
      this.count.failed++
      const sorry = say('That did not work. Try again in a minute.', { flags: PRIVATE })
      await (heard ? this.edit(i, sorry) : this.reply(i, sorry)).catch(() => {})
    }
  }
  private async command(i: Interaction, waiting: () => void) {
    if (i.data?.name === 'snapyard') return this.about(i)
    const name = i.data?.name ?? ''
    if (Object.hasOwn(this.others, name)) return this.reply(i, await this.others[name](i))
    if (i.data?.name !== 'play') return this.reply(i, say('I don’t know that command.', { flags: PRIVATE }))
    const user = i.member?.user?.id ?? i.user?.id ?? '',
      asked = i.data.options?.find(o => o.name === 'game')?.value ?? HOME,
      game = this.games.find(g => g.id === asked)
    if (!game) return this.reply(i, say('I don’t know that game. Pick one from the list.', { flags: PRIVATE }))
    // Calling a channel makes the bot write there and ring for everybody in it. So it is for those whom the server lets speak there
    // and write here, and nobody gets around a server's own rules by way of the bot.
    const open = writes(i),
      channel = open && this.voices.speaks(i.guild_id, user) ? this.voices.of(i.guild_id, user) : '',
      wait = this.wait(user, channel)
    if (wait) {
      this.count.tooSoon++
      const s = Math.ceil(wait.ms / 1000),
        when = `Try again in ${s < 90 ? `${s} ${s === 1 ? 'second' : 'seconds'}` : `${Math.ceil(s / 60)} minutes`}.`
      return this.reply(
        i,
        say(
          wait.channel
            ? `An invitation went to <#${channel}> a moment ago. Its button is in the channel’s chat. ${when}`
            : `That is a lot of invitations. ${when}`,
          { flags: PRIVATE },
        ),
      )
    }
    this.calls.set(user, [...(this.calls.get(user) ?? []), this.now()])
    return channel ? this.call(i, user, channel, game, waiting) : this.offer(i, game, !open)
  }

  /** Calls everybody in a voice channel. */
  private async call(i: Interaction, user: string, channel: string, game: Game, waiting: () => void) {
    // Taken at once, so that two who ask in the same moment do not both get through.
    this.calledAt.set(channel, this.now())
    const all = this.voices.in(i.guild_id!, channel),
      others = all.filter(id => id !== user),
      called = others.slice(0, CALLED),
      link = row(button('Play together', partyLink(this.settings.site, game.id)))
    try {
      await this.send(i, { type: 5, data: { flags: PRIVATE } })
    } catch (e) {
      this.calledAt.delete(channel)
      throw e
    }
    waiting()
    try {
      const more = others.length > called.length ? ' and everybody else here' : '',
        whom = called.length ? ` for ${called.map(id => `<@${id}>`).join(' ')}${more}` : ''
      await this.rest.ask(
        'POST',
        `/channels/${channel}/messages`,
        {
          ...say(
            `<@${user}> started **${game.name}**${whom}.\nPress the button and you all meet in the same game.\n${FOUR}`,
          ),
          ...link,
          allowed_mentions: { parse: [], users: [user, ...called] },
          // Who began it, for a program that counts games and may not read what a message says: see steward.ts. What follows the
          // dot makes each one another, and Discord is told not to take two alike for one message sent twice.
          nonce: `${user}.${(Math.floor(this.now()) % 46656).toString(36)}`,
          enforce_nonce: false,
        },
        { patience: 10_000 },
      )
    } catch {
      // Nobody was called, so nobody has to wait.
      this.calledAt.delete(channel)
      this.count.refused++
      await this.edit(
        i,
        say(`I couldn’t write in the chat of <#${channel}>, so nobody there has been told. The link is here instead.`),
      )
      await this.follow(i, this.here(game, link))
      return true
    }
    this.count.voice++
    const n = called.length,
      told =
        n === 1 ? 'One other person was told.' : n ? `${n} others were told.` : 'Nobody else is in the channel yet.'
    // They have been called, whether or not we can still say so.
    await this.edit(i, say(`The link is in the chat of <#${channel}>. ${told}`, link)).catch(() => this.count.failed++)
    return true
  }
  /** Answers in place, for whoever is there. `hidden` is for somebody who may not write there: only they see it. */
  private async offer(i: Interaction, game: Game, hidden = false) {
    const link = row(button('Play together', partyLink(this.settings.site, game.id)))
    await this.reply(
      i,
      hidden
        ? say(`A game of **${game.name}**. Pass the link on to whoever is to play.\n${FOUR}`, {
            flags: PRIVATE,
            ...link,
          })
        : this.here(game, link),
    )
    this.count.place++
  }
  private here(game: Game, link: Partial<Message>) {
    return say(
      `A game of **${game.name}** for whoever is here.\nEverybody who presses the button meets in the same game.\n${FOUR}`,
      link,
    )
  }
  private async about(i: Interaction) {
    const { site, source } = this.settings
    await this.reply(
      i,
      say(
        'Snapyard is a brick-building game that runs in your browser. Build cars, boats and flying machines, then drive them. Up to four can share an island. It is free, and you need no account.\nUse `/play` in a voice channel to start a game with everybody there.',
        { flags: PRIVATE, ...row(button('Play Snapyard', site), ...(source ? [button('Source code', source)] : [])) },
      ),
    )
    this.count.about++
  }

  /** How long somebody has to wait, if they do, and whether that is for the channel. */
  private wait(user: string, channel: string) {
    const now = this.now()
    for (const [c, at] of this.calledAt) if (now - at >= LIMITS.channel) this.calledAt.delete(c)
    for (const [u, all] of this.calls) {
      const left = all.filter(at => now - at < LIMITS.spell)
      if (left.length) this.calls.set(u, left)
      else this.calls.delete(u)
    }
    const at = this.calledAt.get(channel),
      mine = this.calls.get(user) ?? []
    if (at !== undefined) return { ms: at + LIMITS.channel - now, channel: true }
    return mine.length >= LIMITS.person ? { ms: mine[0] + LIMITS.spell - now, channel: false } : null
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
  private follow(i: Interaction, m: Message) {
    return this.rest.ask('POST', `/webhooks/${i.application_id}/${i.token}`, m, { patience: 30_000, open: true })
  }
}
