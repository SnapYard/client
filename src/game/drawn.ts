import type { Material } from 'three'
import type { Assets } from '../render/assets.ts'
import { EagleRenderer } from '../render/eagle.ts'
import { Harpoons } from '../render/harpoons.ts'
import { Signal } from '../render/lookout.ts'
import { WormRenderer } from '../render/worms.ts'
import type { Game } from './game.ts'
import { ISLAND, sound } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'effects' | 'eye' | 'figure' | 'input' | 'playing' | 'sim' | 'stage'>>

/** Something that is only drawn, on the islands that have it. */
export interface Drawn {
  /** What the sun's shadows and the reflections of the sky are added to. */
  readonly materials: readonly Material[]
  /** Draws it once behind the opening screen, so that its shaders are ready before the player moves. */
  first?(): void
  /** Draws it in every frame. No seconds go by for it while the world stands still. */
  update(seconds: number): void
}
/** Makes it on an island that has it. The effects and the figure are made later, so only `first` and `update` may ask for them. */
type Kind = (game: Needs, assets: Assets) => Drawn | null

/** The worms, and what is heard of them: one that breaks through the sand, and the ride on its back. */
const worms: Kind = (game, assets) => {
  if (!ISLAND.worms) return null
  const w = new WormRenderer(game.sim, assets, game.stage.scene)
  return {
    materials: w.materials,
    first: () => void w.update(0, game.effects),
    update(seconds) {
      const breach = w.update(seconds, game.effects, game.stage.camera)
      sound.ride(game.sim.character.perch, game.playing, breach)
    },
  }
}
/** What moves at the lookout, and the drum that is heard when it is struck. */
const lookout: Kind = (game, assets) => {
  const { sim } = game,
    tower = sim.worms.lookout
  if (!tower) return null
  const s = new Signal(tower, assets, game.stage.scene)
  return {
    materials: s.materials,
    first: () => void s.update(sim.time, game.eye, game.input.wing),
    update() {
      if (!s.update(sim.time, game.eye, game.input.wing) || !game.playing) return
      const volume = 1 - sim.character.pos.distanceTo(tower.drum) / 78
      if (volume > 0) sound.drum(volume)
    },
  }
}
const harpoons: Kind = (game, assets) => {
  if (!ISLAND.worms) return null
  const h = new Harpoons(assets, game.stage.scene)
  return {
    materials: h.materials,
    update: seconds => h.update(game.sim.character, game.sim, game.figure, game.effects, seconds),
  }
}
const eagles: Kind = (game, assets) => {
  if (!ISLAND.eagles) return null
  const e = new EagleRenderer(game.sim, assets, game.stage.scene)
  return { materials: e.materials, first: () => e.update(), update: () => e.update(game.stage.camera) }
}

/** Every kind, in the order in which they are made and drawn. A new one is a line here. */
const KINDS: Kind[] = [worms, lookout, harpoons, eagles]
/** Makes what this island has of them. */
export const drawnOn = (game: Needs, assets: Assets) => KINDS.flatMap(make => make(game, assets) ?? [])
