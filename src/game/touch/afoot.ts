import { leaping } from '../../core/battle/hero-moves.ts'
import type { Pad } from '../../ui/pads.ts'
import type { Game } from '../game.ts'
import { key, mouse, type Needs as ButtonNeeds } from './buttons.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'above' | 'fighting' | 'matching' | 'sanctuary' | 'sim'>> & ButtonNeeds

/** The buttons of a hero in a battle. */
export function fight(g: Needs): Pad[] {
  const { above, fighting, sim } = g,
    me = fighting.me!
  if (me.down) return []
  // It hits the way you slide it.
  const aims = (n: number, text: string, icon: Pad['icon']): Pad => {
    const pad = mouse(g, n, text, icon)
    return {
      ...pad,
      drag: (dx, dy) => above.slide(dx, dy),
      up: cut => {
        pad.up!(cut)
        above.release()
      },
    }
  }
  return [
    { ...aims(0, leaping(sim.battle!, me) ? 'Overhead' : 'Attack', 'sword'), kind: 'main' },
    ...(me.hero!.shield ? [] : [aims(2, me.hero!.right, 'shield')]),
    key(g, 'ShiftLeft', 'Dodge', 'dodge'),
    key(g, 'Space', 'Jump', 'jump'),
  ]
}
/** The buttons of whoever is at a catapult, or flying about between shots. */
export function shoot(g: Needs): Pad[] {
  if (!g.matching.manning)
    return [
      { ...key(g, 'KeyE', 'Up', 'jump'), kind: 'main' },
      key(g, 'KeyQ', 'Down', 'drop'),
      key(g, 'ShiftLeft', 'Faster', 'dodge'),
    ]
  const armed = g.matching.drawn !== null && !g.matching.pressing
  return [
    { ...mouse(g, 0, armed ? 'Fire' : 'Hold, aim, let go', 'pull'), kind: 'main', look: true },
    ...(g.matching.drawn === null
      ? []
      : [{ id: 'ease', kind: 'chip' as const, text: 'Don’t fire', down: () => g.matching.ease() }]),
  ]
}
/** The buttons of somebody on foot, in the water, or on something's back. */
export function walk(g: Needs, says: Map<string, string>): Pad[] {
  if (g.sim.character.saddle)
    return [
      ...(g.sanctuary?.traveler.airworthy
        ? [{ ...key(g, 'Space', 'Rise', 'jump'), kind: 'main' as const }, key(g, 'ShiftLeft', 'Down', 'drop')]
        : []),
      { ...key(g, 'KeyF', 'Hop off'), kind: 'chip' },
    ]
  const c = g.sim.character,
    hop: Pad[] = [
      {
        ...key(
          g,
          'Space',
          c.swimming ? 'Faster' : (says.get('Space') ?? says.get('A Space') ?? says.get('D Space') ?? 'Jump'),
          c.swimming ? 'boost' : c.gliding ? 'drop' : 'jump',
        ),
        kind: 'main',
      },
    ]
  if (c.roost?.riding) hop.push(key(g, 'ShiftLeft', 'Faster', 'boost'))
  // Building is a screen of its own: see game/board.ts.
  if (says.get('B') === 'Build') hop.push(key(g, 'KeyB', 'Build', 'brick'))
  return hop
}
