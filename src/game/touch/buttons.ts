import type { Pad } from '../../ui/pads.ts'
import type { Game } from '../game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'input'>>

/** A button that is a key: down while held. */
export function key({ input }: Needs, code: string, text: string, icon?: Pad['icon']): Pad {
  return { id: code, kind: 'side', text, icon, down: () => input.down(code), up: () => input.up(code) }
}
/** A button that is one of the mouse's. */
export function mouse({ input }: Needs, n: number, text: string, icon?: Pad['icon']): Pad {
  return { id: `mouse${n}`, kind: 'side', text, icon, down: () => input.click(n), up: () => input.unclick(n) }
}
