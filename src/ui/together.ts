import { Vector3, type PerspectiveCamera } from 'three'
import type { Someone } from '../net/messages.ts'
import { MOST } from '../net/messages.ts'
import { copyText, el } from './dom.ts'
import { icon } from './icons.ts'
import { ahead } from '../render/ahead.ts'

/** Each player's own color, on their name and on the map. */
export const TINT = ['#ffd23f', '#ff9a6b', '#8fe39a', '#cfaeff', '#8fd6ff', '#ffa8cf', '#e6e08a', '#a8e6df']
export interface TogetherEvents {
  open(): void
  close(): void
  home(): void
  name(n: string): void
  /** Puts the open world on the list for everyone, or takes it off. */
  list(on: boolean): void
  /** Sends somebody away for good. */
  remove(id: number): void
  /** Makes somebody the leader of our party in our place. */
  lead(id: number, name: string): void
}
/** The menu page for sharing your island, or for the island you are visiting. */
export class TogetherPage {
  readonly root = el('div', { className: 'together', hidden: true })
  private readonly own = el('div', { className: 'sharing' })
  private readonly events: TogetherEvents
  private readonly online: boolean
  /** Whether this island is for a game. */
  private readonly game: boolean
  private readonly name: HTMLInputElement
  private listed = false
  /** Whether we came by a party's link, which goes on without us. */
  party = false
  /** Inside Discord the party is whoever has the game open in the voice channel. There is no link to hand out, and no leaving but closing it. */
  inDiscord = false
  /** The world that our party plays in, by the name its leader gave it, which only they see. */
  world: { name: string; picture: string } | null = null
  /** Hears who leads, once the world has said so. */
  met = (_leader: string) => {}
  /** Whether the main menu is up. Only there can a leader hand the party to somebody else: every page loads again when they do. */
  private atHome = true
  private shown: [string | null, { who: Someone; me: boolean }[], boolean, boolean] | null = null
  private readonly me = document.createTextNode('')
  private readonly nameNote = el('small', { textContent: 'Shown to other players' })
  private readonly nameRow: HTMLElement
  /** `online` when the link works from other computers. */
  constructor(events: TogetherEvents, name: string, visiting = false, online = false, game = false) {
    this.events = events
    this.online = online
    this.game = game
    this.name = el('input', {
      type: 'text',
      value: name,
      maxLength: 16,
      ariaLabel: 'Your name',
      placeholder: 'Player 1',
      spellcheck: false,
      autocomplete: 'off',
    })
    this.name.onchange = () => events.name(this.name.value)
    this.name.onkeydown = e => {
      e.stopPropagation()
      if (e.key === 'Enter') this.name.blur()
    }
    this.nameRow = el(
      'label',
      { className: 'setting your-name' },
      icon('user'),
      el('span', {}, 'Your name', this.nameNote),
      el('span', { className: 'find' }, this.name),
    )
    this.root.append(this.own)
    this.show(null, [], visiting)
  }
  /** The main menu is up, or it is not. */
  home(on: boolean) {
    if (this.atHome === on) return
    this.atHome = on
    if (this.shown) this.show(...this.shown)
  }
  /** Somebody who is signed in goes by their username. */
  named(name: string) {
    this.name.readOnly = !!name
    if (name) this.name.value = name
    this.nameNote.textContent = name ? 'Your username' : 'Shown to other players'
  }
  /** Blur saves a name just before a click. Leave the buttons under the pointer where they are. */
  rename(name: string, shown: string) {
    this.name.value = name
    this.me.data = shown + ' (you)'
  }
  /** Leaves the name where it is, because taking it off the page takes the keyboard from whoever is typing it. */
  private fill(...kids: HTMLElement[]) {
    const row = this.nameRow,
      at = kids.indexOf(row)
    if (at < 0 || !this.own.contains(row)) {
      this.own.replaceChildren(...kids)
      return
    }
    for (const old of [...this.own.children]) if (old !== row) old.remove()
    row.before(...kids.slice(0, at))
    row.after(...kids.slice(at + 1))
  }
  /** What there is while nobody can join. */
  private closed(what: string) {
    const go = el('button', { className: 'quiet yes' }, `Open my ${what}`, icon('play'))
    go.onclick = () => {
      go.disabled = true
      go.textContent = 'Opening'
      this.events.open()
    }
    this.fill(
      el(
        'section',
        { className: 'scene-band group-art' },
        el('h2', { textContent: this.game ? 'Play together' : 'Build together' }),
        el('p', {
          textContent: this.online
            ? `Up to ${MOST} players. Share a link so friends can join without an account.`
            : `Up to ${MOST} players in this browser. Open a separate tab for each player.`,
        }),
        go,
      ),
      this.nameRow,
    )
  }
  /** The world that a party's islands are kept in, if they are: its leader sees its own name, the others whose it is. */
  private playsIn(theirs?: string) {
    const name = this.party && this.world && (theirs || this.world.name)
    if (!name) return []
    return [
      el(
        'section',
        { className: 'scene-band party-world' },
        el('img', { src: this.world!.picture, alt: '' }),
        el('small', { textContent: 'Your party plays in' }),
        el('h2', { textContent: name }),
      ),
    ]
  }
  /** `link` is where others can join, or null while the island is closed. */
  show(link: string | null, people: { who: Someone; me: boolean }[], visiting = false, listed = false) {
    this.listed = listed
    this.shown = [link, people, visiting, listed]
    const what = this.game ? 'game' : 'island',
      crew = el(
        'div',
        { className: 'crew' },
        ...people.map(({ who, me }) => {
          if (me) this.me.data = who.name + ' (you)'
          const s = el('span', {}, icon('user'), me ? this.me : who.name)
          s.style.setProperty('--c', TINT[who.id % TINT.length])
          if (!me && !visiting) {
            const x = el('button', { title: `Remove ${who.name}`, ariaLabel: `Remove ${who.name}` }, icon('close'))
            x.onclick = () => this.events.remove(who.id)
            if (this.party && this.atHome) {
              const lead = el('button', { className: 'lead', textContent: 'Make leader' })
              lead.title = `${who.name} leads the party from now on, in a world of their own`
              lead.onclick = () => this.events.lead(who.id, who.name)
              s.append(lead)
            }
            s.append(x)
          }
          return s
        }),
      )
    const leader = visiting ? people.find(p => p.who.id === 0 && !p.me)?.who.name : '',
      theirs = leader && `${leader}’s world`,
      band = this.playsIn(theirs)
    if (leader) this.met(leader)
    if (this.inDiscord && this.party) {
      this.fill(
        ...band,
        el('h2', { textContent: `Players · ${people.length} of ${MOST}` }),
        crew,
        el('p', {
          textContent:
            people.length < 2
              ? 'Nobody else is here yet. Whoever opens Snapyard in this voice channel plays with you.'
              : visiting
                ? 'You play together. Whoever opened it first leads, and chooses the island.'
                : 'You lead, and choose the island. The others come with you.',
        }),
        this.nameRow,
      )
      return
    }
    if (visiting) {
      const home = el('button', { className: 'quiet', textContent: this.party ? 'Leave party' : 'Go home' })
      home.onclick = () => this.events.home()
      this.fill(
        ...band,
        el('h2', { textContent: `Players · ${people.length} of ${MOST}` }),
        crew,
        el(
          'div',
          { className: 'setting' },
          el(
            'span',
            {},
            'Your own worlds',
            el('small', {
              textContent: `They are just as you left them.${this.game ? '' : ` What you build here stays ${(this.party && theirs && `in ${theirs}`) || 'here'}.`}`,
            }),
          ),
          home,
        ),
      )
      return
    }
    if (!link) return this.closed(what)
    const address = el('input', { type: 'text', readOnly: true, value: link, ariaLabel: `Link to your ${what}` })
    address.onfocus = () => address.select()
    const copy = el('button', { className: 'quiet yes', textContent: 'Copy link' })
    copy.onclick = async () => {
      copy.textContent = (await copyText(link)) ? 'Copied' : 'Select and copy'
      address.focus()
      setTimeout(() => {
        copy.textContent = 'Copy link'
      }, 1800)
    }
    const second = el('button', { className: 'quiet', textContent: 'Join in a new window' })
    second.onclick = () => {
      window.open(link, '_blank', 'popup,width=1200,height=760')
    }
    const held = document.activeElement,
      switching = !!held?.classList.contains('switch') && this.own.contains(held)
    const open = el('input', { type: 'checkbox', className: 'switch', checked: this.listed })
    open.setAttribute('role', 'switch')
    open.onchange = () => this.events.list(open.checked)
    const close = el('button', {
      className: 'quiet leave',
      textContent: this.party ? 'Leave party' : `Close my ${what}`,
    })
    close.onclick = () => this.events.close()
    this.fill(
      ...band,
      el('h2', { textContent: this.online ? 'Invite friends' : 'Invite another tab' }),
      el('div', { className: 'invite' }, el('span', { className: 'find' }, icon('link'), address), copy),
      this.nameRow,
      el(
        'label',
        { className: 'setting' },
        el(
          'span',
          {},
          'Public',
          el('small', {
            textContent: this.listed
              ? `Listed under Open games${people.length < MOST ? ', until it is full' : ' again when somebody leaves'}`
              : `Only ${this.online ? 'people' : 'tabs in this browser'} with your link can join`,
          }),
          // In a game there is no island of ours to take apart.
          ...(this.game ? [] : [el('small', { textContent: 'Whoever joins can build, and can take things apart' })]),
        ),
        open,
      ),
      el('h2', { textContent: `Players · ${people.length} of ${MOST}` }),
      crew,
      ...(people.length < 2 ? [el('p', { textContent: 'Nobody else is here yet' })] : []),
      el('div', { className: 'sure' }, ...(this.online ? [] : [second]), close),
    )
    if (switching) open.focus()
  }
}

