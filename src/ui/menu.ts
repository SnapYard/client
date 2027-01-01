import { ISLANDS, type Island } from '../core/island.ts'
import { FRAMED } from '../discord/frame.ts'
import { controlsPage } from './controls.ts'
import { copy, el } from './dom.ts'
import type { FriendsPage } from './friends.ts'
import type { OpenGames } from './games.ts'
import { icon } from './icons.ts'
import { Islands, blurb, picture, showIsland } from './islands.ts'
import { SettingsPage } from './settings.ts'
import { askSwitch } from './switch.ts'
import type { Settings, UiEvents } from './ui.ts'
import { worldButton, WorldsWindow } from './worlds.ts'

const link = (t: string, href: string) => el('a', { textContent: t, href, target: '_blank', rel: 'noopener' })
const help = () =>
  el(
    'a',
    {
      className: 'nav-button contribute',
      href: `${import.meta.env.BASE_URL}contribute.html`,
      target: '_blank',
      rel: 'noopener',
    },
    icon('branch'),
    'Contribute',
  )
/** The way to the project's server. Not shown inside Discord, where the player is already. */
const discord = () =>
  el(
    'a',
    { className: 'control discord', href: __DISCORD__, target: '_blank', rel: 'noopener' },
    icon('chat'),
    'Discord',
  )

