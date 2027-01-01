import { FRAMED } from '../discord/frame.ts'
import { type Act, act } from '../core/act.ts'
import { stanceOf } from '../core/other.ts'
import { IDLE } from '../core/vehicle.ts'
import { fullToday, isFull } from '../net/full.ts'
import { Guest, type Welcome } from '../net/guest.ts'
import { Host } from '../net/host.ts'
import { MOST, type Someone, tidyPerson, VERSION } from '../net/messages.ts'
import * as relay from '../net/relay.ts'
import * as tabs from '../net/tabs.ts'
import { Ticker } from '../net/ticker.ts'
import type { Door } from '../net/wire.ts'
import { words } from '../ui/device.ts'
import { copyText } from '../ui/dom.ts'
import type { Sharing } from '../ui/lobby.ts'
import { farewell } from '../ui/notice.ts'
import { goesOn, isOn, setAside } from './before.ts'
import type { Game } from './game.ts'
import {
  ACCOUNTS,
  friends,
  games,
  ISLAND,
  page,
  RELAY,
  sound,
  tags,
  together,
  ui,
  visit,
  wardrobe,
  WORLD,
} from './page.ts'
import { band, type Held, PARTY } from './party.ts'
import { kept, worldOf } from './realm-party.ts'
import { openHere, outOfDate, overtaken, writeHosting, writeName } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'driver'
    | 'fighting'
    | 'input'
    | 'pause'
    | 'people'
    | 'pitch'
    | 'playing'
    | 'sanctuary'
    | 'save'
    | 'sim'
    | 'start'
    | 'toolbox'
    | 'travel'
    | 'workshop'
  >
> &
  Pick<Game, 'idle' | 'saveIn' | 'yaw'>

/** Sharing an island: opening ours, visiting somebody else’s, and who is here. `myId` is our own number on it. */
export class Together {
  readonly game: Needs
  host: Host | null = null
  guest: Guest | null = null
  private ticker: Ticker | null = null
  private link = ''
  private worldCode = ''
  private opening = false
  private door: Door | null = null
  /** Whether our world is on the list for everyone, and what it says there. */
  private public_ = false
  private said = ''
  /** Whether the island we were visiting is no more. Nothing may open over the word that says so. */
  over = false
  /** Whether we have said that there is a newer Snapyard. */
  private outdated = false
  /** Whether somebody has come since our island was opened to others. */
  private visited = false
  /** The world whose visit goes on, if there is a copy from before it, and the seconds until that is noted again. */
  private going = ''
  private noteIn = 0

  constructor(game: Needs) {
    this.game = game
  }

