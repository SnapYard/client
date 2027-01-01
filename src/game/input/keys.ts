import type { FlyKey } from '../../core/build.ts'
import type { Game } from '../game.ts'
import type { Modifiers } from '../input.ts'
import { keysWindow, map, sound, ui } from '../page.ts'
import { ASK_U } from './home.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'building'
    | 'dressing'
    | 'driver'
    | 'escape'
    | 'eye'
    | 'firstSteps'
    | 'homeward'
    | 'input'
    | 'kits'
    | 'setBuilding'
    | 'showMap'
    | 'sanctuary'
    | 'sim'
    | 'together'
    | 'toolbox'
    | 'voyage'
  >
> &
  Pick<Game, 'fly'>

type Key = (game: Needs, e?: Modifiers) => void

const find: Key = game => game.toolbox.togglePanel(true),
  remove: Key = game => game.builder.remove(),
  /** In the window of the flying keys, walking keys choose which one to set. */
  flying =
    (k: FlyKey): Key =>
    () => {
      if (keysWindow.isOpen) keysWindow.key = keysWindow.key === k ? null : k
    }

/**
 * What each key does, by its place on a US keyboard. A new key is a line here.
 * `Input.press` comes first: it has 1 to 9, and lets football, the workshop, matches and battles take theirs.
 */
export const KEYS: Partial<Record<string, Key>> = {
  Tab: find,
  Slash: find,
  KeyQ: game => {
    if (!game.driver.machine) game.builder.turn(-1)
  },
  KeyE: game => {
    if (!game.driver.machine) game.builder.turn(1)
  },
  ArrowUp: (game, e) => game.builder.arrow(0, -1, e),
  ArrowDown: (game, e) => game.builder.arrow(0, 1, e),
  ArrowLeft: (game, e) => game.builder.arrow(-1, 0, e),
  ArrowRight: (game, e) => game.builder.arrow(1, 0, e),
  KeyT: game => game.builder.stand(),
  KeyO: game => game.dressing.dress(true),
  KeyR: game => {
    if (game.driver.machine) game.driver.flip()
    else {
      game.builder.straighten()
      game.kits.faceAway()
      sound.tick()
    }
  },
  KeyX: (game, e) => {
    if (e?.shiftKey && game.builder.building !== undefined) game.builder.raze()
    else game.builder.remove()
  },
  Space: game => game.input.tapSpace(),
  KeyB: game => {
    if (game.driver.machine) game.driver.balloons(game.driver.machine)
    else game.setBuilding(!game.building)
  },
  KeyC: game => {
    if (game.driver.machine) game.driver.service(true)
    else game.builder.copy()
  },
  Backspace: remove,
  Delete: remove,
  KeyF: game => game.driver.use(),
  KeyH: game => {
    if (!game.voyage.use('H')) game.driver.buildInBay(true)
  },
  KeyG: game => {
    if (game.driver.machine) game.driver.service()
    else if (!game.voyage.use('G')) game.builder.jack()
  },
  KeyU: game => {
    // Home's letter, wherever no boat waits for it.
    if (!game.voyage.use('U')) game.homeward.key.press(ASK_U)
  },
  KeyP: (game, e) => {
    e?.preventDefault?.()
    if (!game.driver.machine) game.kits.pack()
  },
  KeyZ: (game, e) => {
    if (!game.building || game.driver.machine) return
    game.together.do({ do: e?.shiftKey ? 'redo' : 'undo' }, why => {
      if (!why) sound.pull()
    })
  },
  KeyY: game => {
    if (game.building && !game.driver.machine) game.together.do({ do: 'redo' })
  },
  KeyI: game => game.sanctuary?.traveler.menu(),
  KeyM: game => game.showMap(),
  KeyJ: game => {
    if (!game.driver.machine) {
      // Again for a companion that one is watching. To somebody who builds or walks about it is no key.
      if (game.sanctuary?.traveler.watched) game.sanctuary.traveler.toss()
      return
    }
    game.showMap(false)
    keysWindow.toggle()
    sound.tick()
  },
  Digit0: game => {
    if (game.driver.machine && keysWindow.isOpen && keysWindow.key) game.driver.setKey(null)
  },
  KeyW: flying('w'),
  KeyA: flying('a'),
  KeyS: flying('s'),
  KeyD: flying('d'),
  Home: game => game.homeward.key.press(),
  Enter: game => game.firstSteps.enter(),
  NumpadEnter: game => game.firstSteps.enter(),
  KeyV: game => {
    if (map.isOpen && game.sim.terrain.piers.length) {
      game.voyage.toPier()
      return
    }
    game.fly = game.fly || game.driver.machine ? null : game.eye.clone()
    ui.toast(game.fly ? 'Camera flying: E is up, Q is down' : 'Camera following')
  },
  Escape: game => game.escape(),
}
