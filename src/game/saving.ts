import type { Game } from './game.ts'
import { Mine } from './mine.ts'
import { ISLAND, page, settings, sound, ui, visit, wardrobe, WORLD } from './page.ts'
import { band } from './party.ts'
import { kept as isKept } from './realm-party.ts'
import { type Place, read, startAfterTravel, unsaved, write, writePlace } from './store.ts'
import { firstSlots, slots } from './toolbox.ts'

// Saving the island we are on, and leaving it for another, which saves it first.

/** What saving needs of the game. */
type Needs = Readonly<Pick<Game, 'driver' | 'sanctuary' | 'sim' | 'yaw' | 'yard'>> & Pick<Game, 'idle'>
/** What leaving needs of it. */
type Leaving = Readonly<Pick<Game, 'driver' | 'kept' | 'save'>>

const mine = new Mine({ settings, look: wardrobe.look, outfits: wardrobe.saved })

/** Another island is a fresh start of the whole game, with this one saved first. */
export function travel(game: Leaving, to: string, play: boolean) {
  if (to === WORLD) return
  game.driver.leave()
  if (band) {
    if (!game.kept('your party can’t change islands')) return
    void band.take(to).then(on => {
      if (!on) ui.toast('Your party can’t be reached. Try again in a moment')
    })
    return
  }
  page.going = to
  if (game.save()) {
    if (play) startAfterTravel(to)
    location.reload()
  } else {
    page.going = WORLD
    ui.toast(
      'This browser could not save this island, so you can’t leave it. Delete a saved build to make room, or allow this site to keep data',
      8,
    )
  }
}
/** Saves before our party leaves this island. Where that does not work it says why nobody goes, unless nothing here is kept anyway. */
export function kept(game: Pick<Game, 'save'>, so: string) {
  if (game.save() || !isKept(ISLAND)) return true
  ui.toast(unsaved(so), 9)
  sound.deny()
  return false
}
/** Whether it worked. */
export function save(game: Needs) {
  const own = { settings, look: wardrobe.look, outfits: wardrobe.saved },
    ours = mine.over(read(), own),
    done = (worked: boolean) => mine.kept(own, worked)
  // Somebody else's island is theirs to keep. Only our own things are saved, on top of whatever is there.
  // The pieces for a match are not ours to keep.
  if (visit) return done(write({ ...read(), ...(ISLAND.match || ISLAND.engineering ? {} : { slots }), ...ours }))
  if (game.sim.engineering) {
    const book: Place = { engineering: game.sim.engineering.book() },
      rest = { slots: read().slots ?? firstSlots, ...ours }
    const ok = done(writePlace(WORLD, book, { world: page.going, ...rest }, game.idle))
    game.idle ||= ok
    return ok
  }
  const fight = !!(ISLAND.match || ISLAND.battle || ISLAND.football)
  if (fight) return done(write({ ...read(), ...(band ? {} : { world: page.going }), ...ours }))
  const now: Place = {
    build: game.sim.build.save(),
    stocked: game.yard.stocked,
    at: game.sanctuary?.traveler.safePlace() ?? game.sim.character.pos.toArray(),
    yaw: game.yaw,
    seat: game.driver.machine?.seat?.id,
  }
  const ok = done(writePlace(WORLD, now, { world: page.going, slots, ...ours }, game.idle))
  game.idle ||= ok
  return ok
}
