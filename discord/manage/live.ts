import type { Rest } from '../rest.ts'
import { bits } from './permissions.ts'

/** The server as Discord says it is. */
export interface Overwrite {
  id: string
  type: number
  allow: string
  deny: string
}
export interface Role {
  id: string
  name: string
  position: number
  permissions: string
  managed: boolean
  hoist: boolean
  mentionable: boolean
  color?: number
  colors?: { primary_color: number }
  tags?: { bot_id?: string; premium_subscriber?: null }
}
export interface Channel {
  id: string
  name: string
  type: number
  position: number
  parent_id?: string | null
  topic?: string | null
  rate_limit_per_user?: number
  user_limit?: number
  permission_overwrites?: Overwrite[]
  available_tags?: { id: string; name: string }[]
}
export interface Guild {
  id: string
  name: string
  owner_id?: string
  features: string[]
  description: string | null
  verification_level: number
  default_message_notifications: number
  explicit_content_filter: number
  system_channel_id: string | null
  system_channel_flags: number
  rules_channel_id: string | null
  public_updates_channel_id: string | null
}
export interface Message {
  id: string
  type: number
  content: string
  author: { id: string }
}
export const CATEGORY = 4
/** Channels for writing are listed above those for talking, whatever their places say. */
export const isVoice = (c: { type: number }) => c.type === 2 || c.type === 13
export const byPlace = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  a.position - b.position || (BigInt(a.id) < BigInt(b.id) ? -1 : 1)
/** Roles from the highest down. Of those at one place the oldest is the highest. */
export const byRank = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  b.position - a.position || (BigInt(a.id) < BigInt(b.id) ? -1 : 1)
export const text = (c: { type: number; name: string }) =>
  c.type === CATEGORY ? `category “${c.name}”` : isVoice(c) ? `voice channel “${c.name}”` : `#${c.name}`

/** A server, looked at once. What is made on the way is added, so that later steps find it by name. */
export class Live {
  readonly rest: Rest
  readonly id: string
  readonly me: string
  guild!: Guild
  roles: Role[] = []
  channels: Channel[] = []
  /** What the layout says things were called until now, by what it calls them. They answer to both until they are renamed. */
  readonly was = {
    role: new Map<string, string>(),
    category: new Map<string, string>(),
    channel: new Map<string, string>(),
  }
  /** What the bot itself may do here. */
  mine = 0n
  /** The place of its highest role: it can only change those below. */
  height = 0
  constructor(rest: Rest, id: string, me: string) {
    this.rest = rest
    this.id = id
    this.me = me
  }
  async look() {
    const at = `/guilds/${this.id}`,
      get = <T>(p: string) => this.rest.get<T>(at + p)
    this.guild = await get<Guild>('')
    this.roles = await get<Role[]>('/roles')
    this.channels = await get<Channel[]>('/channels')
    const own = await get<{ roles: string[] }>(`/members/${this.me}`),
      has = this.roles.filter(r => r.id === this.id || own.roles.includes(r.id))
    this.mine = has.reduce((n, r) => n | BigInt(r.permissions), 0n)
    this.height = Math.max(0, ...has.map(r => r.position))
    return this
  }
  get boss() {
    return !!(this.mine & bits(['ADMINISTRATOR']))
  }
  /** The one role of this name that a person made, or none. Two of a name are too many to guess between. */
  role(name: string): Role | undefined {
    if (name === '@everyone') return this.roles.find(r => r.id === this.id)
    const all = this.roles.filter(r => r.name === name && !r.managed)
    if (all.length > 1)
      throw new Error(`There are ${all.length} roles called ${name}. Rename or remove all but one first`)
    const was = this.was.role.get(name)
    return all[0] ?? (was && was !== name ? this.role(was) : undefined)
  }
  category(name: string): Channel | undefined {
    const is = this.one(
        this.channels.filter(c => c.type === CATEGORY && c.name === name),
        `categories called ${name}`,
      ),
      was = this.was.category.get(name)
    return is ?? (was && was !== name ? this.category(was) : undefined)
  }
  /** A channel for writing or for talking, wherever it is. If there are more, the one in the category meant. */
  channel(name: string, voice: boolean, parent?: string): Channel | undefined {
    const all = this.channels.filter(c => c.type !== CATEGORY && isVoice(c) === voice && c.name === name),
      here = all.filter(c => c.parent_id === parent),
      was = this.was.channel.get(`${name}/${voice}`)
    return (
      this.one(all.length > 1 && here.length ? here : all, `channels called ${name}`) ??
      (was && was !== name ? this.channel(was, voice, parent) : undefined)
    )
  }
  private one(all: Channel[], what: string): Channel | undefined {
    if (all.length > 1) throw new Error(`There are ${all.length} ${what}. Rename or remove all but one first`)
    return all[0]
  }
}