/** Island selection is just a preview. Only Start may save and travel. */
export class Menu {
  readonly sheet = el('div', { className: 'sheet' })
  readonly utilities = el('div', { className: 'utilities' })
  private readonly scene = el('div', { className: 'scenes', ariaHidden: 'true' })
  private readonly title = el('h1')
  private readonly lead = el('p')
  private readonly label = el('span', { textContent: 'Loading' })
  private readonly go = el('button', { className: 'go', disabled: true }, this.label, icon('play'))
  private readonly dress = el(
    'button',
    { className: 'dress nav-button circle', title: 'Change outfit', ariaLabel: 'Change outfit', disabled: true },
    icon('friends'),
  )
  private readonly garage = el(
    'button',
    { className: 'nav-button garage-link', title: 'My builds', ariaLabel: 'My builds', disabled: true },
    icon('builds'),
    el('span', {}, 'My builds'),
  )
  private readonly stop = el('button', {
    className: 'stop control',
    hidden: true,
    textContent: 'End match',
    title: 'Back to the lobby. Your fort is kept',
  })
  private readonly dialog = el('dialog', { className: 'menu-pages', ariaLabel: 'Game menu' })
  private readonly options: SettingsPage
  private readonly islands: Islands
  private readonly events: UiEvents
  private readonly world: Island
  private readonly visiting: boolean
  private choice: Island
  private started = false
  private readonly still = el('div', { className: 'still', ariaHidden: 'true' })
  private readonly show: (page: string) => void
  private current = 'Controls'
  private readonly actions = el('div', { className: 'actions' })
  /** The world we play in, beside Start. */
  private readonly place = el('div', { className: 'world-place' })
  private readonly worlds: WorldsWindow
  private leader = ''
  private readonly condition = el('span')
  private readonly pauseBar = el('div', { className: 'pause-actions' })
  private readonly wardrobe = el(
    'button',
    { className: 'quiet wear', ariaLabel: 'Wardrobe', title: 'Wardrobe' },
    icon('outfit'),
    el('span', {}, 'Wardrobe'),
  )
  private readonly resume = el('button', { className: 'resume' }, 'Resume', icon('play'))
  private hosting = false
  /** Whether the others come along when we go to another island. */
  party = false
  private inMatch = false
  readonly showFriends: () => void
  constructor(
    together: HTMLElement,
    friends: FriendsPage | null,
    games: OpenGames,
    visiting: boolean,
    world: Island,
    events: UiEvents,
    settings: Settings,
  ) {
    this.visiting = visiting
    this.choice = this.world = world
    this.events = events
    this.options = new SettingsPage(
      world,
      visiting,
      !!(world.match || world.battle || world.football || world.engineering),
      settings,
      events,
    )
    this.worlds = new WorldsWindow(
      this.sheet,
      events.worlds,
      (name, go) => this.leaves(name, go),
      () => this.preview(this.choice),
    )
    this.show = this.pages(together, friends)
    this.actions.append(
      this.go,
      this.place,
      el('button', { className: 'control', onclick: () => this.show('Controls') }, icon('pad'), 'Controls'),
      ...(FRAMED ? [] : [discord()]),
      this.stop,
    )
    this.resume.onclick = () => events.start()
    this.wardrobe.onclick = () => events.dress()
    this.pauseBar.append(
      el('button', { className: 'quiet main-menu', onclick: () => this.home() }, icon('home'), 'Main menu'),
      this.wardrobe,
      this.resume,
    )
    const people = (visiting || FRAMED) && !friends ? 'Players' : 'Friends'
    this.showFriends = () => this.show(people)
    const pals = el(
      'button',
      { className: 'nav-button pals', onclick: this.showFriends },
      icon('friends'),
      people,
      ...(friends ? [friends.badge] : []),
    )
    const options = el(
      'button',
      {
        className: 'nav-button circle adjust',
        ariaLabel: 'Settings',
        title: 'Settings',
        onclick: () => this.show('Settings'),
      },
      icon('tune'),
    )
    this.go.onclick = () => this.start()
    if (world.battle || world.football) this.stop.title = 'Back to the lobby'
    this.stop.onclick = () => events.endMatch()
    this.garage.onclick = () => events.showroom()
    this.dress.onclick = () => events.dress()
    this.islands = new Islands(this.sheet, this.go, world, w => this.preview(w))
    games.activity = counts => this.islands.activity(counts)
    this.utilities.append(
      help(),
      ...(world.engineering ? [] : [this.garage]),
      ...(world.battle || world.football ? [] : [this.dress]),
      options,
    )
    const home = el(
      'section',
      { className: 'opening', ariaLabel: 'Snapyard home' },
      this.scene,
      el('div', { className: 'shade' }),
      el(
        'div',
        { className: 'masthead' },
        el('img', {
          alt: 'Snapyard',
          className: 'title',
          src: `${import.meta.env.BASE_URL}assets/title.webp`,
          width: 1800,
          height: 480,
          draggable: false,
        }),
        el(
          'nav',
          { className: 'navigation', ariaLabel: 'Your game' },
          el('div', { className: 'social' }, games.strip, pals),
          this.utilities,
        ),
      ),
      el(
        'div',
        { className: 'feature' },
        el('div', { className: 'island-copy', ariaLive: 'polite', ariaAtomic: 'true' }, this.title, this.lead),
        this.actions,
      ),
      ...(visiting ? [] : [this.islands.rail]),
    )
    this.sheet.append(home, ...(visiting ? [] : [this.islands.catalog]), this.footer(), this.still, this.dialog)
    // A link to an island opens its card. Only Start may change the world or leave a shared game. A party's link has loaded its island already.
    const url = new URL(location.href)
    const id = visiting || url.searchParams.has('party') ? null : url.searchParams.get('island')
    const linked = id && ISLANDS.find(w => w.id === id)
    if (linked) {
      this.islands.select(linked)
      url.searchParams.delete('island')
      history.replaceState(history.state, '', url)
    } else this.preview(world)
    this.needsGame(true)
  }

  private needsGame(disabled: boolean) {
    for (const b of this.sheet.querySelectorAll<HTMLButtonElement>('.opens,.pals,.adjust,button.in-world'))
      b.disabled = disabled
    this.garage.disabled = this.dress.disabled = this.go.disabled = disabled
  }
  /** A preview never closes a shared island. Confirm when the host actually leaves it. */
  private start() {
    const next = this.choice
    if (next === this.world) return this.events.start()
    if (!this.hosting) return this.events.travel(next.id)
    askSwitch(
      this.sheet,
      `Start ${next.name}?`,
      this.party ? 'Your party comes with you.' : this.closes(),
      this.party,
      on => (on ? this.events.travel(next.id) : this.islands.select(this.world)),
    )
  }

  /** Goes to another of our worlds. Whoever plays with us in this one is asked about first. */
  private leaves(name: string, go: () => void) {
    if (!this.hosting) return go()
    askSwitch(this.sheet, `Open ${name}?`, this.closes(), false, on => on && go())
  }
  private closes() {
    return `This closes your game on ${this.world.name}. Everyone playing with you will be disconnected.`
  }
  inWorldOf(name: string) {
    if (this.leader === name) return
    this.leader = name
    this.preview(this.choice)
  }
  shared(on: boolean) {
    this.hosting = on
    this.liveStatus()
    this.preview(this.choice)
  }