const _v = new Vector3()
/** Names over people's heads. */
export class NameTags {
  readonly root = el('div', { className: 'names' })
  private readonly tags = new Map<number, HTMLElement>()
  add(who: Someone, tint = TINT[who.id % TINT.length]) {
    this.remove(who.id)
    const t = el('span', { textContent: who.name })
    t.style.setProperty('--c', tint)
    this.tags.set(who.id, t)
    this.root.append(t)
  }
  /** Shows how much health somebody has left, from 0 to 1, under their name. */
  health(id: number, k: number) {
    const t = this.tags.get(id)
    if (!t) return
    t.classList.add('hurt')
    t.style.setProperty('--h', `${Math.round(k * 100)}%`)
  }
  remove(id: number) {
    this.tags.get(id)?.remove()
    this.tags.delete(id)
  }
  update(camera: PerspectiveCamera, top: (id: number, out: Vector3) => Vector3 | null) {
    for (const [id, t] of this.tags) {
      const at = top(id, _v),
        away = at ? at.distanceTo(camera.position) : 0,
        p = at?.project(camera),
        show = !!p && ahead(p) && away < 120 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1
      t.hidden = !show
      if (show)
        t.style.transform = `translate(-50%, -100%) translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px) scale(${Math.max(0.6, Math.min(1, 14 / away)).toFixed(3)})`
    }
  }
}
