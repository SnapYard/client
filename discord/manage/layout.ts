import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isPermission, type Permission } from './permissions.ts'

/** The file that says how the server should be. It is plain data, and everything in it goes by name. */
export interface Layout {
  server?: ServerPlan
  /** What everybody may do. */
  everyone?: Permission[]
  /** The highest first. */
  roles?: RolePlan[]
  categories: CategoryPlan[]
  welcomeScreen?: { description?: string; channels: { channel: string; text: string; emoji?: string }[] }
  onboarding?: OnboardingPlan
}
export interface ServerPlan {
  name?: string
  description?: string
  notifications?: keyof typeof NOTIFICATIONS
  verification?: keyof typeof VERIFICATION
  filter?: keyof typeof FILTER
  /** Announcement channels, forums, the welcome screen and onboarding are for community servers. */
  community?: boolean
  /** Channels, by name. */
  rules?: string
  updates?: string
  system?: string
  /** What the system channel is not told. */
  quiet?: (keyof typeof QUIET)[]
}
export interface RolePlan {
  name: string
  /** What it was called until now, to rename it. */
  was?: string
  color?: string
  /** Shown apart in the list of members. */
  apart?: boolean
  mentionable?: boolean
  may?: Permission[]
}
/** What a role may do in one place beyond the rest of the server, and what it may not. */
export type Rights = Record<string, { may?: Permission[]; not?: Permission[] }>
export interface CategoryPlan {
  name: string
  was?: string
  /** Goes for every channel in it that does not have its own. */
  rights?: Rights
  channels: ChannelPlan[]
}
export interface ChannelPlan {
  name: string
  was?: string
  kind: keyof typeof KINDS
  topic?: string
  /** Seconds between two messages from one person. */
  slow?: number
  /** The most people in a voice channel. */
  people?: number
  /** The tags that posts in a forum can have. */
  tags?: string[]
  rights?: Rights
  posts?: PostPlan[]
}
/** A message that the bot keeps in a channel, from a text file beside the layout. */
export interface PostPlan {
  file: string
  /** Pinned, unless this says not. The documentation has pins for text channels only, so in a voice channel it is not. */
  pin?: boolean
}
export interface OnboardingPlan {
  /** Channels that everybody sees from the start. */
  channels: string[]
  questions: {
    title: string
    one?: boolean
    required?: boolean
    answers: { title: string; text?: string; emoji?: string; roles?: string[]; channels?: string[] }[]
  }[]
}
export const KINDS = { text: 0, voice: 2, announcement: 5, forum: 15 } as const
export const NOTIFICATIONS = { everything: 0, mentions: 1 } as const
export const VERIFICATION = { none: 0, low: 1, medium: 2, high: 3, highest: 4 } as const
export const FILTER = { off: 0, 'without roles': 1, everyone: 2 } as const
export const QUIET = { joins: 0, boosts: 1, tips: 2, 'join replies': 3 } as const
/** The most characters in one message, less the line that marks it as the bot's to keep. */
const LONGEST = 1900

type Fault = (text: string) => void
const KEYS = {
  layout: ['server', 'everyone', 'roles', 'categories', 'welcomeScreen', 'onboarding'],
  server: [
    'name',
    'description',
    'notifications',
    'verification',
    'filter',
    'community',
    'rules',
    'updates',
    'system',
    'quiet',
  ],
  role: ['name', 'was', 'color', 'apart', 'mentionable', 'may'],
  category: ['name', 'was', 'rights', 'channels'],
  channel: ['name', 'was', 'kind', 'topic', 'slow', 'people', 'tags', 'rights', 'posts'],
}
/** A word that is not known is most likely a slip, and must not pass in silence. */
function known(v: object, keys: string[], where: string, fault: Fault) {
  for (const k of Object.keys(v)) if (!keys.includes(k)) fault(`${where}: “${k}” is not something a layout can say`)
}
const twice = (names: string[]) => [...new Set(names.filter((n, i) => names.indexOf(n) !== i))]

