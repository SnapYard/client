import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** What can earn points. `helped` is the one that a maintainer gives by hand. */
export const KINDS = ['play', 'joined', 'voice', 'shown', 'liked', 'helped'] as const
export type Kind = (typeof KINDS)[number]
/** What can be had once. `linked` is connecting a Snapyard account, which earns nothing else. */
export type First = Kind | 'linked'

export interface Earning {
  points: number
  /** The most that this kind gives in one UTC day, before an event multiplies it. */
  daily: number
  /** For `voice`: how many minutes with company earn it once. */
  minutes?: number
  /** For `liked`: how many days after a post a reaction to it still counts. */
  days?: number
}
/** A time in which everything earned is multiplied. A day alone, such as 2027-01-02, is all of that UTC day. */
export interface Happening {
  name: string
  from: string
  to: string
  times: number
}
export interface Tier {
  /** The role's name on the server. */
  role: string
  /** The points that it starts at. */
  from: number
  /** Reaching it is not announced. */
  quiet?: boolean
}
/** The file that says what earns points and what they lead to. It is plain data, and everything in it goes by name. */
export interface Rules {
  earn: Record<Kind, Earning>
  /** The channel whose posts count as `shown`, and reactions to them as `liked`. */
  builds: string
  firsts: Partial<Record<First, number>>
  /** `counts` are the kinds that make a day one of a streak. */
  streak: { counts: Kind[]; bonuses: { days: number; points: number }[] }
  events: Happening[]
  /** The highest first, once read. */
  tiers: Tier[]
  /** The channel where a new tier is announced. */
  announce: string
}
export const RULES_FILE = fileURLToPath(new URL('../layout/points.json', import.meta.url))
export const DAY = 86_400_000

const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind)
const whole = (v: unknown, least: number, most = 10_000_000): v is number =>
  Number.isInteger(v) && (v as number) >= least && (v as number) <= most
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const twice = <T>(all: T[]) => [...new Set(all.filter((x, i) => all.indexOf(x) !== i))]
/** As Discord writes the names of channels for writing. */
const isChannel = (v: unknown) =>
  typeof v === 'string' && v.length <= 100 && /^[\p{Ll}\p{Lo}\p{N}\p{Extended_Pictographic}_-]+$/u.test(v)

/** The moment that an event names. As an end, a day alone is the last moment of that day. NaN if it names none. */
export function moment(text: unknown, end = false) {
  if (typeof text !== 'string') return NaN
  const day = Date.parse(`${text.slice(0, 10)}T00:00:00Z`)
  // A day that no month has would be read as one in the next.
  if (
    !/^\d{4}-\d{2}-\d{2}/.test(text) ||
    Number.isNaN(day) ||
    new Date(day).toISOString().slice(0, 10) !== text.slice(0, 10)
  )
    return NaN
  if (text.length === 10) return day + (end ? DAY : 0)
  return /^.{10}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(text) ? Date.parse(text) : NaN
}

