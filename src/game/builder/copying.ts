import { pieceAt } from '../../core/blueprints.ts'
import { def } from '../../core/catalog.ts'
import { givenBy, type BoardSpec } from '../../core/puzzles/board.ts'
import type { Builder } from '../builder.ts'
import { sound, ui } from '../page.ts'
import { decide } from './turning.ts'

/** Which piece of a whole building we point at, and where it is. */
export function wholePiece(b: Builder) {
  const { aim } = b,
    n = aim?.building,
    foot = n === undefined ? null : b.game.sim.terrain.plan(n)
  if (!aim || !foot) return null
  const list = foot.pieces,
    back = foot.quat.clone().invert(),
    piece = pieceAt(list, aim.point.clone().addScaledVector(aim.normal, -0.03).sub(foot.pos).applyQuaternion(back)),
    p = list[piece]
  b.chip = { building: n!, piece }
  return {
    def: p.def,
    color: p.color,
    pos: p.pos.clone().applyQuaternion(foot.quat).add(foot.pos),
    quat: foot.quat.multiply(p.quat),
  }
}
/** Takes one like what you point at in hand: its kind, its color and the way it is turned. */
export function copy(b: Builder) {
  if (!b.game.building || b.game.driver.machine || b.game.workshop?.jig) return
  const l = b.aim?.link,
    stone = l && b.game.sim.puzzles.stoneOf(l.part)
  if (l && b.game.rigging.copy(l.part)) return
  if (stone) {
    dye(b, stone.pair.color, stone.wall.spec as BoardSpec)
    return
  }
  const source = l ? { def: l.part.def.id, color: l.part.color, quat: l.quat } : wholePiece(b)
  if (!source) return
  b.game.toolbox.hold(source.def, source.color)
  if (!def(source.def).wheel) {
    b.orientation.copy(source.quat)
    decide(b, source.def)
  }
  b.game.toolbox.remember()
  ui.setColor(source.color)
  b.game.toolbox.showSlots()
  sound.tick()
}
/** A stone of a wall cannot be had, so it gives its color: to the flat piece in hand as it is turned, or else to the wall's own piece. Again, it gives the wall's next piece. */
function dye(b: Builder, color: number, spec: BoardSpec) {
  const { toolbox } = b.game,
    held = toolbox.held
  toolbox.hold(givenBy(spec, color, held), color)
  toolbox.remember()
  ui.setColor(color)
  toolbox.showSlots()
  sound.tick()
}
