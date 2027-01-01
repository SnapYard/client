import { stock, remaining } from '../core/engineering/delivery.ts'
import { settle } from './clear.ts'
import '@fontsource/barlow-semi-condensed/500.css'
import '@fontsource/barlow-semi-condensed/600.css'
import '@fontsource/barlow-semi-condensed/700.css'
import '@fontsource/lilita-one/400.css'
import './style.css'
import { songsOf } from '../audio.ts'
import type { FlyKeys } from '../core/build.ts'
import { PART_BY_ID, type PartDef } from '../core/catalog.ts'
import { type Visit } from '../core/garage.ts'
import { serviceStrip } from './garage.ts'
import { HomeButton } from './home-button.ts'
import type { Island } from '../core/island.ts'
import type { Kit, KitBuild } from '../core/kit.ts'
import { SaveWindow } from './builds.ts'
import { copy, el, svg } from './dom.ts'
import { EmoteWheel } from './emotes.ts'
import type { FortsWindow } from './forts.ts'
import { Finder, type Spin, type Thumb } from './finder.ts'
import type { FriendsPage } from './friends.ts'
import type { OpenGames } from './games.ts'
import { Menu } from './menu.ts'
import type { Wardrobe } from './wardrobe.ts'
import type { WorldKeeper } from './worlds.ts'

export interface Settings {
  quality: 'high' | 'medium' | 'low'
  sound: boolean
  music: boolean
  emoteFX: boolean
  song?: string
  breakage: boolean
  /** How fast the view turns under a finger. */
  look?: 'slow' | 'normal' | 'fast'
}
export interface UiEvents {
  start(): void
  /** The main menu is up, or an island has been entered from it. */
  home(on: boolean): void
  showroom(): void
  pick(part: PartDef | Kit, color: number, stay: boolean): void
  /** The color a piece would come in if it were taken now, with this one pressed. */
  comes(part: PartDef, color: number): number
  /** Saves the build in the save window, in place of an older one if given. */
  keep(name: string, over: Kit | null): void
  rename(kit: Kit, name: string): void
  forget(kit: Kit): void
  slot(i: number): void
  color(i: number): void
  settings(s: Settings): void
  /** Our own figure goes back to where a new player begins. */
  toStart(): void
  /** The same from the button at the top right, which asks first, in these words. */
  goHome(asks: string): void
  reset(): void
  /** How many pieces are in the copy of this island that was put aside, or 0 where there is none to bring back. */
  copied(): number
  /** The island and that copy change places. */
  swap(): void
  /** Another car and flyer, on their jacks. */
  vehicles(): void
  /** Takes away what crashes have knocked off. */
  tidy(): void
  /** Back to the lobby, whatever the match is up to. */
  endMatch(): void
  closePanel(): void
  dress(): void
  travel(to: string): void
  portrait(): HTMLCanvasElement | undefined
  worlds: WorldKeeper
  sound(): void
  song(): void
  screen(): void
  emotes(): void
  map(): void
  menu(): void
  /** Opens the window for bug reports, where there is somewhere to send them. */
  report?(): void
}