  /** Our number on this island: 0 for its owner, and what they gave us when we are visiting. */
  get myId() {
    return this.guest?.id ?? 0
  }
  /** Whether others are here, or could be: then the world does not stop for anyone's menu. */
  get shared() {
    return !!this.host || !!this.guest
  }
  /**
   * Does something to the world, or asks whoever's world it is to do it. `then` hears why it could not be done, or an empty string.
   * A refusal that `quiet` says is being dealt with is not shown.
   */
  do(a: Act, then?: (why: string) => void, quiet?: (why: string) => boolean) {
    const done = (why: string) => {
      if (why && !quiet?.(why)) {
        ui.toast(why)
        sound.deny()
      }
      then?.(why)
    }
    if (this.guest) void this.guest.ask(a).then(done)
    else
      done(
        act(
          this.game.sim,
          { id: 0, pos: this.game.sim.character.pos, seat: this.game.driver.machine?.seat ?? null, here: true },
          a,
        ).why,
      )
  }
  private posture() {
    const { sim } = this.game,
      m = this.game.driver.machine
    // As host we are not among the others, and what a friend takes must not carry off what we are building on.
    sim.character.holding = this.game.playing && !!(this.game.toolbox.held || this.game.toolbox.kit)
    return stanceOf(
      sim.character,
      {
        pitch: this.game.playing ? this.game.pitch : 0,
        holding: sim.character.holding,
        controls: m?.controls,
        steer: sim.input.steer,
      },
      sim.worms,
      sim.eagles,
    )
  }
  nameOf(id: number) {
    return this.guest?.people.get(id)?.name ?? this.host?.guests.get(id)?.who.name ?? ''
  }
  /** Shows who is here on the menu page. */
  private roll() {
    const me: Someone = {
        id: this.myId,
        name: visit?.name || page.name || `Player ${this.myId + 1}`,
        look: wardrobe.look,
      },
      others = this.guest
        ? [...this.guest.people.values()]
        : [...(this.host?.guests.values() ?? [])].filter(g => g.ready).map(g => g.who)
    games.busy(!!this.guest || others.length > 0)
    together.show(
      this.link || null,
      [{ who: me, me: true }, ...others.map(who => ({ who, me: false }))].sort((a, b) => a.who.id - b.who.id),
      !!this.guest,
      this.public_,
    )
  }
  /** Who can join us, for the screens between games. */
  get sharing(): Sharing {
    return {
      guest: !!this.guest,
      opening: this.opening,
      open: !!this.host,
      listed: this.public_,
      online: ACCOUNTS ? friends.online : undefined,
    }
  }
  /** The code that others join with, while we are open. */
  get code() {
    return this.host ? this.worldCode : ''
  }
  /** How many more can join. */
  get free() {
    return MOST - 1 - (this.host?.guests.size ?? 0)
  }
  /** P, C and F between games. True if it was one of them. */
  shareKey(code: string) {
    if (FRAMED) return false // whoever is in the voice channel is here already
    if (code === 'KeyF' && ACCOUNTS) {
      this.game.pause()
      ui.showFriends()
      return true
    }
    if (this.guest) return false
    if (code === 'KeyP') void this.togglePublic()
    else if (code === 'KeyC') void this.invite()
    else return false
    return true
  }
  /** Lets anyone join, opening the game first if need be, or stops that again. */
  async togglePublic() {
    if (this.guest || this.opening) return
    if (!this.host) await this.openIsland()
    if (!this.host) return
    this.setPublic(!this.public_)
    ui.toast(this.public_ ? 'Anyone can join now, from Open games' : 'Only people with the link can join now')
  }
  /** Opens a game for everyone on an island, going there first if need be. */
  async hostOn(id: string) {
    if (id !== ISLAND.id) {
      if (!band) writeHosting(id)
      this.game.travel(id)
      return
    }
    if (!this.public_) await this.togglePublic()
    if (this.public_) this.game.start()
  }
  /** Copies the link for friends, opening the game first if need be. */
  async invite() {
    if (this.guest || this.opening) return
    if (!this.host) await this.openIsland()
    if (!this.host) return
    ui.toast(
      (await copyText(this.link))
        ? 'Link copied. Send it to a friend'
        : words('Press Esc. ', 'Open the menu. ') +
            (ACCOUNTS ? 'Find the link in Friends → Together' : 'Find the link in Friends'),
    )
  }
  /** Puts our world on the list that everyone can see, or takes it off. */
  setPublic(on: boolean) {
    this.public_ = on
    if (!on) this.door?.list?.(null)
    this.said = ''
    this.announce()
    this.roll()
    sound.tick()
  }
  /** Keeps what the list says about our world up to date. */
  private announce() {
    if (!this.public_ || !this.door) return
    const { battle: b, match: m, football: f } = this.game.sim,
      busy = this.game.sanctuary?.temple.inside
        ? 'The Lost Heart'
        : f
          ? f.field.phase === 'lobby'
            ? 'Picking teams'
            : f.field.phase === 'over'
              ? 'Between games'
              : 'Playing'
          : b
            ? b.phase === 'lobby'
              ? 'About to start'
              : b.phase === 'wave' || b.phase === 'rest'
                ? b.contest
                  ? 'Playing'
                  : `Wave ${Math.max(1, b.round)} of ${b.spec.waves}`
                : b.phase === 'play'
                  ? 'Playing'
                  : 'Between games'
            : m
              ? {
                  lobby: 'About to start',
                  build: `Building, round ${m.round}`,
                  play: `Round ${m.round}`,
                  over: 'Between rounds',
                }[m.phase]
              : 'Building',
      text = JSON.stringify({ i: ISLAND.id, n: ISLAND.name.slice(0, 24), h: page.name, s: busy, v: VERSION })
    if (text === this.said) return
    this.said = text
    this.door.list?.(text)
  }
  /** `held` is a world that is open already. */
  async openIsland(held?: Held) {
    if (this.shared || this.opening) return
    let code = [...crypto.getRandomValues(new Uint8Array(10))]
        .map(n => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31])
        .join(''),
      door: Door
    this.opening = true
    try {
      if (held) ({ door, code } = held)
      else if (RELAY) ({ door, code } = await relay.open(RELAY, ISLAND.id))
      else door = tabs.open(code)
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Your island could not be opened'
      ui.toast(why, isFull(why) ? 9 : undefined)
      sound.deny()
      this.roll()
      return
    } finally {
      this.opening = false
    }
    door.trouble = cut => this.cutOff(cut)
    door.closed = how => {
      if (band) {
        void band.shut()
        return
      }
      this.closeIsland()
      const full = fullToday(how)
      ui.toast(full || 'The connection was lost. Your island is closed to others', full ? 9 : undefined)
    }
    this.door = door
    this.worldCode = code
    this.link = band?.link ?? `${location.origin}${location.pathname}?join=${code}`
    ui.shared = true
    this.host = new Host(this.game.sim, door, {
      temple: this.game.sanctuary?.temple,
      me: () => ({
        name: page.name || 'Player 1',
        look: wardrobe.look,
        stance: this.posture(),
        seat: this.game.driver.machine?.seat ?? null,
      }),
      joined: w => this.arrived(w),
      left: w => this.gone(w),
      dressed: w => this.game.people.wear(w.id, w.look),
      outdated: () => this.newer(),
    })
    // The visit from the page before goes on. A match that a party plays belongs to the visit to its leader's world.
    const world = kept(ISLAND) ? openHere() : worldOf(PARTY)
    this.going = isOn(world) ? world : ''
    this.noteIn = 0
    held?.hand()
    this.game.sim.battle?.call(0, page.name || 'Player 1')
    this.ticker = new Ticker(dt => this.unseen(dt))
    this.roll()
    sound.tick()
  }
  /** Says once that nobody with a newer game can join ours. In a hidden tab it waits until somebody looks. */
  private newer() {
    if (this.outdated) return
    this.outdated = true
    const tell = () => ui.toast('There is a newer Snapyard. Reload the page so that others can join', 10)
    if (document.hidden) document.addEventListener('visibilitychange', tell, { once: true })
    else tell()
  }
  private cutOff(cut: boolean) {
    ui.toast(cut ? 'Connection lost. Reconnecting' : 'Connected again')
  }
  /** Copies our island as it stands, before the first who has come can change it. What a match is played on is not kept. */
  private keepBefore() {
    if (!this.host || this.visited || !kept(ISLAND)) return
    this.visited = true
    this.noteIn = 60
    // Where another tab has the newer island, nothing that happens here is saved over it.
    const safe = this.game.save() && (overtaken || outOfDate(WORLD) || setAside(WORLD))
    // A party's island before this one may have its copy, though this one has not.
    this.going = isOn(openHere()) ? openHere() : ''
    if (safe) return
    ui.toast(
      'This browser could not keep a copy of your island from before this visit, so what others change can’t be taken back',
      10,
    )
  }
  closeIsland() {
    if (this.going) goesOn(this.going)
    this.going = ''
    this.visited = false
    this.link = this.said = ''
    this.public_ = false
    this.door = null
    this.host?.close()
    this.host = null
    friends.closed()
    this.ticker?.stop()
    this.ticker = null
    ui.shared = false
    this.roll()
    sound.tick()
  }
  callMe(n: string) {
    page.name = tidyPerson(n)
    writeName(page.name)
    this.host?.people()
    this.game.sim.battle?.call(this.myId, page.name || 'Player 1')
    together.rename(page.name, visit?.name || page.name || `Player ${this.myId + 1}`)
  }
  visit(w: Welcome) {
    w.wire.trouble = cut => this.cutOff(cut)
    this.guest = new Guest(w, this.game.sim, {
      temple: this.game.sanctuary?.temple,
      me: () => ({ stance: this.posture(), seat: this.game.driver.machine?.seat ?? null }),
      joined: (p, first) => this.arrived(p, first),
      left: p => this.gone(p),
      dressed: p => this.game.people.wear(p.id, p.look),
      renamed: p => this.renamed(p),
      out: () => {
        if (!this.game.driver.machine) return
        this.game.driver.leave()
        ui.toast('Somebody else is driving that')
        sound.deny()
      },
      over: how => {
        this.stop()
        if (!band?.adrift(how)) farewell(how, !ISLAND.match && !ISLAND.battle && !ISLAND.football)
      },
    })
    this.ticker = new Ticker(dt => this.unseen(dt))
    this.roll()
  }
  /** The page has something to say in place of the game. */
  stop() {
    this.game.sanctuary?.closeVisit()
    this.over = true
    this.game.pause()
  }
  /** Fetches the world we are visiting and puts us in it. */
  async enterWorld() {
    const at = await this.guest?.enter()
    if (!at) return
    this.game.workshop?.arrive()
    const { character: c, battle, match } = this.game.sim
    if (this.game.sim.football) return
    if (battle) {
      this.game.yaw = c.yaw // already where our hero stands
      return
    }
    if (match) {
      match.news.push({ type: 'phase' }) // takes us to our own plot, or our catapult
      return
    }
    c.teleport(at)
    this.game.yaw = c.yaw = Math.atan2(at.x, at.z)
  }
  /** A moment nobody is watching, because the tab is hidden: the world goes on, and nothing is drawn. */
  private unseen(dt: number) {
    this.game.input.keys.clear()
    const { sim } = this.game,
      i = sim.input
    i.x = i.y = i.z = i.steer = i.pitch = 0
    i.jump = i.run = false
    // A hero goes by wishes of its own, which only a drawn frame would take back.
    const hero = this.game.fighting.me?.intent
    if (hero) {
      hero.x = hero.z = 0
      hero.attack = hero.alt = hero.help = false
    }
    if (this.game.driver.machine) this.game.driver.machine.controls = { ...IDLE }
    this.game.sanctuary?.temple.unseen(dt)
    this.advance(dt)
    if ((this.game.saveIn -= dt) < 0) {
      this.game.saveIn = 12
      this.game.save()
    }
  }
  /** The sea is paused while a separate physics world is running. Keep the same wire and lobby alive. */
  ashore(dt: number) {
    this.host?.tick(dt)
    if (this.going && (this.noteIn -= dt) < 0) {
      this.noteIn = 60
      goesOn(this.going)
    }
    if (this.public_) this.announce()
  }
  /** Used by Invite after the gate. A guest never opens a second game. */
  async templeInvite() {
    if (FRAMED || this.guest) return ''
    if (!this.host) await this.openIsland()
    return this.link
  }
  advance(dt: number) {
    if (this.game.sanctuary?.temple.inside) return this.ashore(dt)
    this.game.idle = false
    this.host?.steer()
    this.game.sim.advance(Math.min(dt, 0.1))
    this.host?.tick(dt)
    if (this.going && (this.noteIn -= dt) < 0) {
      this.noteIn = 60
      goesOn(this.going)
    }
    if (this.public_ && this.game.sim.steps % 60 < 12) this.announce()
    this.guest?.tick(dt)
  }
  private arrived(who: Someone, quiet = false) {
    if (!this.game.sim.battle && !this.game.sim.football) {
      this.game.people.add(who.id, who.look) // in a battle they are drawn as their hero
      if (!this.game.sim.match) tags.add(who)
    }
    if (!quiet) {
      ui.toast(`${who.name} is here`)
      sound.snap(4)
    }
    this.keepBefore()
    this.roll()
  }
  private renamed(who: Someone) {
    const { battle, football, match } = this.game.sim
    if (!battle && !football && !match) tags.add(who)
    this.roll()
  }
  private gone(who: Someone) {
    this.game.people.remove(who.id)
    if (!this.game.sim.match) tags.remove(who.id)
    ui.toast(`${who.name} has left`)
    this.roll()
  }
}
