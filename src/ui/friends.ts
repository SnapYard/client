import { ISLANDS } from '../core/island.ts'
import type { Friend, Invite, Social, Whereabouts } from '../net/accounts.ts'
import type { ConnectCards } from './connect.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'

export interface FriendsEvents {
  /** These give back what went wrong, or an empty string. */
  signIn(): Promise<string>
  /** Fetches what signing in takes, because browsers stop a window that opens long after the click. */
  prepare(): void
  claim(name: string): Promise<string>
  ask(name: string): Promise<string>
  accept(uid: string): Promise<string>
  drop(uid: string): Promise<string>
  unfriend(uid: string): Promise<string>
  block(uid: string): Promise<string>
  unblock(uid: string): Promise<string>
  invite(uid: string): Promise<string>
  /** Starts a party and asks this friend into it. The page loads again as the party's first. */
  party(uid: string): Promise<string>
  dismiss(uid: string): Promise<string>
  hide(on: boolean): Promise<string>
  signOut(): Promise<void>
  erase(): Promise<string>
  join(code: string): void
  /** Into a friend's party, wherever it is by now. `island` is where it was when they asked. */
  joinParty(id: string, island: string): void
}
/** An island by the name we know it by, or else what its owner calls it. */
export const placeOf = (island: string, name: string) =>
  ISLANDS.find(x => x.id === island)?.name ?? (name || 'An island')
/** What an invitation says. */
export const invitation = (v: Pick<Invite, 'island' | 'place' | 'party'>) =>
  `Invites you to ${v.party ? 'their party on ' : ''}${placeOf(v.island, v.place)}`
const doing = (w: Whereabouts) =>
  `Playing ${placeOf(w.island, w.name)}${w.code ? (w.free ? `, ${w.free} ${w.free === 1 ? 'place' : 'places'} left` : ', full') : ''}`

const button = (text: string, act: () => void, className = 'quiet') => {
  const b = el('button', { className, textContent: text })
  b.onclick = act
  return b
}

/** Milliseconds to wait for the friends before saying that they cannot be reached. */
const PATIENCE = 10_000
/** The menu page for signing in, friends, requests and invitations. */
export class FriendsPage {
  readonly root = el('div', { className: 'together friends', hidden: true })
  /** Requests and invitations waiting for an answer, on the menu's button. */
  readonly badge = el('b', { hidden: true })
  /** What a link from Discord asks, and whether Discord is connected. */
  connect: ConnectCards | null = null
  private readonly events: FriendsEvents
  private readonly note = el('p', { className: 'trouble', role: 'status', hidden: true })
  private readonly body = el('div')
  private now: Social | null = null
  private shown = ''
  private busy = false
  /** What it is busy with, and what that called itself. */
  private turn: Promise<unknown> = Promise.resolve()
  private doing = ''
  private fade = 0
  /** The timer until we say that the friends cannot be reached, and whether it has run out. */
  private patience = 0
  private late = false
  /** Whoever's Remove and Block buttons are out, and whether the account's own are. */
  private open = ''
  private account = false
  private readonly name = this.field('Username', 16)
  private readonly find = this.field('Their username', 16)
  /** Friends we have invited since the page opened. */
  private readonly invited = new Set<string>()
  /** Whether we are in a party: then an invitation is into it. */
  partying = false
  /** Whether a party can be started from here. */
  parties = false

