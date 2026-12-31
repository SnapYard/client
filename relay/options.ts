export interface Options {
  port: number
  /** The address to listen on. Leave empty for all of them. */
  host: string
  /** Pages that may connect, or empty for any. */
  origins: string[]
  /** Set when everything arrives through a proxy: it must send this in X-Snapyard-Origin, and its word is taken for who is calling. */
  secret: string
  /** The Discord application whose Activity may connect as well, or empty for none, and its public key, to tell its players apart: see discord.ts. */
  discordApp: string
  discordKey: string
  /** Guests in one world, worlds in all, and connections and worlds from one address. */
  guests: number
  worlds: number
  perAddress: number
  worldsPerAddress: number
  /** Parties to remember: see parties.ts. */
  parties: number
  /** Calls a minute from one address: enough to play, too few to guess codes. */
  calls: number
  /** Looks at the list a minute from one address. */
  looks: number
  /** Where bug reports are kept, or empty to take none, and how many one address may send in an hour. */
  reports: string
  reportsPerAddress: number
  /** And in a day. */
  reportsPerDay: number
  /** The file that the dashboard's history is kept in, or empty to keep it only in memory. */
  history: string
  /** The file that says who may see the dashboard, or empty for nobody but this computer. */
  watchers: string
  /** Milliseconds that somebody cut off has to come back. */
  grace: number
  /** The same for a member of a party whose page said that it was going, in case it is only loading again. */
  brief: number
  /** And while a party changes island: long enough for a slow phone to load the game. */
  moving: number
  /** Milliseconds between the words that tell each side their line is alive. Whoever misses two of them calls again. */
  still: number
  /** Gigabytes a day that it may send, so that nobody can run up a bill: aws/README.md has the sums. Near the end nobody new comes in: see day.ts. */
  daily: number
  /** The part of that which one address may use, so that nobody can use it all up for everyone: see share.ts. */
  share: number
  /**
   * Bytes of memory that whatever waits may take for everybody together. Past that, those who hold the most are cut off. The service may
   * have 600 MB in all, and with 1,600 players it was seen to use 180 beside this.
   */
  waiting: number
  /** Set for one of several relays behind a router: it then answers what the router asks of it. See cell.ts. */
  cell: boolean
  /** Minutes that a relay which was told to drain waits to be empty, before it closes what is left. */
  drain: number
}
export const DEFAULTS: Options = {
  port: 5190,
  host: '',
  origins: [],
  secret: '',
  discordApp: '',
  discordKey: '',
  guests: 3,
  worlds: 200,
  perAddress: 24,
  worldsPerAddress: 6,
  parties: 200,
  calls: 60,
  looks: 90,
  reports: '',
  reportsPerAddress: 5,
  reportsPerDay: 8,
  history: '',
  watchers: '',
  grace: 30_000,
  brief: 5000,
  moving: 90_000,
  still: 5000,
  daily: 60,
  share: 0.15,
  waiting: 200e6,
  cell: false,
  drain: 120,
}
/** Why a connection was closed. The page explains them, and calls again after `wait`: the host is cut off, but may be back in a moment. */
export const CLOSED = {
  gone: 4001,
  full: 4002,
  over: 4003,
  away: 4004,
  busy: 4005,
  nonsense: 4006,
  wait: 4007,
  moved: 4008,
} as const

/**
 * What a relay that is draining tells whoever would begin a world or a party there. It means "try again later", and the page calls again
 * at once: behind a router that call goes to a relay that takes it.
 */
export const AGAIN = 1013

/**
 * What each side may send: outbound bytes a second, how many it may save up, and frames a second. Past that the line is closed.
 * Whoever sends more than `steady` a second, when what they had `saved` is gone, is slowed down before that: see slow.ts.
 */
export const PACE = {
  host: { bytes: 400_000, burst: 8e6, frames: 300, steady: 300_000, saved: 12e6 },
  guest: { bytes: 60_000, burst: 2e6, frames: 200, steady: 20_000, saved: 3e6 },
}
/** Largest frame each side may send before or after greeting. */
export const LONGEST = { hello: 512, guest: 2e6, host: 4e6 }
/**
 * Somebody this far behind, or some way behind for this long, is cut off. Droppable frames skip past `drop`.
 * `frames` is how many may wait however short they are, since each costs memory of its own: as many as a host may send in ten seconds.
 */
export const BEHIND = { most: 4e6, some: 32_000, drop: 32_000, long: 10_000, frames: 3000 }
/** Bytes a millisecond of the slowest line worth waiting for. */
export const SLOWEST = 40
export const MAX_CALLERS = 50_000
/** Bytes a host may say about a listed world, and how many worlds one look at the list gives. */
export const LISTED = { text: 240, most: 60 }
