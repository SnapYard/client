import { Gateway, type Pace } from './gateway.ts'
import { type Game, readGames } from './islands.ts'
import { Connecting, type Pretended } from './link/connecting.ts'
import { type LinkSettings, linkSettings } from './link/settings.ts'
import type { Interaction } from './message.ts'
import { Play } from './play.ts'
import { Rest } from './rest.ts'
import { type Settings, settings } from './settings.ts'
import { startVideos } from './videos.ts'
import { type Server, Voices } from './voices.ts'

/** What this bot asks to hear of: servers and their channels, and who is in which voice channel. */
export const INTENTS = (1 << 0) | (1 << 7)
/** Ends the program so that nothing starts it again: what is wrong has to be put right by hand. */
const HOPELESS = 78

export interface Told {
  note?(text: string): void
  over?(why: string): void
  games?: Game[]
  /** For tests: where Discord is, how it is called, and what the time is. */
  api?: string
  pace?: Pace
  now?(): number
  /** Where connected accounts are kept, and what stands for Google in tests. */
  links?: LinkSettings | null
  accounts?: Pretended['accounts']
}
/** The bot: one line to Discord, who is in which voice channel, and the answers to its commands. */
export function run(
  s: Settings,
  { note = console.log, over = () => {}, games = readGames(), api, pace, now, links = null, accounts }: Told = {},
) {
  const rest = new Rest(s.token, api),
    voices = new Voices(),
    connecting = new Connecting(s, rest, links, { api, now, accounts }),
    play = new Play(rest, voices, games, s, now, connecting.answers.commands),
    line = new Gateway(
      rest,
      s.token,
      INTENTS,
      {
        note: text => note(rest.hide(text)),
        over,
        hear(type, d) {
          if (type === 'READY') {
            voices.clear()
            const { id } = (d.application ?? {}) as { id?: string }
            if (id !== s.app) line.fail('the token is not that of the bot that people play with. See discord/README.md')
          } else if (type === 'GUILD_CREATE') voices.server(d as Server)
          else if (type === 'GUILD_DELETE') voices.left(d.id as string)
          else if (type === 'VOICE_STATE_UPDATE') voices.moved(d)
          else if (type === 'INTERACTION_CREATE') void play.answer(d as unknown as Interaction)
        },
      },
      pace,
    )
  line.start()
  const opened = connecting.open(note)
  return {
    connecting,
    opened,
    voices,
    line,
    play,
    /** Numbers only: never who, where or what. */
    counts: () => {
      const { sessions, resumed, dropped, faults } = line.count,
        p = play.count
      return (
        `${voices.size} servers. Invitations: ${p.voice} to voice channels, ${p.place} in place, ${p.refused} not allowed, ${p.tooSoon} too soon. ` +
        `Asked about the game: ${p.about}. Failed: ${p.failed}. ` +
        `Line: ${sessions} sessions, ${resumed} picked up, ${dropped} dropped, ${faults} faults. ` +
        `Requests: ${rest.count.asked}, ${rest.count.refused} refused, ${rest.count.waited} waits. ${connecting.counts()}`
      )
    },
    stop() {
      line.stop()
      connecting.stop()
    },
  }
}

/** A bot may be in this many servers on one line to Discord. */
const SERVERS = 2500
/**
 * The line to Discord is over for good. The door that the game's pages knock at needs no line, and nobody can delete their account
 * while it is shut, so where there is one the program stays, and only says each hour what is wrong. Without one it leaves.
 */
export async function gaveUp(
  why: string,
  bot: Pick<ReturnType<typeof run>, 'opened' | 'connecting'>,
  leave: () => void,
) {
  await bot.opened
  if (!bot.connecting.door) return leave()
  return `Nobody can be called to a game, because ${why}. Accounts can still be connected and disconnected`
}

if (import.meta.main) {
  let s: Settings
  try {
    s = settings()
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'The settings could not be read')
    process.exit(HOPELESS)
  }
  let links: LinkSettings | null = null
  try {
    links = linkSettings()
  } catch (e) {
    // People can still be called to a game.
    console.error(e instanceof Error ? e.message : 'The settings for connecting accounts could not be read')
  }
  let wrong = ''
  const bot = run(s, {
    links,
    over: why => {
      console.error(`Stopped, because ${why}`)
      void gaveUp(why, bot, () => {
        process.exitCode = HOPELESS
        setTimeout(() => process.exit(), 200)
      }).then(still => still && console.error((wrong = still)))
    },
  })
  startVideos()
  // What was not foreseen is counted by its kind. Its message could have somebody's words in it.
  process.on('unhandledRejection', e => console.error(`Fault: ${e instanceof Error ? e.name : 'unknown'}`))
  setInterval(() => {
    console.log(bot.counts())
    if (wrong) console.error(wrong)
    // Long before the line is refused for having too many servers on it, so that there is time to split it up.
    if (bot.voices.size > SERVERS * 0.75)
      console.error(`In ${bot.voices.size} servers. One line serves ${SERVERS}: see discord/README.md`)
  }, 3_600_000).unref()
  for (const sign of ['SIGTERM', 'SIGINT'] as const)
    process.once(sign, () => {
      console.log(bot.counts())
      bot.stop()
      setTimeout(() => process.exit(0), 300)
    })
}
