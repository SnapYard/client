import type { Accounts, Social } from '../net/accounts.ts'
import { askServer, begin, CHANNEL, pending, RETURNED, type Returned, takePending } from '../net/discord.ts'
import { nameTrouble } from '../net/names.ts'
import { ConnectCards, type Wish } from '../ui/connect.ts'
import type { FriendsPage } from '../ui/friends.ts'

/** Where the bot's server answers. Without it nobody can connect Discord, and links to add a friend still work. */
const SERVER: string = import.meta.env.VITE_DISCORD ?? ''
/** What a link asked for, kept while the player signs in, even if a phone loads the page again. */
const WISH = 'snapyard-wish'
/** Milliseconds before we try again to tell the server of a new name. */
const AGAIN = 60_000

interface Around {
  accounts(): Accounts | null
  prepare(): void
  /** Opens the Friends page. */
  show(): void
  toast(text: string): void
}
const session = {
  read(key: string): unknown {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? 'null')
    } catch {
      return null
    }
  },
  write(key: string, what: unknown) {
    try {
      if (what) sessionStorage.setItem(key, JSON.stringify(what))
      else sessionStorage.removeItem(key)
    } catch {
      // Then it is only for as long as the page is open.
    }
  },
}
/**
 * What the address asks for: `?connect=discord` and `?befriend=<name>`, with `&of=<account>` if the link knows whose name that was.
 * It is taken out, and nothing is done before the player says so.
 */
function wished(): Wish | null {
  const url = new URL(location.href),
    befriend = url.searchParams.get('befriend'),
    connect = url.searchParams.get('connect'),
    of = url.searchParams.get('of') ?? ''
  if (befriend === null && connect === null) return session.read(WISH) as Wish | null
  for (const k of ['befriend', 'connect', 'of']) url.searchParams.delete(k)
  history.replaceState(history.state, '', url)
  // It may be anything, but nothing that could not be a name is ever shown.
  const name = befriend && /^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(befriend) && !nameTrouble(befriend) ? befriend : ''
  return connect
    ? { what: 'connect' }
    : name
      ? { what: 'befriend', name, ...(/^[A-Za-z0-9]{6,128}$/.test(of) ? { of } : {}) }
      : null
}

/** Connecting Discord, and the questions that links from Discord bring. */
export class Connect {
  private readonly page: FriendsPage
  private readonly around: Around
  private readonly cards: ConnectCards
  /** What Discord said to a page before this one. */
  private returned = null as Returned | null
  /** The one that Discord's window belongs to. */
  private state = ''
  private phase: Social['phase'] = 'wait'
  /** Whose account the server was last asked about, by which name. */
  private known = ''
  private again = 0

  constructor(page: FriendsPage, around: Around) {
    this.page = page
    this.around = around
    this.cards = page.connect = new ConnectCards(
      {
        connect: () => void this.connect(),
        disconnect: () =>
          void page.do(async () => {
            this.cards.standing = await this.ask('disconnect')
            return ''
          }, 'Discord is disconnected'),
        look: () => void this.look(true),
        send: () => void this.send(),
        no: () => this.forget(),
      },
      !!SERVER,
    )
    this.cards.wish = wished()
    session.write(WISH, this.cards.wish)
    this.returned = session.read(RETURNED) as Returned | null
    session.write(RETURNED, null)
    if (!SERVER) return
    const line = new BroadcastChannel(CHANNEL)
    line.onmessage = e => {
      const said = e.data as Returned | null
      if (!this.state || said?.state !== this.state) return
      line.postMessage({ got: this.state })
      void this.finish(said)
    }
  }
  private draw() {
    this.page.draw(true)
  }
  /** The page is ready. Shows the question that a link brought, if there is one. */
  arrive() {
    if (!this.cards.wish) return
    this.around.prepare()
    this.around.show()
    // Closing it is an answer too.
    this.page.root.closest('dialog')?.addEventListener('close', () => this.cards.waiting || this.forget(), {
      once: true,
    })
  }
  private forget() {
    this.cards.wish = this.cards.found = null
    this.cards.waiting = false
    this.state = ''
    session.write(WISH, null)
    this.draw()
  }

