import { freeBerth, marineKit, mooring } from '../core/boatyard.ts'
import { Plan, type Kit } from '../core/kit.ts'
import { alignKit, examples, liftSpot, outsideSpot, fitsGarage } from '../core/showroom.ts'
import type { Assets } from '../render/assets.ts'
import { Studio } from '../render/showroom.ts'
import { Gallery } from '../ui/showroom.ts'
import type { Game } from './game.ts'
import { page, ui } from './page.ts'
import { readKits } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'clock'
    | 'driver'
    | 'input'
    | 'kits'
    | 'lock'
    | 'playing'
    | 'setBuilding'
    | 'sim'
    | 'stage'
    | 'start'
    | 'together'
    | 'toolbox'
    | 'view'
    | 'voyage'
  >
> &
  Pick<Game, 'pitch' | 'yaw'>

/** The gallery belongs to the page. Selecting a build is a preview, with the ordinary stamp action doing the work. */
export class Showroom {
  private readonly game: Needs
  private readonly assets: Assets
  private gallery: Gallery | null = null
  private studio: Studio | null = null
  private starters: Kit[] | null = null
  private opening = false

  constructor(game: Needs, assets: Assets) {
    this.game = game
    this.assets = assets
  }
  get active() {
    return !!this.gallery
  }
  open() {
    if (this.active || this.opening) return
    if (!this.assets.partsReady) {
      void this.fetch()
      return
    }
    const game = this.game
    ui.showingBuilds = true
    ui.kits = readKits()
    game.input.keys.clear()
    game.input.buttons.fill(false)
    game.builder.holding = 0
    game.input.releasePointer()
    this.studio = new Studio(game.stage.renderer, this.assets, game.stage.environment)
    this.gallery = new Gallery(this.studio, {
      close: () => this.close(true),
      saved: () => ui.kits,
      starters: () => (this.starters ??= examples(game.sim)),
      thumb: k => page.thumbs!.get(k, 0),
      duplicate: (k, n) => game.kits.duplicate(k, n),
      rename: (k, n) => game.kits.rename(k, n),
      forget: k => game.kits.forget(k),
      place: (k, save) => this.place(k, save),
      destination: (k, starter) => this.destination(k, starter),
    })
    this.gallery.open()
  }
  /** On a battle island the pieces come only when they are first wanted. */
  private async fetch() {
    const { playing } = this.game
    this.opening = true
    const slow = window.setTimeout(() => ui.toast('Loading your garage', 60), 250)
    try {
      await this.assets.ensureParts()
      ui.hush()
    } catch {
      ui.toast('The garage could not load. Check your connection and try again', 5)
    } finally {
      clearTimeout(slow)
      this.opening = false
    }
    // Whoever has started playing meanwhile is not pulled out of it, and nothing opens once the island has closed.
    if (this.assets.partsReady && this.game.playing === playing && !this.game.together.over) this.open()
  }
  draw() {
    this.studio?.draw()
    this.gallery?.thumbnails()
  }
  private close(back: boolean) {
    this.gallery?.close()
    this.studio?.dispose()
    this.gallery = null
    this.studio = null
    ui.showingBuilds = false
    if (back && this.game.playing && !ui.panelOpen) this.game.lock()
  }
  private destination(kit: Kit, starter = false) {
    const { sim, driver } = this.game
    const island = sim.terrain.island.name
    if (sim.match || sim.battle || sim.football)
      return { action: '', hint: 'Open a building island to put this on a lift.' }
    if (driver.machine || sim.character.seat) return { action: '', hint: 'Get out of your vehicle to place a build.' }
    const pier = this.game.voyage.pier()
    if (pier && marineKit(kit))
      return freeBerth(sim, pier) === undefined
        ? { action: '', hint: 'Move a boat to free up a berth.' }
        : { action: 'Put at pier', hint: 'Preview on the water' }
    const plan = new Plan(kit, alignKit(kit, 0)),
      outside = !fitsGarage(plan)
    return {
      action: outside ? 'Build outside' : 'Put on lift',
      hint: (starter ? 'Saves a copy · ' : 'Preview on ') + island,
    }
  }
  private place(kit: Kit, save: boolean) {
    const game = this.game,
      { sim } = game
    const destination = this.destination(kit)
    if (!destination.action) return destination.hint
    const pier = game.voyage.pier()
    const dock = pier && marineKit(kit) ? mooring(pier, kit, freeBerth(sim, pier), sim.terrain) : null
    const lift = dock ? null : liftSpot(sim, kit)
    const at = dock
      ? { x: dock.base.x, z: dock.base.z, turns: dock.plan.turns }
      : (lift ?? outsideSpot(sim, kit, game.yaw))
    if (!at) return 'No clear ground nearby. Move to an open area first.'
    if (save) {
      let name = kit.name
      for (let n = 2; ui.kits.some(k => k.name.toLowerCase() === name.toLowerCase()); n++) name = kit.name + ' ' + n
      const next = game.kits.duplicate(kit, name)
      if (!next) return 'This browser has no room to save a copy.'
      kit = next
    }
    this.close(false)
    if (!game.playing) game.start()
    else if (!ui.panelOpen) game.lock()
    game.setBuilding(true)
    const me = sim.character.pos
    game.yaw = Math.atan2(me.x - at.x, me.z - at.z)
    game.pitch = dock ? -0.53 : lift ? -0.28 : -0.23
    game.view.looked = game.clock
    game.toolbox.pick(kit, 0, false)
    game.kits.pin(kit, at)
    ui.toast(
      dock
        ? 'Place at the pier, then launch'
        : lift
          ? 'Place on the garage lift'
          : 'Choose a spot and place your build',
    )
    return ''
  }
}
