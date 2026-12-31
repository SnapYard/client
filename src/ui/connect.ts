import type { Social } from '../net/accounts.ts'
import type { Standing } from '../net/discord.ts'
import { el } from './dom.ts'

/** What a link asked for, which waits for the player's own answer. */
/** `of` is the account that the name belonged to when the link was made, if the link says. */
export type Wish = { what: 'connect' } | { what: 'befriend'; name: string; of?: string }
/** Somebody we might ask to be friends, by the name they write themselves. `why` says why we cannot, and `asked` that they have asked us. */
export interface Found {
  name: string
  why: string
  asked: boolean
}
export interface ConnectEvents {
  connect(): void
  disconnect(): void
  /** Looks at how things are again. */
  look(): void
  /** Sends the friend request that is asked about. */
  send(): void
  /** Puts the question away. */
  no(): void
}
/** What everyone is told before they connect. */
const SHOWN = 'People on Discord will be able to see your Snapyard name and send you friend requests.'
const SIGN_IN = 'Sign in first. If you have no account yet, that makes one.'

/** On the Friends page: the question that a link from Discord brings, and whether Discord is connected. */
export class ConnectCards {
  wish: Wish | null = null
  /** Null until we know. */
  standing: Standing | null = null
  /** Why we cannot find out. */
  trouble = ''
  /** Whether Discord's own window has been opened and has not answered yet. */
  waiting = false
  found: Found | null = null
  private readonly events: ConnectEvents
  /** Whether this copy of the game can connect Discord at all. */
  private readonly able: boolean
  constructor(events: ConnectEvents, able: boolean) {
    this.events = events
    this.able = able
  }
  private button(text: string, act: () => void, yes = false) {
    const b = el('button', { className: yes ? 'quiet yes' : 'quiet', textContent: text })
    b.onclick = act
    return b
  }
  private card(title: string, text: string, ...buttons: HTMLElement[]) {
    return [
      el(
        'section',
        { className: 'question', ariaLabel: title },
        el('h2', { textContent: title }),
        ...(text ? [el('p', { textContent: text })] : []),
        ...(buttons.length ? [el('div', { className: 'sure' }, ...buttons)] : []),
      ),
    ]
  }
  /** Above everything else on the page. */
  top(phase: Social['phase']) {
    if (!this.wish || phase === 'wait') return []
    return this.wish.what === 'connect' ? this.connecting(phase) : this.befriending(phase, this.wish.name)
  }
  private connecting(phase: Social['phase']) {
    const { events: e, standing: s } = this,
      title = 'Connect your Discord',
      later = this.button('Not now', () => e.no())
    if (!this.able) return this.card(title, 'This copy of the game can’t connect Discord.', later)
    if (phase === 'out') return this.card(title, SIGN_IN)
    if (phase === 'naming') return this.card(title, 'Choose your username first. Then you can connect.')
    if (this.waiting)
      return this.card(
        title,
        'Finish in the Discord window.',
        this.button('Open it again', () => e.connect()),
        this.button('Cancel', () => e.no()),
      )
    if (this.trouble)
      return this.card(
        title,
        this.trouble,
        this.button('Try again', () => e.look(), true),
        later,
      )
    if (!s) return this.card(title, 'One moment')
    if (s.connected)
      return this.card(
        this.title(s),
        'People on Discord can see your Snapyard name and send you friend requests.',
        this.button('OK', () => e.no()),
      )
    return this.card(
      `${title}?`,
      SHOWN,
      this.button('Connect', () => e.connect(), true),
      later,
    )
  }
  private befriending(phase: Social['phase'], asked: string) {
    const { events: e, found: f } = this,
      title = `Add ${asked} as a friend`
    if (phase === 'out') return this.card(title, SIGN_IN)
    if (phase === 'naming') return this.card(title, `Choose your username first. Then you can add ${asked}.`)
    if (!f) return this.card(title, 'One moment')
    if (f.why)
      return this.card(
        title,
        `${f.why}.`,
        this.button('OK', () => e.no()),
      )
    return this.card(
      f.asked ? `${f.name} wants to be friends. Accept?` : `Send a friend request to ${f.name}?`,
      '',
      this.button(f.asked ? 'Accept' : 'Send request', () => e.send(), true),
      this.button('No thanks', () => e.no()),
    )
  }
  private title(s: Standing) {
    return s.connected ? `Discord: connected${s.called ? ` as ${s.called}` : ''}` : 'Discord: not connected'
  }
  /** Among the account's own settings. */
  row() {
    const { events: e, standing: s } = this
    if (!this.able) return []
    return [
      el(
        'div',
        { className: 'setting discord' },
        el(
          'span',
          {},
          s ? this.title(s) : 'Discord',
          el('small', {
            textContent: s
              ? s.connected
                ? 'People on Discord can see your Snapyard name and send you friend requests'
                : SHOWN.slice(0, -1)
              : this.trouble || 'One moment',
          }),
        ),
        ...(s
          ? [
              s.connected
                ? this.button('Disconnect', () => e.disconnect())
                : this.button('Connect', () => e.connect(), true),
            ]
          : this.trouble
            ? [this.button('Try again', () => e.look())]
            : []),
      ),
    ]
  }
  /** Somebody has opened the page that the row is on. */
  opened() {
    // The row says the same.
    if (this.wish?.what === 'connect' && this.standing?.connected) this.events.no()
    this.events.look()
  }
}