  private description(w: Island) {
    if (w !== this.world) return blurb(w)
    if (!this.started) return this.visiting ? 'Join your friends on this island.' : blurb(w)
    if (this.visiting || this.hosting) return 'Your friends can keep playing while you’re in the menu.'
    if (w.engineering) return 'Your workbenches keep their designs.'
    return w.match || w.battle || w.football ? 'Your game is paused.' : 'Paused. Everything you’ve built is saved.'
  }

  /** Keep account-free sharing one click away, including when this build has no sign-in. */
  private pages(together: HTMLElement, friends: FriendsPage | null) {
    const controls = el('div'),
      turn = el('div', { className: 'turn', role: 'group', ariaLabel: 'Menu pages' }),
      close = el('button', { className: 'shut', ariaLabel: 'Close', onclick: () => this.dismiss() }, icon('close')),
      note = el('p', { className: 'preview-note', hidden: true }),
      pages = new Map<string, HTMLElement>([
        [this.visiting || (FRAMED && !friends) ? 'Players' : friends ? 'Together' : 'Friends', together],
      ])
    if (friends) pages.set('Friends', friends.root)
    pages.set('Controls', controls)
    pages.set('Settings', this.options.root)
    const icons = {
      Together: 'link',
      Players: 'friends',
      Friends: 'friends',
      Controls: 'pad',
      Settings: 'tune',
    } as const
    const body = el('div', { className: 'pages' }, note, ...pages.values())
    const show = (name: string) => {
      this.options.arm(false)
      if (name === 'Settings') this.options.look()
      this.current = name
      this.dialog.ariaLabel = this.pausing ? `${this.world.name} · ${name}` : name
      for (const [label, page] of pages) page.hidden = label !== name
      for (const button of turn.querySelectorAll('button'))
        button.setAttribute('aria-pressed', String(button.textContent === name))
      if (name === 'Friends') friends?.draw()
      if (name === 'Controls') controls.replaceChildren(controlsPage(this.choice))
      note.hidden = this.choice === this.world || name === 'Controls'
      note.textContent = `You’re still on ${this.world.name}. Start ${this.choice.name} to use it here.`
      body.scrollTop = 0
      if (!this.dialog.open) this.dialog.showModal()
      turn.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    }
    for (const name of pages.keys())
      turn.append(el('button', { onclick: () => show(name) }, icon(icons[name as keyof typeof icons]), name))
    const island = el(
      'div',
      { className: 'pause-heading' },
      el('img', { src: picture(this.world, 'thumb'), alt: '' }),
      el('h2', {}, this.world.name),
      this.condition,
    )
    this.dialog.append(island, el('header', {}, turn, close), body, this.pauseBar)
    this.dialog.onclose = () => this.options.arm(false)
    // Keep this Escape from reaching the game again after Resume, or closing a newly opened dialog.
    this.dialog.onkeydown = e => {
      if (!this.pausing || e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      if (!e.repeat) this.dismiss()
    }
    this.dialog.oncancel = e => {
      if (!this.pausing) return
      e.preventDefault()
      this.dismiss()
    }
    this.dialog.onclick = e => {
      if (e.target !== this.dialog) return
      const b = this.dialog.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) this.dismiss()
    }
    return show
  }
  private preview(w: Island) {
    if (w !== this.choice || !this.scene.childElementCount) showIsland(this.scene, w)
    this.choice = w
    this.garage.hidden = !!w.engineering
    this.title.textContent = w.name
    this.title.classList.toggle('long', w.name.length >= 12)
    this.title.classList.toggle('longer', w.name.length > 20)
    this.lead.textContent = this.description(w)
    this.stop.hidden = !this.inMatch || this.choice !== this.world
    if (!this.go.disabled) this.label.textContent = this.choice === this.world && this.started ? 'Resume' : 'Start'
    this.go.ariaLabel = this.label.textContent + ' ' + w.name
    this.place.replaceChildren(...this.inWorld(w))
  }
  /** Nothing where nothing is kept, as on an island for a game. */
  private inWorld(w: Island) {
    if (w.match || w.battle || w.football || (this.visiting && !this.leader)) return []
    const { worlds } = this.events
    if (this.visiting) return [worldButton(`${this.leader}’s world`)]
    const all = worlds.names(),
      name = all.find(r => r.id === worlds.here())?.name ?? ''
    if (this.party) return name ? [worldButton(name)] : []
    const b = worldButton(name, all.length > 1 ? 'one of several' : 'the only one', () => this.worlds.open())
    b.disabled = this.go.disabled
    return [b]
  }
  private footer() {
    const report = this.events.report
    return el(
      'footer',
      { className: 'legal' },
      el(
        'div',
        {},
        help(),
        ...(FRAMED ? [] : [link('Discord', __DISCORD__)]),
        link('Source code', __SOURCE__),
        link('Credits', `${__SOURCE__}/blob/main/CREDITS.md`),
        // Written by licenses.ts when the site is built.
        ...(import.meta.env.PROD ? [link('Licenses', `${import.meta.env.BASE_URL}licenses.txt`)] : []),
        link('AGPL 3.0', `${__SOURCE__}/blob/main/LICENSE`),
        link('Privacy', `${import.meta.env.BASE_URL}privacy.html`),
        link('Terms', `${import.meta.env.BASE_URL}terms.html`),
        ...(report ? [el('button', { className: 'quiet', textContent: 'Report a bug', onclick: report })] : []),
      ),
      el('span', {}, `Build ${__BUILD__} · © 2026 The Snapyard contributors. Free software, without warranty.`),
    )
  }
  private outfit() {
    if (this.world.battle || this.world.football) return
    const picture = this.events.portrait()
    if (picture) this.dress.replaceChildren(copy(picture))
  }
  matchOn(on: boolean) {
    on = on && !this.visiting
    this.inMatch = on
    this.wardrobe.hidden = on || !!this.world.battle || !!this.world.football
    this.stop.hidden = !on || this.choice !== this.world
  }
  loose(n: number) {
    this.options.loose(n)
  }
  showSound() {
    this.options.showSound()
  }
  progress(v: number) {
    this.go.style.setProperty('--done', String(v))
    this.label.textContent = 'Loading ' + Math.round(v * 100) + '%'
    this.go.ariaLabel = this.label.textContent
  }
  ready() {
    this.needsGame(false)
    this.preview(this.choice)
    this.outfit()
    if (document.activeElement === document.body) this.go.focus({ preventScroll: true })
  }
  private liveStatus() {
    const live = this.hosting || this.visiting
    this.condition.textContent = live ? 'Game continues' : 'Paused'
    this.condition.classList.toggle('online', live)
  }
  private get pausing() {
    return !!this.still.firstChild
  }
  private dismiss() {
    if (this.pausing) this.events.start()
    else this.dialog.close()
  }
  private clearPause() {
    this.dialog.close()
    if (!this.pausing) return
    this.still.replaceChildren()
    this.sheet.classList.remove('pausing')
    this.stop.className = 'stop control'
    this.actions.append(this.stop)
  }
  private home() {
    this.events.home(true)
    this.clearPause()
    this.outfit()
    this.go.focus({ preventScroll: true })
  }
  aside(on: boolean) {
    this.sheet.hidden = on
    if (on) this.dialog.close()
    else if (this.pausing) this.show(this.current)
    else {
      this.outfit()
      this.dress.focus({ preventScroll: true })
    }
  }
  playing(on: boolean, still?: HTMLCanvasElement) {
    this.sheet.hidden = on
    if (on) {
      this.events.home(false)
      this.clearPause()
      this.started = true
    } else if (!this.go.disabled) {
      this.islands.select(this.world)
      this.sheet.scrollTop = 0
      if (!still) return this.home()
      // Reuse the frame already taken for bug reports. Resizing the screen cannot clear it.
      this.still.replaceChildren(still)
      this.sheet.classList.add('pausing')
      this.stop.className = 'stop quiet'
      this.pauseBar.insertBefore(this.stop, this.resume)
      this.liveStatus()
      this.show('Controls')
    }
  }
  get menuOpen() {
    return !this.sheet.hidden
  }
}
