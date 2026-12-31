import { freeToEmote, type Emote } from '../core/emotes.ts'
import { carried } from '../core/person.ts'
import { emoteYaw } from './emote-facing.ts'
import type { Game } from './game.ts'
import { keysWindow, map, music, page, settings, sound, ui, wardrobe } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'above'
    | 'board'
    | 'builder'
    | 'choosing'
    | 'driver'
    | 'fighting'
    | 'fly'
    | 'input'
    | 'lock'
    | 'pitch'
    | 'placing'
    | 'plan'
    | 'playing'
    | 'sim'
    | 'sling'
    | 'stage'
    | 'together'
    | 'touch'
    | 'yaw'
  >
>

/** Owns the pointer only while choosing. Playing an emote never locks out input. */
export class Gestures {
  private readonly game: Needs
  private requested = false
  private stopping = false
  constructor(game: Needs) {
    this.game = game
  }

  private get available() {
    const g = this.game,
      c = g.sim.character
    return (
      g.playing &&
      !g.choosing &&
      (!ui.panelOpen || ui.wheel.isOpen) &&
      !map.isOpen &&
      !keysWindow.isOpen &&
      !g.fly &&
      !g.board.on &&
      !g.plan.on &&
      !g.sling.on &&
      (!g.sim.match || g.sim.match.phase === 'build') &&
      !g.driver.machine &&
      !c.seat &&
      !carried(c) &&
      !c.gliding &&
      !c.flying &&
      !c.swimming &&
      !g.fighting.me?.down
    )
  }
  private readonly lookOf = (id: number) => {
    const { sim, together } = this.game
    const hero = sim.battle?.of(id)?.hero
    if (hero) return hero.look
    if (id === together.myId) return wardrobe.look
    return together.guest?.people.get(id)?.look ?? together.host?.guests.get(id)?.who.look
  }
  get active() {
    const g = this.game
    return !this.stopping && (this.requested || g.sim.emotes.playing.has(g.together.myId))
  }
  key(e: KeyboardEvent) {
    if (ui.wheel.isOpen) {
      ui.wheel.key(e)
      return true
    }
    if (e.code !== 'Period' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !this.available) return false
    e.preventDefault()
    if (!e.repeat) this.open(true)
    return true
  }
  open(key = false) {
    const g = this.game
    if (!this.available || ui.wheel.isOpen || !page.photos) return
    if (!g.sim.character.grounded || !freeToEmote(g.sim, g.together.myId, g.sim.character)) {
      ui.toast('Finish your move first')
      return
    }
    const look = this.lookOf(g.together.myId) ?? wardrobe.look
    if (!sound.muted) sound.emotes?.prepare(settings, look)
    g.input.keys.clear()
    g.input.buttons.fill(false)
    g.touch.drop()
    g.placing.cancel()
    g.builder.holding = 0
    g.input.releasePointer()
    ui.wheel.open(page.photos, look, key, move => {
      ui.wheel.close()
      g.lock()
      if (move === undefined) return
      if (move === null) this.stop()
      else this.play(move)
      sound.tick()
    })
    sound.tick()
  }
  private play(move: Emote) {
    const g = this.game
    // A move already under way has turned the figure: the next one starts from there.
    const stood = g.sim.emotes.playing.get(g.together.myId)?.yaw ?? g.sim.character.yaw
    const yaw = emoteYaw(g.sim, g.stage.camera, move, g.yaw, stood)
    this.requested = true
    this.stopping = false
    const pitch = move === 'point' ? Math.min(1.05, Math.max(-1.1, g.pitch)) : 0
    g.together.do({ do: 'emote', move, yaw, pitch }, why => {
      if (why) this.requested = false
    })
  }
  stop() {
    if (!this.active) return
    this.requested = false
    this.stopping = true
    this.game.together.do({ do: 'emote', move: null, yaw: 0 })
  }
  update() {
    const g = this.game,
      sim = g.sim,
      available = this.available
    const p = sim.emotes.playing.get(g.together.myId)
    if (p) this.requested = false
    else this.stopping = false
    if (ui.wheel.isOpen && !available) {
      ui.wheel.close()
      if (g.playing && !ui.panelOpen) g.lock()
    }
    const { x, z, jump } = sim.input
    if (!available || x || z || jump || g.above.shooting) this.stop()
    const dancing = sound.emotes?.frame(
      g.playing && !sound.muted ? sim : null,
      g.together.myId,
      available && !this.stopping,
      settings,
      this.lookOf,
    )
    music?.dancing(!!dancing, sound.tides?.speaking, sound.tides?.shelter.music)
    ui.wheel.show(available, !this.stopping && p ? p.move : null)
  }
}
