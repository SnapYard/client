import { Vector3 } from 'three'
import { DOWN, PUT, startOf, type Trip } from '../core/homeward.ts'
import { startLook } from '../core/look.ts'
import type { Figure } from '../render/figure.ts'
import { Columns, drawIn, settle, TAKEN } from '../render/homeward.ts'
import { Dip } from '../ui/dip.ts'
import { EARSHOT } from './earshot.ts'
import type { Game } from './game.ts'
import { HomeKey, type Needs as HomeKeyNeeds } from './input/home.ts'
import { sound, ui } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'clock'
    | 'driver'
    | 'emotes'
    | 'eye'
    | 'figure'
    | 'input'
    | 'people'
    | 'playing'
    | 'setBuilding'
    | 'showMap'
    | 'sim'
    | 'stage'
    | 'start'
    | 'together'
    | 'view'
    | 'voyage'
  >
> &
  Pick<Game, 'fly' | 'pitch' | 'yaw' | 'zoom'>
/** And what its parts need, which it only hands on. */
type Whole = Needs & HomeKeyNeeds

/** Seconds: when the view begins to dim and how long that takes, how long it stays so once we are there, and how long it takes to clear. */
const DIM = 0.24,
  CLOSES = 0.22,
  HOLDS = 0.05,
  OPENS = 0.3
/** How much of somebody else's going is heard, right beside them. */
const THEIRS = 0.5
const smooth = (k: number) => {
  const x = Math.max(0, Math.min(1, k))
  return x * x * (3 - 2 * x)
}
const _at = new Vector3()

/** Back to the start: the buttons and the keys for it, and what is seen and heard when we go or somebody else does. */
export class Homewards {
  private readonly g: Needs
  private readonly columns: Columns
  private readonly dip = new Dip()
  readonly key: HomeKey
  /** The trips that are being shown, and whether each has come down. */
  private readonly shown = new Map<number, { trip: Trip; down: boolean }>()

  constructor(game: Whole) {
    this.g = game
    this.key = new HomeKey(game)
    this.columns = new Columns(game.stage.scene)
    ui.add(this.dip.root)
    game.sim.build.listeners.push(e => {
      if (e.type === 'home' && (e.by ?? 0) === game.together.myId && this.trips.has(game.together.myId)) this.leave()
    })
  }
  private get trips() {
    return this.g.sim.homeward.trips
  }
  /** Whether we are on our way ourselves, and nothing is to be pressed. */
  get busy() {
    return this.g.sim.homeward.away(this.g.together.myId)
  }
  /** What is in the way of going now, or an empty string. */
  get why() {
    const { sim, together, driver } = this.g
    if (!sim.homeward.here) return ''
    return sim.homeward.refuses({ id: together.myId, seat: driver.machine?.seat ?? null })
  }
  /** Goes, if nothing is in the way. What is in the way is said at once, over an open menu too. */
  go() {
    if (!this.g.sim.homeward.here || this.busy) return
    const { why } = this
    if (why) {
      ui.toast(why)
      sound.deny()
      return
    }
    if (!this.g.playing) this.g.start()
    this.g.together.do({ do: 'home' })
  }
  /** Lets go of everything here, as somebody does who gets out and stops building. */
  private leave() {
    const g = this.g
    g.driver.leave(false)
    g.showMap(false)
    g.setBuilding(false)
    g.fly = null
    g.voyage.forget()
    g.emotes.stop()
    g.input.keys.clear()
  }
  warm(on: boolean) {
    if (this.g.sim.homeward.here) this.columns.warm(on)
  }
  /** Whether nothing of somebody is to be seen now, so that no name hangs in the air. */
  hidden(id: number) {
    const s = this.shown.get(id)
    return !!s && this.gone(s.trip) >= 1
  }
  /** From 0, somebody is all there, to 1, they are not. */
  private gone(t: Trip) {
    const { now } = this.g.sim.homeward
    return t.came === null ? smooth((now - t.left) / TAKEN) : 1 - smooth((now - t.came - 0.14) / (DOWN - 0.2))
  }
  /** After the view has been placed, and before anybody is drawn. */
  frame(dt: number) {
    const { trips } = this,
      { sim, together, people, figure, playing } = this.g,
      me = together.myId
    this.key.frame()
    ui.homeButton.show(sim.homeward.here, this.key.asks, this.key.letter)
    this.columns.update(playing || together.shared ? dt : 0)
    if (!trips.size && !this.shown.size) return
    for (const [id, trip] of trips) {
      const own = id === me,
        who = own ? sim.character : sim.others.get(id),
        drawn = own ? figure : people.figure(id)
      if (!who || !drawn) continue
      let s = this.shown.get(id)
      if (s?.trip !== trip) {
        this.shown.set(id, (s = { trip, down: false }))
        this.columns.start(drawn.root.position, drawn.root.rotation.y, drawn.wears ?? startLook(), true)
        this.hear('go', drawn.root.position, own)
      }
      if (!s.down && trip.came !== null) {
        s.down = true
        if (own) this.arrive()
        this.columns.start(_at.copy(who.pos), startOf(sim.terrain).yaw, drawn.wears ?? startLook(), false)
        this.hear('come', who.pos, own)
      }
      this.pose(drawn, trip, own)
    }
    for (const id of [...this.shown.keys()])
      if (!trips.has(id)) {
        this.shown.delete(id)
        const drawn = id === me ? figure : people.figure(id)
        if (drawn) this.whole(drawn, id === me)
      }
    const mine = trips.get(me)
    this.dip.set(mine && playing ? this.dusk(mine) : 0)
  }
  private pose(drawn: Figure, trip: Trip, own: boolean) {
    const gone = this.gone(trip),
      // Seconds since they were whole again, or less than 0 while they still come down.
      since = trip.came === null ? -1 : this.g.sim.homeward.now - trip.came - DOWN + 0.06
    // Only the view may show our own figure, and here it is only ever hidden.
    if (own) drawn.root.visible &&= gone < 1
    else drawn.root.visible = gone < 1
    drawn.over = (_, body) => (since > 0 ? settle(body, since) : drawIn(body, gone))
  }
  private whole(drawn: Figure, own: boolean) {
    drawn.over = null
    drawn.unbent()
    if (!own) drawn.root.visible = true
  }
  private dusk(t: Trip) {
    const { now } = this.g.sim.homeward
    return t.came === null
      ? smooth((now - t.left - DIM) / Math.min(CLOSES, PUT - DIM))
      : 1 - smooth((now - t.came - HOLDS) / OPENS)
  }
  /** We stand at the start: look where a new player looks. */
  private arrive() {
    const g = this.g,
      { yaw, pitch } = startOf(g.sim.terrain)
    g.yaw = yaw
    g.pitch = pitch
    g.zoom = 1
    g.view.looked = g.clock
    g.input.keys.clear()
  }
  private hear(what: 'go' | 'come', at: Vector3, own: boolean) {
    const near = own ? 1 : THEIRS * Math.max(0, 1 - at.distanceTo(this.g.eye) / EARSHOT) ** 1.5
    if (near) sound.homeward(what, near)
  }
}