/** Everything on the page over the picture: the bar, the hints, the dashboard, the corner buttons, the menu and the windows. */
export class Ui {
  private readonly root = document.getElementById('ui')!
  private readonly cross = el('div', { className: 'cross' })
  private readonly why = el('div', { className: 'why', hidden: true })
  private readonly prompts = el('div', { className: 'prompts' })
  private readonly note = el('div', { className: 'toast', role: 'status', hidden: true })
  private readonly bar = el('div', { className: 'bar', role: 'group', ariaLabel: 'Quick pieces' })
  /** Leads to all the pieces, for fingers. */
  private readonly more = el('button', { className: 'slot more', title: 'All pieces', ariaLabel: 'All pieces' })
  private readonly dash = el('div', { className: 'dash', hidden: true })
  private readonly altitude = el('strong')
  private readonly speed = el('strong')
  private readonly gear = el('span')
  private readonly rev = el('i')
  /** Top right, whatever else is open: the next song where there are songs, sound on and off, and full screen. */
  private readonly chart = el('button', { className: 'round chart', title: 'Map (M)', ariaLabel: 'Map' })
  private readonly wide = el('button', { className: 'round', hidden: !document.fullscreenEnabled })
  private readonly speaker = el('button', { className: 'round' })
  /** With fingers there is no Esc. */
  private readonly out = el('button', { className: 'round out', title: 'Menu', ariaLabel: 'Menu' })
  private readonly tune = el('button', { className: 'round', title: 'Next song (N)', ariaLabel: 'Next song' })
  readonly wheel = new EmoteWheel()
  readonly homeButton = new HomeButton(asks => this.events.goHome(asks))
  private readonly tools = el(
    'div',
    { className: 'tools' },
    this.tune,
    this.speaker,
    this.wide,
    this.chart,
    this.out,
    this.wheel.button,
    this.homeButton.root,
  )
  private readonly finder: Finder
  private readonly menu: Menu
  private readonly events: UiEvents
  private readonly thumb: Thumb
  private readonly saver = new SaveWindow(
    (name, over) => this.events.keep(name, over),
    () => this.events.closePanel(),
  )
  private promptKey = ''
  private firing = 0
  private readonly channels = new Map<number, HTMLElement>()
  private lastSpeed = ''
  private lastGear = ''
  private lastRev = -1
  private toastTimer = 0
  private settling = 0
  /** For how many seconds the message is meant to be up. */
  private lasting = 0
  readonly settings: Settings
  private readonly world: Island
  /** `together` is the page for playing with others. On somebody else's island, what only its owner may do is left out. */
  constructor(
    together: HTMLElement,
    friends: FriendsPage | null,
    games: OpenGames,
    visiting: boolean,
    world: Island,
    events: UiEvents,
    settings: Settings,
    thumb: Thumb,
    spin: Spin,
  ) {
    this.world = world
    this.events = events
    this.settings = settings
    this.thumb = thumb
    this.note.style.opacity = '0'
    this.dash.append(
      this.speed,
      el('span', { className: 'unit' }, 'km/h'),
      this.gear,
      el('div', { className: 'rev' }, this.rev),
      el('div', { className: 'altimeter' }, this.altitude, el('span', { textContent: 'Height (m)' })),
    )
    this.finder = new Finder(events, thumb, spin)
    this.menu = new Menu(together, friends, games, visiting, world, events, settings)
    addEventListener('keydown', () => document.body.classList.add('keyed'), true)
    addEventListener('pointerdown', () => document.body.classList.remove('keyed'), true)
    this.more.append(
      svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', 26),
      el('span', { textContent: 'Pieces' }),
    )
    this.more.dataset.press = 'Tab'
    this.root.append(
      this.cross,
      this.why,
      this.prompts,
      this.note,
      this.bar,
      this.dash,
      this.finder.panel,
      this.saver.root,
      this.menu.sheet,
      this.tools,
      this.wheel.root,
      el('div', { className: 'build', textContent: `Build ${__BUILD__.split(' ')[0]}` }),
    )
    this.chart.replaceChildren(
      svg('<path d="m3 6.5 6-2.5 6 2.5 6-2.5v13.500l-6 2.500-6-2.500-6 2.500zM9 4v13.500M15 6.500V20"/>', 24),
      el('kbd', { textContent: 'M' }),
    )
    this.wheel.button.onclick = () => events.emotes()
    this.chart.onclick = () => events.map()
    this.out.replaceChildren(svg('<path d="M4 7h16M4 12h16M4 17h16"/>', 24))
    this.out.onclick = () => events.menu()
    this.tune.replaceChildren(
      svg(
        '<path d="M9 17V5.5L20 3v11.5"/><circle cx="6" cy="17" r="3" fill="currentColor"/><circle cx="17" cy="14.5" r="3" fill="currentColor"/>',
        24,
      ),
      el('kbd', { textContent: 'N' }),
    )
    this.speaker.onclick = () => events.sound()
    this.tune.onclick = () => events.song()
    this.wide.onclick = () => events.screen()
    document.addEventListener('fullscreenchange', () => this.showScreen())
    this.showScreen()
    for (const b of [this.speaker, this.tune, this.wide, this.chart]) b.onmousedown = e => e.preventDefault() // keeps the keyboard where it was
    this.showSound()
    this.playing(false)
  }