  /** Something about the account is different. */
  changed(s: Social) {
    const was = this.phase,
      { cards } = this
    this.phase = s.phase
    if (s.phase !== 'in') {
      cards.standing = cards.found = null
      cards.trouble = this.known = ''
      clearTimeout(this.again)
      return
    }
    const known = `${this.around.accounts()!.me} ${s.name}`
    if (known !== this.known) {
      this.known = known
      void this.look(cards.wish?.what === 'connect')
    }
    if (was === 'in') return
    if (this.returned) {
      const said = this.returned
      this.returned = null
      void this.finish(said)
    } else if (cards.wish?.what === 'befriend') void this.find(cards.wish.name, cards.wish.of)
  }
  private async ask(what: Parameters<typeof askServer>[1], body?: object) {
    return askServer(SERVER, what, await this.around.accounts()!.token(), body)
  }
  /** Asks how things are, which also tells the server our name as it is now. `who` asks what we are called on Discord as well. */
  private async look(who = false) {
    if (!SERVER) return
    const { cards, known } = this
    clearTimeout(this.again)
    if (cards.trouble) {
      cards.trouble = ''
      this.draw()
    }
    try {
      const s = await this.ask('me', { who })
      if (known !== this.known) return
      cards.standing = s
    } catch (e) {
      if (known !== this.known) return
      cards.standing = null
      cards.trouble = e instanceof Error ? e.message : ''
      this.again = window.setTimeout(() => void this.look(), AGAIN)
    }
    this.draw()
  }

  /** Opens Discord's own page, where they say yes or no. */
  private async connect() {
    const { cards } = this,
      app = cards.standing?.app,
      account = this.around.accounts()?.me
    if (!app || !account) return
    // At once, because browsers stop a window that opens long after the click.
    const w = window.open('', '_blank', 'popup,width=520,height=820')
    if (!w) {
      this.page.say('Your browser stopped the Discord window. Allow pop-ups here and try again')
      return
    }
    w.opener = null
    this.page.say('')
    try {
      const { state, url } = await begin(app, account, new URL('connect.html', document.baseURI).href)
      this.state = state
      w.location.href = url
    } catch {
      w.close()
      this.page.say('This browser keeps nothing for the game, so Discord can’t be connected here')
      return
    }
    cards.wish = { what: 'connect' }
    cards.waiting = true
    this.draw()
  }
  /** Discord has answered. */
  private async finish(said: Returned) {
    const { cards, page } = this,
      yes = !!said.code
    this.state = ''
    cards.waiting = false
    const work = page.do(async () => {
      // On a computer that several people use, it is for whoever began.
      if (pending(said.state)?.account !== this.around.accounts()?.me) return 'Discord was not connected. Try again'
      const p = takePending(said.state)!
      if (!yes) return 'Discord was not connected'
      try {
        cards.standing = await this.ask('connect', { code: said.code, verifier: p.verifier })
      } catch (e) {
        return e instanceof Error ? e.message : 'That did not work. Try again'
      }
      cards.trouble = ''
      return ''
    }, 'Discord is connected')
    const done = await work
    if (done) this.forget()
    if (!page.root.closest('dialog')?.open)
      this.around.toast(done ? 'Discord is connected' : 'Discord was not connected')
  }
  /** For deleting the account: gives back why it cannot be, or an empty string. */
  async leave() {
    if (!SERVER) return ''
    try {
      await this.ask('disconnect')
      return ''
    } catch {
      // Nothing is connected as far as we know, and nobody without a username can be.
      if (this.cards.standing?.connected === false || this.phase === 'naming') return ''
      return 'Your Discord could not be disconnected, so nothing was deleted. Try again in a minute'
    }
  }

  private async find(name: string, of?: string) {
    const found = await this.around.accounts()!.find(name, of)
    if (this.cards.wish?.what !== 'befriend') return
    this.cards.found = found
    this.draw()
  }
  private async send() {
    const { found, wish } = this.cards
    if (!found) return
    if (
      await this.page.do(
        () => this.around.accounts()!.ask(found.name, wish?.what === 'befriend' ? wish.of : ''),
        found.asked ? `You and ${found.name} are friends` : `You asked ${found.name} to be friends`,
      )
    )
      this.forget()
  }
}