type Fault = (text: string) => void
/** A word that is not known is most likely a slip, and must not pass in silence. */
function known(v: object, keys: readonly string[], where: string, fault: Fault) {
  for (const k of Object.keys(v)) if (!keys.includes(k)) fault(`${where}: “${k}” is not something the rules can say`)
}
function checkEarn(earn: unknown, fault: Fault) {
  if (!isObject(earn)) return fault('earn: it must say what each kind gives')
  for (const k of Object.keys(earn))
    if (!isKind(k)) fault(`earn.${k}: there is no such kind. The kinds are ${KINDS.join(', ')}`)
  for (const kind of KINDS) {
    const e = earn[kind],
      at = `earn.${kind}`
    if (!isObject(e)) {
      fault(`${at}: it is missing. Every kind needs points and daily, and points may be 0`)
      continue
    }
    known(e, ['points', 'daily', ...(kind === 'voice' ? ['minutes'] : kind === 'liked' ? ['days'] : [])], at, fault)
    if (!whole(e.points, 0, 100_000)) fault(`${at}: points must be a whole number from 0 to 100000`)
    if (!whole(e.daily, 1)) fault(`${at}: daily, the most in one day, must be a whole number of at least 1`)
    else if (whole(e.points, 0) && e.daily < e.points)
      fault(`${at}: daily is ${e.daily}, which is less than the ${e.points} that it gives at once`)
    if (kind === 'voice' && !whole(e.minutes, 1, 1440)) fault(`${at}: minutes must be a whole number from 1 to 1440`)
    if (kind === 'liked' && !whole(e.days, 1, 365)) fault(`${at}: days must be a whole number from 1 to 365`)
  }
}
function checkBonuses(r: Record<string, unknown>, fault: Fault) {
  if (!isObject(r.firsts)) fault('firsts: it must say what is given once, or be {}')
  else
    for (const [k, v] of Object.entries(r.firsts)) {
      if (!isKind(k) && k !== 'linked') fault(`firsts.${k}: it must be linked or one of ${KINDS.join(', ')}`)
      if (!whole(v, 1, 100_000)) fault(`firsts.${k}: it must be a whole number from 1 to 100000`)
    }
  const s = r.streak
  if (!isObject(s) || !Array.isArray(s.counts) || !Array.isArray(s.bonuses))
    return fault('streak: it needs counts, a list of kinds, and bonuses, a list of days and points')
  known(s, ['counts', 'bonuses'], 'streak', fault)
  for (const k of s.counts) if (!isKind(k)) fault(`streak.counts: ${String(k)} is not one of ${KINDS.join(', ')}`)
  for (const k of twice(s.counts)) fault(`streak.counts: ${String(k)} is there twice`)
  for (const [i, b] of s.bonuses.entries()) {
    const at = `streak.bonuses[${i}]`
    if (!isObject(b)) {
      fault(`${at}: it must say days and points`)
      continue
    }
    known(b, ['days', 'points'], at, fault)
    if (!whole(b.days, 2, 3650)) fault(`${at}: days must be a whole number from 2 to 3650`)
    if (!whole(b.points, 1, 100_000)) fault(`${at}: points must be a whole number from 1 to 100000`)
  }
  for (const d of twice(s.bonuses.map((b: { days?: unknown }) => b?.days)))
    fault(`streak.bonuses: two of them are for ${String(d)} days`)
}
function checkEvents(events: unknown, fault: Fault) {
  if (!Array.isArray(events)) return fault('events: it must be a list, which may be empty')
  for (const [i, e] of events.entries()) {
    if (!isObject(e)) {
      fault(`events[${i}]: it must say name, from, to and times`)
      continue
    }
    const named = typeof e.name === 'string' && /^[^\n\r*_`<>@#]{1,60}$/.test(e.name),
      at = `events[${i}]${named ? ` (“${String(e.name)}”)` : ''}`,
      from = moment(e.from),
      to = moment(e.to, true)
    known(e, ['name', 'from', 'to', 'times'], at, fault)
    if (!named) fault(`${at}: name must be 1 to 60 characters, without * _ \` < > @ # or a new line`)
    for (const [k, t] of [
      ['from', from],
      ['to', to],
    ] as const)
      if (Number.isNaN(t)) fault(`${at}: ${k} must be a day such as 2027-01-02, or a moment such as 2027-01-02T18:00Z`)
    if (to <= from) fault(`${at}: it ends before it begins`)
    if (typeof e.times !== 'number' || !(e.times >= 1 && e.times <= 10))
      fault(`${at}: times must be a number from 1 to 10`)
  }
}
function checkTiers(tiers: unknown, fault: Fault) {
  if (!Array.isArray(tiers) || !tiers.length || tiers.length > 25) return fault('tiers: it must be a list of 1 to 25')
  for (const [i, t] of tiers.entries()) {
    if (!isObject(t)) {
      fault(`tiers[${i}]: it must say role and from`)
      continue
    }
    const named = typeof t.role === 'string' && !!t.role.trim() && t.role.length <= 100 && t.role !== '@everyone',
      at = `tiers[${i}]${named ? ` (${String(t.role)})` : ''}`
    known(t, ['role', 'from', 'quiet'], at, fault)
    if (!named) fault(`${at}: role must be the name of a role, of 1 to 100 characters`)
    if (!whole(t.from, 1)) fault(`${at}: from, the points that it starts at, must be a whole number of at least 1`)
    if (t.quiet !== undefined && typeof t.quiet !== 'boolean') fault(`${at}: quiet must be true or false`)
  }
  for (const r of twice(tiers.map((t: { role?: unknown }) => t?.role))) fault(`tiers: two of them are ${String(r)}`)
  for (const f of twice(tiers.map((t: { from?: unknown }) => t?.from)))
    fault(`tiers: two of them start at ${String(f)}`)
}

/** Everything that is wrong with the rules, in words that say where. */
export function faults(r: unknown): string[] {
  const all: string[] = [],
    fault: Fault = t => all.push(t)
  if (!isObject(r))
    return ['The rules must be one object, with earn, builds, firsts, streak, events, tiers and announce']
  known(r, ['earn', 'builds', 'firsts', 'streak', 'events', 'tiers', 'announce'], 'The rules', fault)
  checkEarn(r.earn, fault)
  for (const k of ['builds', 'announce'] as const)
    if (!isChannel(r[k])) fault(`${k}: it must be the name of a channel for writing, such as show-your-builds`)
  checkBonuses(r, fault)
  checkEvents(r.events, fault)
  checkTiers(r.tiers, fault)
  return all
}

