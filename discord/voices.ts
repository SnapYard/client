interface Person {
  user?: { id?: string; bot?: boolean }
}
interface State {
  guild_id?: string
  channel_id?: string | null
  user_id?: string
  member?: Person
  /** In the audience of a stage, where only those on it speak. */
  suppress?: boolean
  /** Silenced by the server. */
  mute?: boolean
}
export interface Server {
  id?: string
  unavailable?: boolean
  voice_states?: State[]
  members?: Person[]
}

interface Place {
  channel: string
  bot: boolean
  /** Whether the server lets them be heard there. */
  quiet: boolean
}
/**
 * Who is in which voice channel at this moment. It is only ever in memory, and has no names. Of a server where nobody is in one there is
 * nothing but its id, so that being in many servers costs little.
 */
export class Voices {
  private readonly known = new Set<string>()
  private readonly talking = new Map<string, Map<string, Place>>()
  clear() {
    this.known.clear()
    this.talking.clear()
  }
  /** Servers that the bot is a member of. */
  get size() {
    return this.known.size
  }
  /** People and bots in voice channels, in all of them. */
  get people() {
    return [...this.talking.values()].reduce((n, t) => n + t.size, 0)
  }
  /** Everything about a server, as it is told when we connect or join. */
  server(g: Server) {
    if (!g.id || g.unavailable) return
    const bots = new Map((g.members ?? []).map(m => [m.user?.id, !!m.user?.bot]))
    this.known.add(g.id)
    this.talking.delete(g.id)
    for (const s of g.voice_states ?? [])
      // Without a word of who somebody is, they might be a bot, and a bot is never called.
      this.moved({ ...s, guild_id: g.id, member: s.member ?? { user: { bot: bots.get(s.user_id) ?? true } } })
  }
  left(server: string | undefined) {
    if (!server) return
    this.known.delete(server)
    this.talking.delete(server)
  }
  moved(s: State) {
    if (!s.guild_id || !s.user_id || !this.known.has(s.guild_id)) return
    const there = this.talking.get(s.guild_id) ?? new Map<string, Place>()
    if (s.channel_id)
      there.set(s.user_id, {
        channel: s.channel_id,
        bot: s.member?.user?.bot ?? there.get(s.user_id)?.bot ?? true,
        quiet: !!(s.suppress || s.mute),
      })
    else there.delete(s.user_id)
    if (there.size) this.talking.set(s.guild_id, there)
    else this.talking.delete(s.guild_id)
  }
  /** The voice channel somebody is in. */
  of(server: string | undefined, user: string) {
    return (server && this.talking.get(server)?.get(user)?.channel) || ''
  }
  /** Whether somebody is in a voice channel and may be heard there: not in the audience of a stage, nor silenced by the server. */
  speaks(server: string | undefined, user: string) {
    const p = server ? this.talking.get(server)?.get(user) : undefined
    return !!p && !p.quiet
  }
  /** The people in a channel, without bots. */
  in(server: string, channel: string) {
    return [...(this.talking.get(server) ?? [])].filter(([, p]) => p.channel === channel && !p.bot).map(([id]) => id)
  }
  /** Every voice channel of a server that somebody is in, with the people there, without bots. */
  rooms(server: string) {
    const all = new Map<string, string[]>()
    for (const [id, p] of this.talking.get(server) ?? [])
      if (!p.bot) all.set(p.channel, [...(all.get(p.channel) ?? []), id])
    return all
  }
}
