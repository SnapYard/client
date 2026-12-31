import { Live } from '../manage/live.ts'
import type { Ladder } from '../points/roles.ts'
import type { Rest } from '../rest.ts'

/** Milliseconds from the first change of the server to the look at it, so that many changes at once are one look. */
const SOON = 1000

/** The server as it is now: its roles for the ladder, and its channels by name. It is looked at again soon after it changes. */
export class Place {
  /** The channel for builds, and the one that Discord moves idle people to. */
  builds = ''
  idle = ''
  private readonly rest: Rest
  private readonly home: string
  private readonly me: string
  private readonly ladder: Ladder
  /** What the channel for builds is called. */
  private readonly name: string
  private live: Live | null = null
  /** The last look failed, so another is due. */
  private stale = false
  private stopped = false
  private looking: ReturnType<typeof setTimeout> | undefined
  constructor(rest: Rest, home: string, me: string, ladder: Ladder, name: string) {
    this.rest = rest
    this.home = home
    this.me = me
    this.ladder = ladder
    this.name = name
  }
  /** Looks at the server's roles and channels. */
  async look() {
    const live = await new Live(this.rest, this.home, this.me).look()
    this.live = live
    this.stale = false
    this.ladder.look(live)
    this.idle = (live.guild as { afk_channel_id?: string | null }).afk_channel_id ?? ''
    this.builds = this.idOf(this.name)
    if (!this.builds) this.ladder.once(`There is no channel #${this.name}, so nothing posted there counts`)
  }
  /** After something about the server changed. */
  lookSoon() {
    if (this.stopped) return
    this.looking ??= setTimeout(() => {
      this.looking = undefined
      this.look().catch(e => {
        this.stale = true
        this.ladder.once(`The server could not be looked at: ${e instanceof Error ? e.message : 'unknown fault'}`)
      })
    }, SOON)
  }
  /** Tries again, if the last look failed. */
  retry() {
    if (this.stale) this.lookSoon()
  }
  stop() {
    this.stopped = true
    clearTimeout(this.looking)
  }
  private idOf(name: string) {
    try {
      return this.live?.channel(name, false)?.id ?? ''
    } catch (e) {
      this.ladder.once((e as Error).message)
      return ''
    }
  }
  /** A channel as a link, or by its name where it is not found. */
  linkTo(name: string) {
    const id = this.idOf(name)
    return id ? `<#${id}>` : `#${name}`
  }
}
