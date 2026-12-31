import type { Rest } from '../rest.ts'
import type { Settings } from '../settings.ts'
import { LinkAnswers } from './answers.ts'
import { Door } from './door.ts'
import { Accounts } from './google.ts'
import type { LinkSettings } from './settings.ts'
import { Links } from './store.ts'

export interface Pretended {
  api?: string
  now?(): number
  accounts?: Pick<Accounts, 'whose' | 'nameOf'>
}
/** Connecting people's Discord to their Snapyard account: the answers to the commands, and the door that the game's pages knock at. */
export class Connecting {
  readonly answers: LinkAnswers
  door: Door | null = null
  port = 0
  private stopped = false
  private readonly settings: Settings
  private readonly rest: Rest
  private readonly set: LinkSettings | null
  private readonly pretended: Pretended
  constructor(settings: Settings, rest: Rest, set: LinkSettings | null, pretended: Pretended = {}) {
    this.settings = settings
    this.rest = rest
    this.set = set
    this.pretended = pretended
    this.answers = new LinkAnswers(settings.site, pretended.now ?? Date.now)
  }
  /** Never throws: without it, people can still be called to a game. */
  async open(note: (text: string) => void) {
    if (!this.set) return note('Connecting accounts is off')
    try {
      const { file, port } = this.set,
        { api, now = Date.now, accounts = new Accounts(this.set, now) } = this.pretended,
        links = await Links.open(file),
        door = new Door({
          app: this.settings.app,
          site: this.settings.site,
          links,
          accounts,
          api,
          now,
          called: id => this.called(id),
        })
      this.port = await door.open(port)
      if (this.stopped) return door.close()
      this.door = door
      this.answers.links = links
      note(`Connecting accounts is on, with ${links.size} connected`)
    } catch (e) {
      note(`Connecting accounts does not work: ${e instanceof Error ? e.message : 'unknown fault'}`)
    }
  }
  private async called(id: string) {
    try {
      const u = await this.rest.get<{ username?: string }>(`/users/${id}`, { patience: 2000 })
      return String(u.username ?? '').slice(0, 40)
    } catch {
      return ''
    }
  }
  stop() {
    this.stopped = true
    this.door?.close()
  }
  /** Numbers only. */
  counts() {
    const d = this.door?.count,
      a = this.answers.count
    if (!d) return 'Connecting accounts: off'
    return (
      `Connected accounts: ${this.answers.links!.size}, ${d.connected} new, ${d.disconnected} undone in the game. ` +
      `Asked by pages: ${d.asked}, ${d.refused} refused. Looked for friends: ${a.found} found, ${a.unknown} not connected`
    )
  }
}