  /** Matches the buttons and switches to the settings. */
  showSound() {
    const { sound, music } = this.settings,
      name = sound ? 'Turn sound off (K)' : 'Turn sound on (K)'
    this.speaker.replaceChildren(
      svg(
        `<path d="M3 9.5h4L12 5v14l-5-4.5H3z" fill="currentColor"/>${sound ? '<path d="M15.5 9q2.6 3 0 6M18.5 6q5 6 0 12"/>' : '<path d="m16 9.5 5 5m0-5-5 5"/>'}`,
        24,
      ),
      el('kbd', { textContent: 'K' }),
    )
    this.speaker.title = name
    this.speaker.ariaLabel = name
    this.speaker.classList.toggle('off', !sound)
    const songs = songsOf(this.world.sound.songs)
    this.tune.hidden = !songs.length || !sound || !music
    this.tune.classList.toggle(
      'vignette',
      songs.some(s => s.vignette),
    )
    this.menu.showSound()
  }

  private showScreen() {
    const on = !!document.fullscreenElement,
      name = on ? 'Leave full screen (L)' : 'Full screen (L)'
    this.wide.replaceChildren(
      svg(
        on ? '<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/>' : '<path d="M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6"/>',
        24,
      ),
      el('kbd', { textContent: 'L' }),
    )
    this.wide.title = name
    this.wide.ariaLabel = name
  }

  /** Builds the player has saved, newest first. */
  get kits() {
    return this.finder.kits
  }
  set kits(list: Kit[]) {
    this.finder.kits = list
    if (this.finding && this.showingBuilds) this.finder.shelve()
  }
  /** What pieces cost, where they cost anything. */
  get price() {
    return this.finder.price
  }
  set price(of: ((d: PartDef) => number) | null) {
    this.finder.price = of
  }
  private isBuilding = true
  building(on: boolean) {
    this.isBuilding = on
  }
  private wardrobe: Wardrobe | null = null
  add(e: HTMLElement) {
    this.root.append(e)
  }
  hang(w: Wardrobe) {
    this.wardrobe = w
    this.root.append(w.root)
  }
  private forts: FortsWindow | null = null
  /** The window with the forts that are kept, on an island for sieges. */
  hangForts(w: FortsWindow) {
    this.forts = w
    this.root.append(w.root)
  }
  showingBuilds = false
  get panelOpen() {
    return (
      this.wheel.isOpen ||
      this.showingBuilds ||
      this.finding ||
      this.saver.isOpen ||
      !!this.forts?.isOpen ||
      !!this.wardrobe?.isOpen
    )
  }
  get saving() {
    return this.saver.kit
  }
  save(build: KitBuild, was: Kit | null) {
    document.body.classList.add('finding', 'saving')
    this.saver.open(build, this.kits, was)
  }
  heartTool(button: HTMLButtonElement) {
    this.finder.heartTool(button)
  }
  get finding() {
    return this.finder.finding
  }
  /** Opens the pieces, with what is in hand as the one that is chosen. */
  openPanel(saved = false, held?: PartDef | Kit | null) {
    this.finder.open(saved, held)
  }
  closePanel() {
    this.saver.close()
    this.forts?.close()
    this.finder.close()
  }
  setColor(i: number) {
    this.finder.setColor(i)
  }
  used(id: string) {
    this.finder.used(id)
  }
  /** Keeps the chosen piece turning on its stage. */
  turn(dt: number) {
    this.finder.turn(dt, this.saver)
  }
  /** Draws waiting visible thumbnails until the given time. */
  work(until: number) {
    this.finder.work(until)
  }