/** Reads the rules. Fails with everything that is wrong with them. */
export function readRules(file = RULES_FILE): Rules {
  let r: unknown
  try {
    r = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    const why = e instanceof SyntaxError ? `it is not JSON: ${e.message}` : (e as NodeJS.ErrnoException).code
    throw new Error(`The rules in ${file} could not be read: ${why ?? 'unknown error'}`, { cause: e })
  }
  const wrong = faults(r)
  if (wrong.length) throw new Error(`The rules in ${file} will not do:\n  ${wrong.join('\n  ')}`)
  const rules = r as Rules
  rules.tiers.sort((a, b) => b.from - a.from)
  rules.streak.bonuses.sort((a, b) => a.days - b.days)
  return rules
}

/** The tier that so many points give, or none. */
export const tierFor = (r: Rules, total: number) => r.tiers.find(t => total >= t.from)
/** Where a tier starts, by its role. 0 for none, and for one that the rules no longer have. */
export const startOf = (r: Rules, role: string) => r.tiers.find(t => t.role === role)?.from ?? 0
/** The tier above this many points and above this tier. */
export const nextTier = (r: Rules, total: number, role: string) =>
  r.tiers.findLast(t => t.from > Math.max(total, startOf(r, role)))
/** The event that is on, if one is. Of two at once, the one that multiplies more. */
export const eventAt = (r: Rules, now: number) =>
  r.events.filter(e => moment(e.from) <= now && now < moment(e.to, true)).sort((a, b) => b.times - a.times)[0]

export const count = (n: number) => n.toLocaleString('en-US')
const DOING: Record<Kind, string> = {
  play: 'starting a game',
  joined: 'being called to one',
  voice: 'time in a voice channel with somebody',
  shown: 'a post of what you built',
  liked: 'a reaction to your post',
  helped: 'help that a maintainer thanks you for',
}

export interface Shown {
  /** How a channel is written: a link on Discord, its name elsewhere. */
  channel?(name: string): string
  /** How a moment is written. */
  when?(ms: number): string
  /** Whether connecting an account can be seen from here, and so earns its bonus. */
  linked?: boolean
  now?: number
}
/** The rules as members read them. Every number is from the file, so this cannot say anything else than what happens. */
export function describe(r: Rules, shown: Shown = {}): string[] {
  const {
      channel = n => `#${n}`,
      when = ms => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      linked = true,
      now = Date.now(),
    } = shown,
    e = r.earn,
    builds = channel(r.builds),
    what: Record<Kind, string> = {
      play: 'Starting a game with `/play`',
      joined: 'Being called to a game that somebody starts in your voice channel',
      voice: `Every ${e.voice.minutes} minutes in a voice channel with somebody else`,
      shown: `A post in ${builds}`,
      liked: `Each person who reacts to your post in ${builds}`,
      helped: 'Helping somebody, when a maintainer gives it by hand',
    },
    first: Record<First, string> = {
      play: 'The first game you start',
      joined: 'The first game you are called to',
      voice: 'Your first time in a voice channel with somebody',
      shown: `Your first post in ${builds}`,
      liked: 'The first reaction to a post of yours',
      helped: 'The first time a maintainer thanks you',
      linked: 'Connecting your Snapyard account with `/link`',
    },
    // A bonus for the first of something that earns nothing is never had.
    once = (Object.keys(first) as First[]).filter(k => r.firsts[k] && (k === 'linked' ? linked : e[k].points)),
    lines = ['**What earns points**']
  for (const k of KINDS)
    if (e[k].points) lines.push(`• ${what[k]}: ${count(e[k].points)}, and at most ${count(e[k].daily)} a day`)
  if (once.length) lines.push('**Once**', ...once.map(k => `• ${first[k]}: +${count(r.firsts[k]!)}`))
  if (r.streak.bonuses.length && r.streak.counts.length)
    lines.push(
      '**Days in a row**',
      `• ${r.streak.bonuses.map(b => `${b.days} days: +${count(b.points)}`).join(', ')}`,
      `• A day counts when you earn something by ${r.streak.counts.map(k => DOING[k]).join(', or by ')}. Days begin at midnight UTC`,
    )
  lines.push(
    '**Tiers**',
    `• ${r.tiers
      .toReversed()
      .map(t => `${t.role} from ${count(t.from)}`)
      .join(', ')}`,
  )
  const on = eventAt(r, now),
    coming = r.events.filter(x => moment(x.from) > now).sort((a, b) => moment(a.from) - moment(b.from))
  if (on)
    lines.push(`**Now: ${on.name}.** Everything you earn counts ${on.times} times, until ${when(moment(on.to, true))}`)
  for (const x of coming)
    lines.push(
      `**Coming: ${x.name}.** Everything counts ${x.times} times, from ${when(moment(x.from))} to ${when(moment(x.to, true))}`,
    )
  return lines
}
