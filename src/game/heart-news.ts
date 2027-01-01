import { words } from '../ui/device.ts'
import type { Game } from './game.ts'
import { map, ui } from './page.ts'
import { discover, found } from './store.ts'

/** What is remembered of it, beside the finds. */
const KEY = 'pip-heart'
/** Seconds on foot on Green Isle, with nothing else said, before it is told. */
const CALM = 1.5

let known = found(KEY),
  calm = 0

/** Whoever has opened the Heart need not be told how. */
export function knowsHeart() {
  if (!known) discover(KEY)
  known = true
}
/** Tells somebody who brought a companion home from The Lost Heart, once, where to change and rebuild it. `name` is that of a companion that is here. */
export function heartNews(
  g: Readonly<Pick<Game, 'building' | 'driver' | 'firstSteps' | 'playing'>>,
  { home: name }: { readonly home?: string },
  dt: number,
) {
  if (known) return
  const quiet =
    !!name &&
    g.playing &&
    !g.building &&
    !g.driver.machine &&
    !g.firstSteps.teaching &&
    !map.isOpen &&
    !ui.panelOpen &&
    !ui.toasting
  calm = quiet ? calm + dt : 0
  if (calm < CALM) return
  knowsHeart()
  ui.toast(
    words(
      `Press I to open ${name}’s Heart. Change or rebuild ${name} there.`,
      `Tap the button with ${name}’s Heart to change or rebuild ${name}.`,
    ),
    9,
  )
}