  hotbar(slots: { id: string; color: number }[], active: number, delivery?: number[]) {
    this.bar.replaceChildren(
      ...slots.map((s, i) => {
        // Another tab may have deleted the build that was here.
        const d = this.kits.find(k => k.id === s.id) ?? PART_BY_ID.get(s.id),
          name = d?.name ?? 'Deleted build',
          c = d && this.thumb()?.(d, s.color),
          b = el(
            'button',
            { className: 'slot', title: name, ariaLabel: `${i + 1}. ${name}`, tabIndex: -1 },
            el('b', { textContent: String(i + 1) }),
            ...(c ? [copy(c)] : []),
            ...(d ? this.finder.tag(d) : []),
          )
        b.setAttribute('aria-pressed', String(i === active))
        if (delivery) {
          const left = remaining(delivery, i)
          b.title = stock[i].name + ' · ' + left + ' left'
          b.setAttribute('aria-label', b.title)
          b.disabled = !left
          b.append(el('span', { className: 'rw-stock' }, stock[i].name + ' ×' + left))
        }
        b.onclick = () => this.events.slot(i)
        return b
      }),
      ...(delivery ? [] : [this.more]),
    )
  }
  /** Moves the crosshair to where a finger pointed, from -1 to 1 each way, or back to the middle. */
  point(at: { x: number; y: number } | null) {
    const now = at ? `${((at.x + 1) * 50).toFixed(2)}%,${((1 - at.y) * 50).toFixed(2)}%` : ''
    if (now === this.pointed) return
    this.pointed = now
    const [x, y] = now.split(',')
    this.root.style.setProperty('--px', x || '50%')
    this.root.style.setProperty('--py', y || '50%')
  }
  private pointed = ''
  frame(s: {
    why: string
    prompts: [string, string][]
    flight: FlyKeys | null
    firing: number
    garage: Visit | null
    drive: { speed: number; rpm: number; gear: string } | { speed: number; height: number; climb: number } | null
    cross: boolean
  }) {
    this.why.hidden = !s.why
    if (s.why && this.why.textContent !== s.why) this.why.textContent = s.why
    this.cross.hidden = !s.cross
    let key = s.garage ? `garage/${s.garage.raised}/${s.garage.color}/${this.isBuilding}` : ''
    const air = s.drive && 'height' in s.drive ? s.drive : null
    if (air) key += 'flight/'
    if (s.flight) key += JSON.stringify(s.flight)
    for (let i = 0; i < s.prompts.length; i++) key += `${s.prompts[i][0]}:${s.prompts[i][1]}|`
    if (key !== this.promptKey) {
      this.promptKey = key
      this.channels.clear()
      this.firing = 0
      const bindings = Object.entries(s.flight ?? {})
      this.prompts.replaceChildren(
        ...s.prompts.map(([k, t]) => {
          const channel = Number(k)
          const also = bindings.filter(([, list]) => list.includes(channel)).map(([letter]) => letter.toUpperCase())
          const cap = el('kbd', { textContent: [...also, k].join(' / ') })
          const line = el('span', {}, cap, t)
          if (channel) this.channels.set(channel, line)
          return line
        }),
      )
      this.prompts.classList.toggle('servicing', !!s.garage)
      this.prompts.classList.toggle('flying', !!air && !s.garage)
      this.dash.classList.toggle('flying', !!air)
      this.prompts.classList.toggle('at-bench', !!s.garage && !s.drive && this.isBuilding)
      if (s.garage) this.prompts.prepend(serviceStrip(s.garage))
    }
    if (this.firing !== s.firing) {
      for (const [n, line] of this.channels) line.classList.toggle('firing', !!(s.firing & (1 << n)))
      this.firing = s.firing
    }
    this.dash.hidden = !s.drive || !!s.garage?.raised
    this.bar.hidden = !!s.drive || !this.isBuilding
    if (s.drive) {
      const sp = String(Math.round(Math.abs(s.drive.speed) * 3.6)),
        gr = 'gear' in s.drive ? s.drive.gear : '',
        rv = 'rpm' in s.drive ? Math.round(Math.min(1, s.drive.rpm) * 1000) : 0
      if (air) {
        const height = (air.climb > 0.65 ? '↑ ' : air.climb < -0.65 ? '↓ ' : '') + air.height
        if (this.altitude.textContent !== height) this.altitude.textContent = height
      }
      if (sp !== this.lastSpeed) {
        this.lastSpeed = sp
        this.speed.textContent = sp
      }
      if (gr !== this.lastGear) {
        this.lastGear = gr
        this.gear.textContent = gr
      }
      if (rv !== this.lastRev) {
        this.lastRev = rv
        this.rev.style.clipPath = `inset(0 ${(1000 - rv) * 0.1}% 0 0)`
      }
    }
  }
  /** Drop the previous round's message immediately instead of fading it over the new screen. With `brief`, one that was given long to be read stays: it warns of something. */
  hush(brief = false) {
    if (brief && this.lasting > 6) return
    clearTimeout(this.toastTimer)
    this.note.hidden = true
    this.note.style.opacity = '0'
  }
  /** Takes a message away if it is still the one that is up. */
  unsay(text: string) {
    if (this.toasting && this.note.textContent === text) this.hush()
  }
  /** Whether nothing on the page is to be pressed. */
  still(on: boolean) {
    this.root.inert = on
  }
  /** Whether a message is up. What only points something out waits for it, so as not to take its place. */
  get toasting() {
    return this.note.isConnected && !this.note.hidden
  }
  toast(text: string, seconds = 2.6) {
    const where = this.root.querySelector('dialog.menu-pages[open]') ?? this.root
    if (this.note.parentElement !== where) where.append(this.note)
    this.lasting = seconds
    this.note.textContent = text
    this.note.hidden = false
    this.note.style.opacity = '1'
    // Once the frame is done, when all that belongs on the page is on it, and before it is seen.
    queueMicrotask(() => settle(this.note))
    clearInterval(this.settling)
    this.settling = window.setInterval(() => (this.note.hidden ? clearInterval(this.settling) : settle(this.note)), 250)
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => {
      this.note.style.opacity = '0'
      // Then it gives back the row it had in a window.
      this.toastTimer = window.setTimeout(() => (this.note.hidden = true), 250)
    }, seconds * 1000)
  }
  /** Whether others are welcome here. */
  set party(on: boolean) {
    this.menu.party = on
  }
  set shared(on: boolean) {
    this.menu.shared(on)
  }
  /** Whose world we are in as a member of their party. */
  inWorldOf(name: string) {
    this.menu.inWorldOf(name)
  }
  matchOn(on: boolean) {
    this.menu.matchOn(on)
  }
  showFriends() {
    this.menu.showFriends()
  }
  loose(n: number) {
    this.menu.loose(n)
  }
  progress(v: number) {
    this.menu.progress(v)
  }
  ready() {
    this.menu.ready()
  }
  /** Clears the menu out of the way while dressing. */
  aside(on: boolean) {
    this.menu.aside(on)
    this.moveTools()
  }
  playing(on: boolean, still?: HTMLCanvasElement) {
    document.body.classList.toggle('live', on)
    for (const e of [this.cross, this.prompts, this.bar]) e.style.visibility = on ? '' : 'hidden'
    this.menu.playing(on, still)
    this.moveTools()
  }
  private moveTools() {
    const where = this.menu.menuOpen ? this.menu.utilities : this.root
    if (this.tools.parentElement !== where) where.append(this.tools)
  }
  get menuOpen() {
    return this.menu.menuOpen
  }
}
