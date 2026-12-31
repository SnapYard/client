import { readFileSync, statSync } from 'node:fs'

/** What the bot is told, all of it by the environment. */
export interface Settings {
  token: string
  /** The application that the token must belong to. */
  app: string
  /** Where the game is. */
  site: string
  /** Where its source is, once that is public. */
  source: string
}
type Env = Record<string, string | undefined>

export const isId = (v: unknown): v is string => typeof v === 'string' && /^\d{17,20}$/.test(v)

const web = (name: string, v: string) => {
  let url: URL
  try {
    url = new URL(v)
  } catch {
    throw new Error(`${name} is not a web address`)
  }
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw new Error(`${name} must begin with https://`)
  return url.href.replace(/\/+$/, '')
}

/** Reads a token from the file that this setting names. What goes wrong is said without a word of what is in it. */
export function readToken(setting: string, file: string | undefined, warn: (text: string) => void = console.error) {
  if (!file) throw new Error(`Set ${setting} to the path of a file that holds the bot’s token`)
  let text: string
  try {
    text = readFileSync(file, 'utf8').trim()
    if (statSync(file).mode & 0o077) warn(`Others on this computer may read ${file}. Run: chmod 600 ${file}`)
  } catch (e) {
    throw new Error(`The token’s file could not be read: ${(e as NodeJS.ErrnoException).code ?? 'unknown error'}`)
  }
  if (!/^[\w.-]{50,200}$/.test(text)) throw new Error('What is in the token’s file does not look like a bot’s token')
  return text
}

/** The two bots: the one that people play with, and the one that looks after a server. */
export type Which = 'play' | 'admin'
export const FILES = { play: 'DISCORD_TOKEN_FILE', admin: 'DISCORD_ADMIN_TOKEN_FILE' } as const
/** Which application is whose. With these, neither bot's token is used for the other's work. */
export const APPS = { play: 'DISCORD_PLAY_APP', admin: 'DISCORD_ADMIN_APP' } as const

/** The number of a bot's application, or nothing if it was not given. The relay's server knows the play bot's as `DISCORD_APP`. */
const appOf = (env: Env, which: Which) => {
  const own = env[APPS[which]]?.trim(),
    app = own || (which === 'play' && env.DISCORD_APP?.trim()) || ''
  if (app && !isId(app))
    throw new Error(
      `${own ? APPS[which] : 'DISCORD_APP'} must be the id of an application: a number of 17 to 20 digits`,
    )
  return app
}
/** The same for work that cannot be done without it. */
export function needApp(which: Which, app: string) {
  if (!app)
    throw new Error(
      `Set ${APPS[which]} to the number of the ${which === 'play' ? 'play' : 'management'} bot’s application: see discord/README.md`,
    )
  return app
}
export function settings(env: Env = process.env, warn?: (text: string) => void): Settings {
  return {
    // A service gets a copy that the system looks after.
    token: readToken('DISCORD_TOKEN_FILE', env.DISCORD_TOKEN_FILE, env.CREDENTIALS_DIRECTORY ? () => {} : warn),
    app: needApp('play', appOf(env, 'play')),
    site: web('SNAPYARD_SITE', env.SNAPYARD_SITE || 'https://snapyard.org'),
    source: env.SNAPYARD_SOURCE ? web('SNAPYARD_SOURCE', env.SNAPYARD_SOURCE) : '',
  }
}

/** What the tool is told. */
export interface ToolSettings {
  /** The token of either bot, read when it is needed. */
  token(which: Which): string
  has(which: Which): boolean
  /** The application that each token must belong to, or nothing for one that was not given. */
  apps: Record<Which, string>
  /** The server to look after. */
  home: string
  /**
   * The file that the members' points are kept in, another file of rules than the one beside the layout, and the play bot's file of
   * connected accounts, as far as each was named.
   */
  points?: { file: string; rules: string; links?: string }
}
export function toolSettings(env: Env = process.env, warn?: (text: string) => void): ToolSettings {
  const home = env.DISCORD_HOME?.trim() ?? ''
  if (home && !isId(home)) throw new Error('DISCORD_HOME must be the id of a server: a number of 17 to 20 digits')
  return {
    token: which => readToken(FILES[which], env[FILES[which]], warn),
    has: which => !!env[FILES[which]],
    apps: { play: appOf(env, 'play'), admin: appOf(env, 'admin') },
    home,
    points: {
      file: env.SNAPYARD_POINTS?.trim() ?? '',
      rules: env.SNAPYARD_POINTS_RULES?.trim() ?? '',
      links: env.SNAPYARD_LINKS?.trim() ?? '',
    },
  }
}
