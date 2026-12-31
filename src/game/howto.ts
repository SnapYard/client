/** How a puzzle is done with the controls. Its rules are for whoever asks to say: this says where the pieces come from, which nobody could guess. */
import { def } from '../core/catalog.ts'
import type { PuzzleSpec } from '../core/puzzles.ts'
import { givenBy, TILE } from '../core/puzzles/board.ts'
import { grooved } from '../core/puzzles/groove.ts'
import type { Progress } from '../core/solving.ts'

/** What the things of a puzzle are called: by its own pieces, without their sizes. */
export interface Named {
  /** What gives a color: a stone of a pair, or a crucible. */
  stone: string
  /** The piece that it gives. */
  tile: string
  /** The piece that it gives when it is copied again, on a wall that joins its stones by a groove: the one with a bend. */
  corner?: string
  /** Where the puzzle is. */
  on: 'wall' | 'floor'
  /** What the squares to cover are called by whoever asks. */
  bare: 'dark' | 'bare'
  /** Whether holding on and moving across lays a piece on each square: its pieces have no way around to be. */
  sweeps: boolean
}
/** On a touch screen, with a piece of such a puzzle in hand: how more of them are laid at once. */
export const SWEEP = 'Tap a square. Press and hold, then slide, to lay more'
/** Why a pair stays dark, though tiles of its color reach from stone to stone. */
export const BROKEN = 'The groove is broken: a tile is the wrong shape, or turned the wrong way'

