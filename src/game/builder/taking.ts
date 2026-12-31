import type { Link } from '../../core/build.ts'
import { colorIndex } from '../../core/catalog.ts'
import type { Builder } from '../builder.ts'
import { sound, ui } from '../page.ts'

/** Takes away the piece you point at. Of a building that stands whole, it is the first to go. */
export function remove(b: Builder) {
  const l = b.aim?.link
  if (!b.game.building || b.game.driver.machine) return
  const workshop = b.game.workshop
  if (l && workshop?.jig)
    b.game.together.do({ do: 'remove', id: workshop.jig.index(l.part), benchVersion: workshop.version })
  else if (l) b.game.together.do({ do: 'remove', id: l.part.id })
  else if (b.chip) b.game.together.do({ do: 'chip', ...b.chip })
  else return
  b.game.figure.reach()
}
/** Takes all of that building away. */
export function raze(b: Builder) {
  const { building } = b
  if (building === undefined || !b.game.building || b.game.driver.machine) return
  b.game.together.do({ do: 'raze', building })
  b.game.figure.reach()
}
/** Frees the build you point at from the ground, or puts it back on its jack. */
export function jack(b: Builder) {
  const l = b.aim?.link
  if (!l || b.game.driver.machine || !b.game.building) return
  if (!l.group.fixed) lift(b, l)
  else if (!b.game.sim.build.jacksOf(l).length)
    b.game.together.do({ do: 'unground', at: [l.part.id, l.index] }, why => {
      if (!why) {
        ui.toast('Loose from the ground')
        sound.pull()
      }
    })
}
export function lift(b: Builder, l: Link) {
  b.game.together.do({ do: 'lift', at: [l.part.id, l.index], color: colorIndex('Yellow') }, why => {
    if (!why) ui.toast('Back on the jack, lost pieces restored')
  })
}
