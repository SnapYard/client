import { pageWith } from '../discord/frame.ts'
import type { Accounts, Social, Whereabouts } from '../net/accounts.ts'
import { PARTY_ID, partyId } from '../net/party-id.ts'
import { Connect } from './connect.ts'
import { words } from '../ui/device.ts'
import { FriendsPage, placeOf } from '../ui/friends.ts'
import type { Game } from './game.ts'
import { band, PARTY } from './party.ts'
import { kept } from './realm-party.ts'
import { readSigned, unsaved, writeSigned } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'playing' | 'save' | 'together'>>
type Around = Pick<typeof import('./page.ts'), 'CODE' | 'ISLAND' | 'RELAY' | 'sound' | 'together' | 'ui'> & {
  page: { name: string; readonly game: Needs | null }
}
/** Whom to ask into the party that the page is loading again to start. Kept by this tab from that page to the next. */
const ASK = 'snapyard-party-ask'

/** Whom this party was started for, if anybody. It is asked for once. */
function takeAsk(): { id?: unknown; uid?: unknown } | null {
  try {
    const ask = JSON.parse(sessionStorage.getItem(ASK) ?? 'null') as { id?: unknown; uid?: unknown } | null
    sessionStorage.removeItem(ASK)
    return ask && typeof ask === 'object' ? ask : null
  } catch {
    return null
  }
}

/** Friends in the game: signing in, telling them where we are, and inviting them. Firebase is only fetched once somebody wants it. */
export class Friends {
  private readonly project: string
  /** The rest of the page, which is made after this. */
  private readonly around: () => Around
  readonly page: FriendsPage
  private readonly connect: Connect
  private accounts: Accounts | null = null
  private loading: Promise<Accounts> | null = null
  private social: Social | null = null
  private readonly heard = new Set<string>()
  /** When somebody last invited us, so that Esc leads to the answer. */
  private invitedAt = -1e9
  /** The timer until what has changed is shown. */
  private due = 0

