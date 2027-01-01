import * as THREE from 'three'
import { def } from '../core/catalog.ts'
import type { Sim } from '../core/sim.ts'
import type { Assets } from '../render/assets.ts'
import { Arrivals } from './arrivals.ts'
import { BattleRenderer } from '../render/battle.ts'
import { CourseRenderer } from '../render/course.ts'
import { Effects } from '../render/effects.ts'
import { Workshop } from './workshop.ts'
import { Works } from '../render/engineering/yard.ts'
import { Figure } from '../render/figure.ts'
import { partMaterials, PartsRenderer, Thumbnails } from '../render/parts.ts'
import { People } from '../render/people.ts'
import { Portraits } from '../render/portraits.ts'
import { SiegeRenderer } from '../render/siege.ts'
import { Stage } from '../render/stage.ts'
import type { Surface } from '../render/surface.ts'
import { WorldRenderer } from '../render/world.ts'
import { device } from '../ui/device.ts'
import type { Settings } from '../ui/ui.ts'
import { Above } from './above.ts'
import { Placing } from './placing.ts'
import { Target } from './target.ts'
import { Board } from './board.ts'
import { Builder } from './builder.ts'
import { type Drawn, drawnOn } from './drawn.ts'
import { Dressing } from './dressing.ts'
import { SandPilots } from './lookout.ts'
import { Voyage } from './voyage.ts'
import { VoyageGate } from './sanctuary.ts'
import { Driver } from './driver.ts'
import { FootballGame } from './football.ts'
import { Fighting } from './fighting.ts'
import { FirstSteps } from './first-steps.ts'
import { Forts } from './forts.ts'
import { Homewards } from './homeward.ts'
import { Hints } from './hints.ts'
import { Rigging } from './rigging.ts'
import { Gestures } from './emotes.ts'
import { Input } from './input.ts'
import { Showroom } from './showroom.ts'
import { Kits } from './kits.ts'
import { Matching } from './matching.ts'
import { News } from './news.ts'
import { friends, keysWindow, map, page, settings, sound, ui, visit, wardrobe } from './page.ts'
import { photograph } from './reporting.ts'
import { Plan } from './plan.ts'
import { Runs } from './runs.ts'
import { Show } from './show.ts'
import { kept, save, travel } from './saving.ts'
import { Sight } from './sight.ts'
import { Sling } from './sling.ts'
import { Together } from './together.ts'
import { slots, Toolbox } from './toolbox.ts'
import { Touch } from './touch.ts'
import { View } from './view.ts'
import { Yard } from './yard.ts'

const _v1 = new THREE.Vector3(),
  _idQ = new THREE.Quaternion()

/** The game itself: the world, what draws it, and the frame that moves it. Every other job has a class of its own, and each of those leads back here as `game`. */
export class Game {
  readonly sim: Sim
  readonly stage: Stage
  readonly stadium: FootballGame | null
  readonly parts: PartsRenderer
  readonly world: WorldRenderer
  readonly figure: Figure
  /** Sees to it that our own figure never hides what we build. */
  readonly sight: Sight
  readonly works: Works | null
  readonly workshop: Workshop | null
  readonly people: People
  readonly effects: Effects
  readonly pilots: SandPilots | null
  /** Creatures and the like, on the islands that have them. */
  readonly drawn: readonly Drawn[]
  readonly catapults: SiegeRenderer | null
  readonly gates: CourseRenderer | null
  readonly war: BattleRenderer | null
  /** The color of dust and dry ground. */
  readonly dust = new THREE.Color(0xc9b48a)
  yaw = 0
  pitch = -0.2
  zoom = 1
  fly: THREE.Vector3 | null = null
  playing = false
  /** Building shows the pieces and tools; otherwise you just walk, drive and drop things off jacks. */
  building = true
  readonly eye = new THREE.Vector3()
  clock = 0
  /** Frames a second lately. */
  fps = 0
  /** Seconds until it saves itself again. */
  saveIn = 8
  private escaped = -1
  private begun = false
  /** Whether nothing has happened on the island since it was opened or last saved. */
  idle = true
  readonly view: View
  readonly dressing: Dressing
  readonly builder: Builder
  readonly showroom: Showroom
  readonly kits: Kits
  readonly sanctuary?: VoyageGate
  readonly voyage = new Voyage(this)
  readonly driver = new Driver(this)
  readonly toolbox = new Toolbox(this)
  readonly touch = new Touch(this)
  readonly input = new Input(this)
  readonly emotes = new Gestures(this)
  readonly fighting = new Fighting(this)
  readonly news = new News(this)
  readonly matching = new Matching(this)
  readonly forts: Forts
  /** The full screen plot that fingers build a fort on. */
  readonly board = new Board(this)
  /** The map from above that fingers fire a catapult on. */
  readonly sling = new Sling(this)
  /** A battle seen from above, for fingers. */
  readonly above = new Above(this)
  /** The enemy that attacks go at, once one is picked. */
  readonly target = new Target(this)
  /** A snare that waits to be told where. */
  readonly placing = new Placing(this)
  /** The castle's defenses and what they cost. */
  readonly plan = new Plan(this)
  readonly runs = new Runs(this)
  /** Back to the start of an open world. */
  readonly homeward: Homewards
  /** What somebody new to a world is shown: off the jack, in, and away. */
  readonly firstSteps: FirstSteps
  readonly together = new Together(this)
  readonly hints = new Hints(this)
  readonly rigging = new Rigging(this)
  readonly show = new Show(this)
  readonly yard = new Yard(this)
  /** Fetches what destinations look like close by, after the start. */
  readonly arrivals: Arrivals