  constructor(events: FriendsEvents) {
    this.events = events
    this.name.onkeydown = e => {
      e.stopPropagation()
      if (e.key === 'Enter') void this.claim()
    }
    this.find.onkeydown = e => {
      e.stopPropagation()
      if (e.key === 'Enter') void this.ask()
    }
    this.root.append(this.note, this.body)
    this.draw()
  }
  private field(what: string, maxLength: number) {
    return el('input', {
      type: 'text',
      maxLength,
      placeholder: what,
      ariaLabel: what,
      spellcheck: false,
      autocomplete: 'off',
      autocapitalize: 'off',
    })
  }
  show(s: Social) {
    this.now = s
    const n = s.requests.length + s.invites.length
    this.badge.hidden = !n
    this.badge.textContent = String(n)
    this.badge.title = n === 1 ? '1 waiting for your answer' : `${n} waiting for your answer`
    if (s.phase !== 'wait') {
      clearTimeout(this.patience)
      this.patience = 0
      this.late = false
    } else
      this.patience ||= window.setTimeout(() => {
        this.late = true
        this.refresh()
      }, PATIENCE)
    this.refresh()
  }
  /** Draws the page if anybody can see it. Otherwise that waits until it is opened, because there may be a game going on. */
  private refresh() {
    if (this.root.hidden || this.root.closest('dialog')?.open === false) this.shown = ''
    else this.draw()
  }
  say(text: string, good = false) {
    this.note.hidden = !text
    this.note.textContent = text
    this.note.classList.toggle('good', good)
    clearTimeout(this.fade)
    if (good) this.fade = window.setTimeout(() => this.say(''), 5000)
  }
  /**
   * Does one thing at a time, and says what went wrong or what was done. A press while it is busy is dropped.
   * What somebody typed and sent says what it is, `as`: the same again is dropped too, but behind anything else
   * it waits its turn, because it would be lost without a word.
   */
  async do(what: () => Promise<string>, done = '', as = '') {
    while (this.busy) {
      if (!as || as === this.doing) return false
      await this.turn
    }
    this.busy = true
    this.doing = as
    this.root.classList.add('busy')
    const work = what().catch(() => 'That did not work. Try again')
    this.turn = work
    const why = await work
    this.busy = false
    this.root.classList.remove('busy')
    this.say(why || done, !why)
    this.draw(true)
    return !why
  }
  private async claim() {
    if (await this.do(() => this.events.claim(this.name.value.trim()), '', 'claim')) this.account = false
    this.draw(true)
  }
  private async ask() {
    const who = this.find.value.trim()
    if (who && (await this.do(() => this.events.ask(who), `You asked ${who} to be friends`, `ask ${who}`)))
      this.find.value = ''
  }
  private signIn() {
    this.say('')
    void this.do(() => this.events.signIn())
  }
  draw(again = false) {
    const s = this.now,
      sign = JSON.stringify([s, this.open, this.account, [...this.invited], this.late])
    if (sign === this.shown && !again) return
    this.shown = sign
    const typing = document.activeElement
    this.body.replaceChildren(
      ...(this.connect?.top(s?.phase ?? 'out') ?? []),
      ...(s?.phase === 'in'
        ? this.list(s)
        : s?.phase === 'naming'
          ? this.naming()
          : s?.phase === 'wait'
            ? this.waiting()
            : this.out()),
    )
    if ([this.name, this.find].some(f => f === typing) && typing?.isConnected) (typing as HTMLElement).focus()
  }
  private waiting() {
    if (!this.late) return [el('p', { textContent: 'One moment' })]
    return [
      el('p', {
        textContent:
          'Your friends can’t be reached right now. The game keeps trying. You can still play on your own, and links to a friend’s game still work.',
      }),
      button('Sign out', () => void this.events.signOut()),
    ]
  }
  /** A page of ours beside the game, in a tab of its own. */
  private paper(file: string, textContent: string) {
    return el('a', { href: `${import.meta.env.BASE_URL}${file}`, target: '_blank', rel: 'noopener', textContent })
  }
  /** What we keep of a player, and what they agree to by playing. */
  private papers() {
    return [this.paper('privacy.html', 'Privacy'), ' ', this.paper('terms.html', 'Terms')]
  }
  private out() {
    const go = button('Sign in with Google', () => this.signIn(), 'quiet yes')
    go.onpointerenter = go.onfocus = () => this.events.prepare()
    return [
      el(
        'section',
        { className: 'scene-band group-art' },
        el('h2', { textContent: 'Play with friends' }),
        el('p', { textContent: 'Pick a username, see who’s online and invite friends to your game.' }),
        go,
      ),
      el(
        'p',
        {},
        'You can play everything without an account. Accounts are for people 13 and older. ',
        ...this.papers(),
      ),
    ]
  }
  private naming(old = '') {
    return [
      el('h2', { textContent: old ? 'Change your username' : 'Choose your username' }),
      el(
        'div',
        { className: 'invite' },
        el('span', { className: 'find' }, this.name),
        button(old ? 'Change' : 'Take it', () => void this.claim()),
      ),
      el('p', {
        textContent: `This is what everyone sees you called, so do not use your real name. You can change it once every 30 days.${old ? ' Nobody can use the old one for 90 days.' : ''}`,
      }),
      ...(old ? [] : [this.unnamed()]),
    ]
  }
  /** For somebody who has signed in and does not want a username after all: out again, or gone altogether. */
  private unnamed() {
    const sure = this.open === 'sign-in',
      open = (what: string) => {
        this.open = what
        this.draw()
      },
      erase = button(sure ? 'Yes, delete it' : 'Delete my sign-in', () => {
        open(sure ? '' : 'sign-in')
        if (sure) void this.do(() => this.events.erase(), 'Your sign-in is deleted. Your islands are still here')
      })
    erase.classList.add('leave')
    return el(
      'div',
      { className: 'sure' },
      button('Sign out', () => {
        open('')
        void this.events.signOut()
      }),
      erase,
      ...(sure ? [button('Keep it', () => open(''))] : []),
    )
  }
  private row(name: string, about: string, online: boolean, ...more: Node[]) {
    return el(
      'li',
      { className: online ? 'online' : '' },
      el('i', {
        ariaHidden: 'true',
        className: 'initial',
        textContent: name[0]?.toUpperCase() || '?',
        style: `--h:${((name.charCodeAt(0) || 0) * 47 + name.length * 29) % 360}`,
      }),
      el('span', {}, el('strong', { textContent: name }), ...(about ? [el('small', { textContent: about })] : [])),
      ...more,
    )
  }
  private friend(f: Friend) {
    const { events: e } = this,
      out = this.open === f.uid,
      more = button(out ? 'Cancel' : '⋯', () => {
        this.open = out ? '' : f.uid
        this.draw()
      })
    more.ariaLabel = out ? 'Cancel' : `More for ${f.name}`
    if (out)
      return this.row(
        f.name,
        'They won’t be notified',
        !!f.at,
        button('Unfriend', () => void this.do(() => e.unfriend(f.uid), `${f.name} is not your friend any more`)),
        button('Block', () => void this.do(() => e.block(f.uid), `${f.name} is blocked`)),
        more,
      )
    return this.row(
      f.name,
      f.at ? doing(f.at) : 'Offline',
      !!f.at,
      ...(f.at?.code && f.at.free ? [button('Join', () => e.join(f.at!.code), 'quiet yes')] : []),
      ...(f.at
        ? [
            button(this.inviting(f.uid), async () => {
              const said = `${f.name} is invited${this.partying ? ' to your party' : ''}`
              if (await this.do(() => e.invite(f.uid), said)) this.invited.add(f.uid)
              this.draw()
            }),
            ...(this.parties && !this.partying ? [this.partyWith(f)] : []),
          ]
        : []),
      more,
    )
  }
  /** A party stays together when its leader goes to another game. Starting one with a friend asks them into it. */
  private partyWith(f: Friend) {
    const b = button('Invite to party', () => void this.do(() => this.events.party(f.uid)))
    b.title = `Start a party with ${f.name}. A party stays together from game to game`
    return b
  }
  /** In a party every invitation is into it, and says so. */
  private inviting(uid: string) {
    const again = this.invited.has(uid)
    return this.partying ? (again ? 'Invite to party again' : 'Invite to party') : again ? 'Invite again' : 'Invite'
  }
  private invite(v: Invite) {
    return this.row(
      v.name,
      invitation(v),
      true,
      button('Join', () => (v.party ? this.events.joinParty(v.code, v.island) : this.events.join(v.code)), 'quiet yes'),
      button('No thanks', () => void this.do(() => this.events.dismiss(v.uid))),
    )
  }
  private list(s: Social) {
    const { events: e } = this
    if (this.account) return this.own(s)
    const part = (title: string, rows: Node[]) =>
        rows.length ? [el('h2', { textContent: title }), el('ul', {}, ...rows)] : [],
      online = s.friends.filter(f => f.at).length
    return [
      ...(s.connected ? [] : [el('p', { className: 'trouble', textContent: 'Connecting' })]),
      el(
        'div',
        { className: 'invite add-friend' },
        el('span', { className: 'find' }, icon('search'), this.find),
        button('Add friend', () => void this.ask(), 'quiet yes'),
      ),
      ...part(
        'Invitations',
        s.invites.map(v => this.invite(v)),
      ),
      ...part(
        'Requests',
        s.requests.map(p =>
          this.row(
            p.name,
            'Wants to be friends',
            false,
            button('Accept', () => void this.do(() => e.accept(p.uid), `You and ${p.name} are friends`), 'quiet yes'),
            button('Decline', () => void this.do(() => e.drop(p.uid))),
            button('Block', () => void this.do(() => e.block(p.uid), `${p.name} is blocked`)),
          ),
        ),
      ),
      el(
        'h2',
        { className: 'online-total' },
        'Friends',
        ...(s.friends.length ? [el('span', { textContent: `${online} online` })] : []),
      ),
      s.friends.length
        ? el(
            'ul',
            {},
            ...s.friends
              .slice()
              .sort((a, b) => Number(!!b.at) - Number(!!a.at))
              .map(f => this.friend(f)),
          )
        : el(
            'section',
            { className: 'scene-band group-art' },
            el('h2', { textContent: 'Find your crew' }),
            el('p', {
              textContent: 'Enter a friend’s exact username above. Their games will appear here once they accept.',
            }),
          ),
      ...part(
        'Waiting for an answer',
        s.sent.map(p =>
          this.row(
            p.name,
            '',
            false,
            button('Take back', () => void this.do(() => e.drop(p.uid))),
          ),
        ),
      ),
      el(
        'div',
        { className: 'setting your-name' },
        icon('user'),
        el(
          'span',
          {},
          s.name,
          el('small', { textContent: s.hidden ? 'You look offline to friends' : 'Friends see when you are online' }),
        ),
        button('Account', () => {
          this.account = true
          this.name.value = ''
          this.say('')
          this.connect?.opened()
          this.draw()
        }),
      ),
    ]
  }
  private own(s: Social) {
    const { events: e } = this,
      hide = el('input', { type: 'checkbox', className: 'switch', checked: s.hidden }),
      sure = this.open === 'erase'
    hide.setAttribute('role', 'switch')
    hide.onchange = () => void this.do(() => e.hide(hide.checked))
    const erase = button(sure ? 'Yes, delete it' : 'Delete my account', async () => {
      if (!sure) this.open = 'erase'
      else {
        this.open = ''
        if (await this.do(() => e.erase(), 'Your account is deleted. Your islands are still here')) this.account = false
      }
      this.draw()
    })
    erase.classList.add('leave')
    return [
      button('Back to friends', () => {
        this.account = false
        this.open = ''
        this.say('')
        this.draw()
      }),
      el(
        'label',
        { className: 'setting' },
        el(
          'span',
          {},
          'Look offline',
          el('small', { textContent: 'Friends cannot see that you are playing, or where' }),
        ),
        hide,
      ),
      ...(this.connect?.row() ?? []),
      ...this.naming(s.name),
      ...(s.blocked.length
        ? [
            el('h2', { textContent: 'Blocked' }),
            el(
              'ul',
              {},
              ...s.blocked.map(p =>
                this.row(
                  p.name || 'Somebody',
                  p.name ? '' : `Blocked on ${new Date(p.at).toLocaleDateString('en', { dateStyle: 'long' })}`,
                  false,
                  button('Unblock', () => void this.do(() => e.unblock(p.uid))),
                ),
              ),
            ),
          ]
        : []),
      el(
        'div',
        { className: 'sure' },
        button('Sign out', async () => {
          await e.signOut()
          this.account = false
          this.draw()
        }),
        erase,
        ...(sure
          ? [
              button('Keep it', () => {
                this.open = ''
                this.draw()
              }),
            ]
          : []),
      ),
      el(
        'p',
        {},
        sure
          ? 'This deletes your account and friends for good, and you lose your username. What you have built stays on this computer. '
          : '',
        ...this.papers(),
      ),
    ]
  }
}