  constructor(project: string, around: () => Around) {
    this.project = project
    this.around = around
    const with_ =
      <A extends unknown[]>(f: (a: Accounts, ...v: A) => Promise<string>) =>
      async (...v: A) =>
        this.accounts ? this.fresh(f(this.accounts, ...v)) : 'You are not signed in'
    this.page = new FriendsPage({
      signIn: async () => this.fresh((await this.load()).signIn()),
      claim: with_((a, n: string) => a.claim(n)),
      ask: with_((a, n: string) => a.ask(n)),
      accept: with_((a, u: string) => a.accept(u)),
      drop: with_((a, u: string) => a.drop(u)),
      unfriend: with_((a, u: string) => a.unfriend(u)),
      block: with_((a, u: string) => a.block(u)),
      unblock: with_((a, u: string) => a.unblock(u)),
      dismiss: with_((a, u: string) => a.dismiss(u)),
      hide: with_((a, on: boolean) => a.hide(on)),
      erase: with_(a => a.erase(true, () => this.connect.leave())),
      invite: u => this.invite(u),
      party: u => this.party(u),
      signOut: async () => this.fresh(this.accounts?.signOut()),
      join: code => {
        location.href = `${location.pathname}?join=${encodeURIComponent(code)}`
      },
      joinParty: (id, island) => {
        location.href = pageWith({ party: id, island })
      },
      prepare: () => void this.load().catch(() => {}),
    })
    this.connect = new Connect(this.page, {
      accounts: () => this.accounts,
      prepare: () => void this.load().catch(() => {}),
      show: () => around().ui.showFriends(),
      toast: text => around().ui.toast(text),
    })
    if (!project) return
    if (readSigned()) void this.load().catch(() => {})
    setInterval(() => {
      this.accounts?.where(this.here())
      // The party is reached a while after the page has loaded.
      if (this.social && this.page.partying !== !!band) this.changed(this.social)
      void this.askAhead()
    }, 1000)
  }
  /** Waits for something that the player did, and then shows at once what came of it. */
  private async fresh<T>(work: T) {
    const said = await work
    if (this.due) this.look()
    return said
  }
  private look() {
    clearTimeout(this.due)
    this.due = 0
    if (this.accounts) this.changed(this.accounts.look())
  }
  private load() {
    return (this.loading ??= import('../net/accounts.ts').then(
      m => {
        const a = (this.accounts = new m.Accounts(this.project === 'local' ? 'local' : JSON.parse(this.project)))
        // Strangers and friends can make a great many changes in a moment. They are shown together.
        a.changed = () => {
          this.due ||= window.setTimeout(() => this.look(), 200)
        }
        return a
      },
      e => {
        this.loading = null
        throw e
      },
    ))
  }
  /** The menu is there: shows what a link from Discord asks. */
  arrive() {
    if (this.project) this.connect.arrive()
  }
  /** How many friends are online, or null if we are not signed in. */
  get online() {
    return this.social?.phase === 'in' ? this.social.friends.filter(f => f.at).length : null
  }
  /**
   * Whether a friend's account says that this is the game they have open. Nobody but a friend can say so, but a friend could name
   * somebody else's public game: it is a mark of where friends are, and no proof of whose game it is.
   */
  hosts(code: string) {
    return this.social?.phase === 'in' && this.social.friends.some(f => f.at?.code === code)
  }
  /** Whether an invitation came in the last minute and has not been answered. */
  get pressing() {
    return !!this.social?.invites.length && performance.now() - this.invitedAt < 60_000
  }
  private changed(s: Social) {
    const { page, sound, together, ui } = this.around()
    const first = this.social?.phase !== 'in'
    this.social = s
    this.connect.changed(s)
    this.page.partying = !!band
    this.page.parties = !!this.around().RELAY
    this.page.show(s)
    if (s.phase === 'wait') return
    writeSigned(s.phase !== 'out')
    together.named(s.phase === 'in' ? s.name : '')
    if (s.phase !== 'in') return
    if (page.name !== s.name) {
      page.name = s.name
      page.game?.together.callMe(s.name)
    }
    const say = (key: string, text: string, quiet = false) => {
      if (this.heard.has(key)) return
      this.heard.add(key)
      if (quiet) return
      ui.toast(text, 7)
      sound.snap(4)
    }
    const asking = s.requests.filter(r => !this.heard.has(`r${r.uid}`))
    for (const r of asking.slice(1)) this.heard.add(`r${r.uid}`)
    if (asking.length)
      say(
        `r${asking[0].uid}`,
        asking.length > 1 ? `${asking.length} people want to be friends` : `${asking[0].name} wants to be friends`,
        first,
      )
    for (const v of s.invites) {
      if (!this.heard.has(`i${v.uid}${v.at}`)) this.invitedAt = performance.now()
      say(
        `i${v.uid}${v.at}`,
        `${v.name} invites you to ${v.party ? 'their party on ' : ''}${placeOf(v.island, v.place)}${page.game?.playing ? words('. Press Esc to answer', '. Open the menu to answer') : ''}`,
      )
    }
  }
  private here(): Whereabouts {
    const { ISLAND, page } = this.around(),
      t = page.game?.together,
      host = t?.host,
      code = host && t.sharing.listed ? t.code : ''
    return { island: ISLAND.id, name: ISLAND.name, free: code ? t!.free : 0, code }
  }
  /**
   * Starts a party on this island and asks a friend into it. A party is found by its link, so the page loads again with one, as
   * the party's first and so its leader. The friend is asked from there: an invitation is taken back when the page that made it goes.
   */
  private async party(uid: string) {
    const { ISLAND, page } = this.around()
    if (!this.accounts) return 'You are not signed in'
    if (page.game?.together.host?.guests.size)
      return 'Others are playing here, and would be left behind. Close your game first'
    if (page.game?.save() === false && kept(ISLAND)) return unsaved('a party can’t be started')
    const id = partyId()
    try {
      sessionStorage.setItem(ASK, JSON.stringify({ id, uid }))
    } catch {
      return 'This browser is blocking saves, so a party can’t be started'
    }
    location.href = pageWith({ party: id, island: ISLAND.id })
    return ''
  }
  private asking = false
  /** Asks whoever this party was started for, once we are in it and signed in. */
  private async askAhead() {
    if (this.asking || !band || !this.accounts || this.social?.phase !== 'in' || !this.around().page.game) return
    const ask = takeAsk()
    if (ask?.id !== PARTY || typeof ask.uid !== 'string') return
    const { uid } = ask
    this.asking = true
    const why = await this.invite(uid).catch(() => 'Your friend could not be invited. Try again from Friends'),
      name = this.social.friends.find(f => f.uid === uid)?.name ?? 'Your friend'
    this.asking = false
    this.around().ui.toast(why || `${name} is invited to your party`, 7)
  }
  /** Asks a friend to come here, opening the island first if need be. In a party it asks them into the party. */
  private async invite(uid: string) {
    const { CODE, ISLAND, page } = this.around(),
      t = page.game?.together
    if (!t || !this.accounts) return 'You are not signed in'
    // A party made elsewhere may have an id too long for an invitation to carry. Then they are asked into this game alone.
    if (band && PARTY && PARTY.length <= PARTY_ID) {
      if (t.host && !t.free) return 'Your party is full'
      return this.accounts.invite(uid, { island: ISLAND.id, name: ISLAND.name, free: 0, code: PARTY })
    }
    if (!t.shared) await t.openIsland()
    const code = t.code || CODE
    if (!code) return 'Your game could not be opened'
    if (t.host && !t.free) return 'Your game is full'
    return this.accounts.invite(uid, { island: ISLAND.id, name: ISLAND.name, free: 0, code })
  }
  closed() {
    void this.accounts?.uninvite()
  }
}