  constructor(assets: Assets, sim: Sim, surface: Surface) {
    this.sim = sim
    this.view = new View(this)
    this.stage = new Stage(surface, assets)
    const { scene } = this.stage,
      materials = partMaterials(assets)
    this.world = new WorldRenderer(sim, assets, scene)
    if (sim.terrain.island.sanctuary)
      this.sanctuary = new VoyageGate(this, sim.terrain.island.sanctuary, assets, materials)
    this.works = sim.engineering ? new Works(assets, this.stage, materials, sim) : null
    this.parts = new PartsRenderer(sim, assets, scene, materials)
    this.pilots = sim.worms.lookout ? new SandPilots(sim.worms.lookout) : null
    this.drawn = drawnOn(this, assets)
    this.catapults = sim.match ? new SiegeRenderer(sim.match, assets, scene) : null
    this.gates = sim.courses.list.length ? new CourseRenderer(sim.courses, assets, scene) : null
    this.runs.boards()
    this.dressing = new Dressing(this, assets)
    this.people = new People(sim, assets, this.stage)
    this.figure = new Figure(assets, scene)
    this.figure.wear(wardrobe.look)
    this.sight = new Sight(this)
    this.effects = new Effects(scene, sim.terrain.roofs)
    this.war = sim.battle ? new BattleRenderer(sim.battle, this.figure, assets, this.stage) : null
    this.stadium = sim.football ? new FootballGame(this, assets) : null
    this.builder = new Builder(this, assets)
    this.showroom = new Showroom(this, assets)
    this.kits = new Kits(this, assets)
    this.forts = new Forts(this)
    this.stage.air = this.world.air
    this.arrivals = new Arrivals(this, assets)
    this.homeward = new Homewards(this)
    this.stage.adopt([
      ...Object.values(materials),
      ...this.world.materials,
      ...(this.works?.materials ?? []),
      ...this.drawn.flatMap(d => d.materials),
      ...(this.catapults?.materials ?? []),
      ...(this.gates?.materials ?? []),
      ...(this.war?.materials ?? []),
      ...(this.stadium?.view.materials ?? []),
      ...this.figure.materials,
      ...(this.sanctuary?.traveler.materials ?? []),
    ])
    this.voyage.setup(assets)
    this.stage.setQuality(settings.quality, device.touch)
    page.thumbs = new Thumbnails(this.stage.renderer, assets, this.stage.environment)
    page.photos = new Portraits(this.stage.renderer, assets, this.stage.environment)
    this.workshop = sim.engineering ? new Workshop(this, { thumbs: page.thumbs, photos: page.photos }) : null
    sim.build.rules.breakage = settings.breakage || !!sim.match
    this.show.listen()
    this.yard.populate()
    this.firstSteps = new FirstSteps(this)
    this.input.bind()
    if (visit) this.together.visit(visit)
    ui.setColor(slots[0].color)
    if (!sim.battle && !sim.football && !sim.engineering) ui.hotbar(slots, this.toolbox.slot)
    this.view.camera(1)
  }