function checkRights(r: Rights | undefined, roles: string[], where: string, fault: Fault) {
  for (const [who, { may = [], not = [] }] of Object.entries(r ?? {})) {
    if (who !== '@everyone' && !roles.includes(who)) fault(`${where}: there is no role called ${who}`)
    for (const p of [...may, ...not]) if (!isPermission(p)) fault(`${where}: ${p} is not a permission`)
    for (const p of may) if (not.includes(p)) fault(`${where}: ${who} both may and may not ${p}`)
  }
}
function checkChannel(c: ChannelPlan, roles: string[], fault: Fault) {
  const at = `#${c.name}`
  known(c, KEYS.channel, at, fault)
  if (!(c.kind in KINDS)) {
    fault(`${at}: kind must be one of ${Object.keys(KINDS).join(', ')}`)
    return
  }
  if (!c.name || c.name.length > 100) fault(`${at}: a name has 1 to 100 characters`)
  // Discord changes such names by itself, and then they would never be found again.
  if (c.kind !== 'voice' && !/^[\p{Ll}\p{Lo}\p{N}\p{Extended_Pictographic}_-]+$/u.test(c.name))
    fault(`${at}: the name of a channel for writing has small letters, numbers and dashes, and no spaces`)
  if (c.topic && (c.kind === 'voice' || c.topic.length > 1024))
    fault(`${at}: a topic has up to 1024 characters, and a voice channel has none`)
  if (c.slow !== undefined && (!Number.isInteger(c.slow) || c.slow < 0 || c.slow > 21_600 || c.kind === 'announcement'))
    fault(`${at}: slow is 0 to 21600 seconds, and not for announcements`)
  if (c.people !== undefined && (c.kind !== 'voice' || !Number.isInteger(c.people) || c.people < 0 || c.people > 99))
    fault(`${at}: people is 0 to 99, for a voice channel`)
  if (c.tags && (c.kind !== 'forum' || c.tags.length > 20 || c.tags.some(t => !t || t.length > 20)))
    fault(`${at}: up to 20 tags of up to 20 characters, for a forum`)
  if (c.posts?.length && c.kind === 'forum')
    fault(`${at}: the bot keeps no messages in a forum. Its topic is shown there`)
  checkRights(c.rights, roles, at, fault)
}