const names = new WeakMap<PuzzleSpec, Named | null>(),
  plain = (id: string) =>
    def(id)
      .name.replace(/\s+\d+×\d+.*$/, '')
      .toLowerCase(),
  a = (word: string) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`)

/** A picture with gaps has no stones, and takes any piece: there is nothing to tell. */
export function namesOf(spec: PuzzleSpec): Named | null {
  if (names.has(spec)) return names.get(spec)!
  const n: Named | null =
    spec.kind === 'pairs' || spec.kind === 'molds'
      ? {
          stone: plain(spec.stone.at(-1)![0]),
          tile: plain(spec.tile ?? TILE),
          ...(spec.corner && grooved(spec) ? { corner: plain(spec.corner) } : {}),
          on: spec.faces === 'up' ? 'floor' : 'wall',
          bare: spec.kind === 'molds' ? 'bare' : 'dark',
          sweeps: !grooved(spec),
        }
      : null
  names.set(spec, n)
  return n
}

/** What mends a broken groove, with its key or its button. */
const mend = (touch: boolean): [string, string] => [
  touch ? 'Remove' : 'X',
  'The groove is broken: take off the tile that breaks it',
]
/**
 * A line for each step: the key or the button, and what it does. A groove that is `broken` now comes before them all.
 * Whoever is `building` already is not told how to begin.
 */
export function howTo(spec: PuzzleSpec, touch: boolean, broken = false, building = false): [string, string][] {
  const n = namesOf(spec)
  if (!n) return []
  if (broken) return [mend(touch), ...howTo(spec, touch, false, building)]
  if (building) return howTo(spec, touch).slice(1)
  const get = `${a(n.tile)} in its color`,
    more = touch ? 'Press and hold, then slide,' : 'Hold and sweep',
    on = !n.sweeps
      ? 'The groove must run unbroken to its twin'
      : spec.kind === 'molds'
        ? `${more} to fill that ${n.stone}’s mold`
        : `${more} on to its twin`,
    // Where a groove joins the stones: the piece for a bend, and that it is to be turned.
    bend = (key: string, again: string, turn: [string, string]): [string, string][] =>
      n.corner ? [[key, `${again}: ${a(n.corner)}, for where the path turns`], turn] : []
  // A phone held sideways has room for a line or two of each.
  return touch
    ? [
        ['Build', 'Start building'],
        ['Copy', `Then tap ${a(n.stone)}: it gives ${get}`],
        ...bend('Copy', 'Tap it again', ['Turn', 'turns it, so that its groove follows the path']),
        ['Tap', `${a(n.bare)} square to lay it. ${on}`],
        ['Remove', `Then tap ${a(n.tile)} to take it off`],
      ]
    : [
        ['B', 'Start building'],
        ['C', `Aim at ${a(n.stone)} on the ${n.on}: you get ${get}`],
        ...bend('C', 'Again', ['Q E', 'Turn it, so that its groove follows the path']),
        ['Click', `Lay it on ${a(n.bare)} square. ${on}`],
        ['X', `Take ${a(n.tile)} off`],
      ]
}

/** The same in one line, for when the quest has just been taken: without the way to begin, for whoever is `building`. */
export const howBriefly = (spec: PuzzleSpec, touch: boolean, building = false) => {
  const n = namesOf(spec),
    again = n?.corner ? ', and again a corner' : ''
  return n
    ? touch
      ? `${building ? '' : 'Build · '}Copy, then tap ${a(n.stone)}, gives ${a(n.tile)} in its color${again}`
      : `${building ? '' : 'B builds · '}C on ${a(n.stone)} gives ${a(n.tile)} in its color${again}`
    : ''
}

/** How near a puzzle its hints are shown, in meters from its middle. */
const REACH = 13
const near = (p: Progress, at: { x: number; z: number }) => Math.hypot(p.at.x - at.x, p.at.z - at.z) < REACH

/** The unsolved puzzle that somebody stands at, by the names of its things, and whether a groove of it is broken. */
export function riddleAt(
  puzzles: readonly Progress[],
  at: { x: number; z: number },
): (Named & { broken: boolean }) | null {
  for (const p of puzzles)
    if (!p.solved && near(p, at)) {
      const n = namesOf(p.spec)
      if (n) return { ...n, broken: p.pairs.some(q => q.snag !== undefined) }
    }
  return null
}
/** Whether the groove of a pair has just been found broken, by somebody who stands at its wall. `seen` keeps which were. */
export function justBroken(wall: Progress, at: { x: number; z: number }, seen: Set<number>) {
  let now = false
  for (const p of wall.pairs)
    if (p.snag === undefined) seen.delete(p.n)
    else if (!seen.has(p.n)) {
      seen.add(p.n)
      now = true
    }
  return now && near(wall, at)
}

/** What to do next at such a puzzle, on a touch screen without its piece in hand: beside the buttons that do it. */
export const touchNext = (n: Named, copying: boolean) =>
  copying
    ? `Tap ${a(n.stone)} to get ${a(n.tile)} in its color`
    : `Copy, then ${a(n.stone)}, gives ${a(n.tile)} in its color`
/** The same beside the keys, while building and not aiming at one. */
export const keyNext = (n: Named & { broken?: boolean }): [string, string] =>
  n.broken ? mend(false) : ['C', `On ${a(n.stone)}: get ${a(n.tile)} in its color`]
/** What copying a stone would put in hand, beside its key: the wall's next piece, or the color alone. */
export function copyGives(spec: PuzzleSpec, color: number, held: { id: string; color: number } | null) {
  if (spec.kind !== 'pairs' && spec.kind !== 'molds') return 'Take its color'
  const id = givenBy(spec, color, held)
  return id === held?.id ? 'Take its color' : `Get ${a(plain(id))}`
}

/**
 * How a hoist is done, a line for each step: where its lifting pieces come from, where they go, and what tries them.
 * Whoever is `building` already is not told how to begin.
 */
export function hoistSteps(touch: boolean, building = false): [string, string][] {
  const steps: [string, string][] = touch
    ? [
        ['Build', 'Start building'],
        ['Copy', 'Then tap the rail: it gives a lifting piece from its tray. Again: the next kind'],
        ['Tap', 'the rail to set it there. A lift stone hangs under it'],
        ['Remove', 'Then tap a piece to take it off: it goes back in the tray'],
        ['Done', 'Leave building, and press the button at the lever to try it'],
      ]
    : [
        ['B', 'Start building'],
        ['C', 'Aim at the rail: you get a lifting piece from its tray. Again: the next kind'],
        ['Click', 'Set it on the rail. A lift stone hangs under it'],
        ['X', 'Take a piece off: it goes back in the tray'],
        ['F', 'At the lever: try it'],
      ]
  return building ? steps.slice(1) : steps
}