  /**
   * Says what nobody asked about: where there is to go, what that is in the sky. Somebody who is fitting a piece is not
   * interrupted: one who has it in hand and sees where it would go. Neither is a message that is up. Somebody who is only
   * in building mode is told, or a new player, who starts in it, would never hear where there is to go. It gives false for
   * not now, and whoever has it to say asks again while it is still true.
   */
  pointOut(text: string, seconds?: number) {
    const { snap } = this.builder,
      fitting = this.building && !this.driver.machine && !!snap && snap.action !== 'none'
    if (fitting || ui.toasting) return false
    ui.toast(text, seconds)
    return true
  }
  /** `say` is whether a message tells of it. */
  setBuilding(on: boolean, say = true) {
    if ((this.sim.engineering && on && !this.workshop?.jig) || on === this.building || this.driver.machine) return
    this.building = on
    if (!on) this.sim.character.drop()
    ui.building(on)
    sound.tick()
    if (say && !device.touch && !this.sim.engineering) ui.toast(on ? 'Building' : 'Not building')
  }
  /** Opens or closes the map. You can keep moving with it open. */
  showMap(on = !map.isOpen) {
    if (this.workshop) {
      if (on && this.playing) this.workshop.map()
      return
    }
    if ((on && !this.playing) || on === map.isOpen) return
    map.toggle(on)
    if (this.sim.terrain.piers.length) {
      if (on) this.input.releasePointer()
      else this.lock()
    }
    sound.tick()
  }
  /** Esc puts the held piece away first; with empty hands it opens the menu. */
  escape() {
    if (this.clock - this.escaped < 0.3) return // one press can arrive as both a key and a pointer unlock
    this.escaped = this.clock
    if (this.workshop?.back()) return
    if (this.plan.on) {
      this.plan.toggle(false)
      return
    }
    if (map.isOpen || keysWindow.isOpen) {
      this.showMap(false)
      keysWindow.toggle(false)
      this.lock()
    } else if ((this.toolbox.held || this.toolbox.kit) && !this.driver.machine) this.toolbox.putAway()
    else this.pause()
  }
  start() {
    sound.start()
    // Fingers walk until they press Build, which is a screen of its own.
    if (device.touch && !this.begun && !this.sim.match && this.building) {
      this.building = false
      ui.building(false)
    }
    this.begun = true
    this.escaped = -1
    this.playing = true
    ui.playing(true)
    this.workshop?.start()
    this.sanctuary?.arrive()
    this.lock()
  }
  get inLobby() {
    return (
      this.sim.football?.field.phase === 'lobby' ||
      this.sim.battle?.phase === 'lobby' ||
      this.sim.match?.phase === 'lobby'
    )
  }
  /** The lineup and the results have buttons for a mouse as well as fingers. */
  get choosing() {
    const phase = this.sim.battle?.phase
    return (
      !!this.sanctuary?.traveler.open ||
      !!this.workshop?.open ||
      !!this.stadium ||
      !!this.voyage.duty?.talking ||
      this.inLobby ||
      phase === 'won' ||
      phase === 'lost' ||
      phase === 'drawn' ||
      this.sim.match?.phase === 'over'
    )
  }
  /** Takes the mouse for looking around. Fingers need no such thing, and some phones have no such call. */
  lock() {
    if (device.touch || this.choosing || ui.wheel.isOpen || (map.isOpen && this.sim.terrain.piers.length)) return
    const p = (document.getElementById('view') as HTMLCanvasElement).requestPointerLock?.() as unknown as
      Promise<void> | undefined
    p?.catch?.(() => {})
  }
  pause(destination: 'controls' | 'home' = 'controls') {
    if (!this.playing || this.sanctuary?.entering) return
    ui.wheel.close()
    this.emotes.stop()
    const still = photograph(this)
    map.toggle(false)
    keysWindow.toggle(false)
    this.playing = false
    this.view.menuAngle = this.yaw + 0.6
    this.input.keys.clear()
    this.input.buttons.fill(false)
    this.touch.drop()
    this.stadium?.pause()
    this.workshop?.pause()
    if (wardrobe.isOpen) this.dressing.dress(false)
    ui.closePanel()
    ui.hush()
    ui.matchOn(
      !visit &&
        (this.fighting.on ||
          (!!this.stadium && !this.inLobby) ||
          (!!this.sim.match && this.sim.match.phase !== 'lobby')),
    )
    ui.loose(this.sim.build.debris().length)
    ui.playing(false, destination === 'home' ? undefined : still)
    if (destination !== 'home' && friends.pressing) ui.showFriends()
    this.input.releasePointer()
    this.save()
  }
  apply(s: Settings) {
    this.stage.setQuality(s.quality, device.touch)
    this.sim.build.rules.breakage = s.breakage || !!this.sim.match
    this.save()
  }
  /** Another island is a fresh start of the whole game, with this one saved first. */
  travel(to: string, play = false) {
    travel(this, to, play)
  }
  /** Saves before our party leaves this island. Where that does not work it says why nobody goes, unless nothing here is kept anyway. */
  kept(so: string) {
    return kept(this, so)
  }
  /** Whether it worked. */
  save() {
    return save(this)
  }
  /** Return the owner directly to the lobby, keeping the same island and guests. */
  endMatch() {
    const match = this.sim.football ?? this.sim.battle ?? this.sim.match
    if (this.together.guest || !match) return
    match.end()
    ui.matchOn(false)
    if (!this.playing) this.start()
    sound.tick()
  }
  /** First boot frame: populates all renderers and pre-compiles Effects & Ghost shaders in one pass. */
  bootFrame() {
    if (this.stadium) {
      this.stadium.draw(1 / 60)
      this.stage.compile()
      return
    }
    this.view.camera(1 / 60)
    this.parts.update(0, this.eye)
    this.world.update(this.sim.time, 0, this.stage.camera)
    for (const d of this.drawn) d.first?.()
    this.figure.update(this.sim.character, this.sim, 0, this.pitch, false, 0)
    this.effects.prewarm(true)
    this.gates?.warm(true)
    this.homeward.warm(true)
    this.war?.update(0, this.effects, this.stage.camera)
    this.war?.warm(true)
    if (!this.sim.battle) {
      this.builder.ghost.set(def('brick-2x4'))
      this.builder.ghost.show(_v1.set(0, -999, 0), _idQ, 1, true)
      this.people.warm(wardrobe.look)
    }
    this.stage.render(1 / 60)
    this.parts.warm()
    this.war?.warmFade(true)
    this.stage.compile()
    this.war?.warmFade(false)
    this.effects.prewarm(false)
    this.gates?.warm(false)
    this.homeward.warm(false)
    this.war?.warm(false)
    if (!this.sim.battle) this.builder.ghost.hide()
  }
  frame(dt: number) {
    if (this.sanctuary?.frame(dt)) return
    const { sim } = this
    if (this.showroom.active && !this.together.shared) {
      this.showroom.draw()
      return
    }
    this.clock += dt
    this.fps += (1 / dt - this.fps) * 0.03
    if (this.stadium) {
      this.stadium.frame(dt)
      if (this.showroom.active) this.showroom.draw()
      return
    }
    this.arrivals.update(dt)
    this.driver.refresh()
    const before = sim.build.revision
    this.input.wishes(dt)
    this.fighting.command()
    if (this.playing || this.together.shared) this.together.advance(dt)
    // Release the cursor for results or a new lineup, even when a remote host ends the match.
    if (this.choosing) this.input.releasePointer()
    // A visitor can receive a rebuilt vehicle during the step. Its old physics body is gone.
    if (sim.build.revision !== before) this.driver.refresh()
    this.yaw += sim.character.turned
    sim.character.turned = 0
    this.figure.stand(sim.character, sim)
    this.matching.update(dt)
    this.board.update()
    this.sling.update(dt)
    this.plan.update()
    this.above.update(dt)
    this.target.update(dt)
    this.runs.update(dt)
    this.workshop?.update()
    this.view.camera(dt)
    this.homeward.frame(dt)
    this.placing.update()
    this.emotes.update()
    this.builder.target(dt)
    this.rigging.frame()
    this.sight.update(dt)
    this.builder.repeat()
    this.voyage.update(dt)
    this.firstSteps.update()
    this.show.frame(dt, this.driver.machine)
    if (this.showroom.active) this.showroom.draw()
  }
}