/** Everything that is wrong with a layout, in words. `read` gives a text file beside it, or nothing. */
export function faults(l: Layout, read: (file: string) => string | null): string[] {
  const all: string[] = [],
    fault: Fault = t => all.push(t)
  if (!l || typeof l !== 'object' || !Array.isArray(l.categories)) return ['A layout needs a list of categories']
  known(l, KEYS.layout, 'The layout', fault)
  const roles = l.roles ?? [],
    names = roles.map(r => r.name),
    channels = l.categories.flatMap(c => c.channels ?? []),
    writing = channels.filter(c => c.kind !== 'voice').map(c => c.name),
    named = (name: string | undefined, where: string, among = channels.map(c => c.name)) => {
      if (name && !among.includes(name)) fault(`${where}: there is no channel called ${name} that could be used`)
    }
  for (const n of twice(names)) fault(`Two roles are called ${n}`)
  for (const n of twice(l.categories.map(c => c.name))) fault(`Two categories are called ${n}`)
  for (const n of twice(channels.map(c => c.name))) fault(`Two channels are called ${n}`)
  for (const r of roles) {
    known(r, KEYS.role, `Role ${r.name}`, fault)
    if (!r.name || r.name === '@everyone' || r.name.length > 100) fault(`Role ${r.name}: that cannot be a name`)
    if (r.color && !/^#[0-9a-f]{6}$/i.test(r.color)) fault(`Role ${r.name}: a color is written like #ffd23f`)
    for (const p of r.may ?? []) if (!isPermission(p)) fault(`Role ${r.name}: ${p} is not a permission`)
  }
  for (const p of l.everyone ?? []) if (!isPermission(p)) fault(`Everyone: ${p} is not a permission`)
  for (const c of l.categories) {
    known(c, KEYS.category, c.name, fault)
    checkRights(c.rights, names, c.name, fault)
    for (const ch of c.channels ?? []) checkChannel(ch, names, fault)
  }
  if (l.server) checkServer(l, channels, named, fault)
  for (const c of channels)
    for (const p of c.posts ?? []) {
      const text = /^[\w-]+\.md$/.test(p.file) ? read(p.file) : null
      if (!text?.trim()) fault(`#${c.name}: there is no text in ${p.file}`)
      else if (text.length > LONGEST) fault(`${p.file} has ${text.length} characters, and ${LONGEST} is the most`)
      for (const [, sign, name] of (text ?? '').matchAll(/\{([#@])([^}]*)\}/g))
        if (sign === '#' ? !channels.some(x => x.name === name) : !names.includes(name))
          fault(`${p.file}: {${sign}${name}} is not in the layout`)
    }
  for (const f of twice(channels.flatMap(c => (c.posts ?? []).map(p => p.file)))) fault(`${f} is posted twice`)
  for (const c of l.welcomeScreen?.channels ?? []) named(c.channel, 'The welcome screen')
  if ((l.welcomeScreen?.channels.length ?? 0) > 5) fault('The welcome screen: five channels are the most')
  const o = l.onboarding
  if (o) {
    for (const c of o.channels) named(c, 'Onboarding', writing)
    const open = o.channels.filter(n => {
      const cat = l.categories.find(c => c.channels.some(x => x.name === n)),
        rights = cat?.channels.find(x => x.name === n)?.rights ?? cat?.rights
      return !rights?.['@everyone']?.not?.some(p => p === 'SEND_MESSAGES' || p === 'VIEW_CHANNEL')
    })
    if (o.channels.length < 7 || open.length < 5)
      fault('Onboarding: Discord wants at least 7 channels that everybody sees, and 5 that everybody can write in')
    for (const q of o.questions)
      for (const a of q.answers) {
        for (const c of a.channels ?? []) named(c, `Onboarding, ${a.title}`)
        for (const r of a.roles ?? [])
          if (!names.includes(r)) fault(`Onboarding, ${a.title}: there is no role called ${r}`)
        if (!a.roles?.length && !a.channels?.length)
          fault(`Onboarding, ${a.title}: an answer gives a role or a channel`)
      }
  }
  if (
    !l.server?.community &&
    (o || l.welcomeScreen || channels.some(c => c.kind === 'announcement' || c.kind === 'forum'))
  )
    fault('Announcement channels, forums, the welcome screen and onboarding need a community server: set community')
  return all
}
function checkServer(
  l: Layout,
  channels: ChannelPlan[],
  named: (name: string | undefined, where: string, among?: string[]) => void,
  fault: Fault,
) {
  const s = l.server!,
    text = channels.filter(c => c.kind === 'text').map(c => c.name)
  known(s, KEYS.server, 'The server', fault)
  for (const [v, all, what] of [
    [s.notifications, NOTIFICATIONS, 'notifications'],
    [s.verification, VERIFICATION, 'verification'],
    [s.filter, FILTER, 'filter'],
    ...(s.quiet ?? []).map(q => [q, QUIET, 'quiet'] as const),
  ] as const)
    if (v !== undefined && !(v in all)) fault(`The server: ${what} must be one of ${Object.keys(all).join(', ')}`)
  for (const n of [s.rules, s.updates, s.system]) named(n, 'The server', text)
  if (
    s.community &&
    (!s.rules || !s.updates || s.filter !== 'everyone' || !s.verification || s.verification === 'none')
  )
    fault('A community server needs a rules channel, an updates channel, verification, and the filter on for everyone')
}

/** Reads a layout and its texts. Fails with everything that is wrong with it. */
export function readLayout(file: string) {
  const beside = (f: string) => join(dirname(file), f),
    read = (f: string) => (existsSync(beside(f)) ? readFileSync(beside(f), 'utf8').trim() : null),
    layout = JSON.parse(readFileSync(file, 'utf8')) as Layout,
    wrong = faults(layout, read)
  if (wrong.length) throw new Error(`The layout will not do:\n  ${wrong.join('\n  ')}`)
  return { layout, text: (f: string) => read(f)! }
}
