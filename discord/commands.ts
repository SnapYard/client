import type { Game } from './islands.ts'
import { ADD } from './link/answers.ts'

/** The commands as Discord is told of them. Where they may be used is only said for those that are everywhere. */
export function commands(games: Game[], everywhere: boolean) {
  const where = everywhere ? { integration_types: [0, 1], contexts: [0, 1, 2] } : {}
  return [
    {
      type: 1,
      name: 'play',
      description: 'Start a game for everybody in your voice channel',
      options: [
        {
          type: 3,
          name: 'game',
          description: `Which island. ${games[0].name} if you don’t say`,
          required: false,
          choices: games.map(g => ({ name: g.name, value: g.id })),
        },
      ],
      ...where,
    },
    { type: 1, name: 'snapyard', description: 'What Snapyard is, and where to play it', ...where },
    { type: 1, name: 'link', description: 'Connect your Discord to your Snapyard account', ...where },
    { type: 1, name: 'unlink', description: 'Disconnect your Discord from your Snapyard account', ...where },
    // In the menu that opens on a person, under Apps. Discord takes no description for one of these.
    { type: 2, name: ADD, ...where },
  ]
}

/** A command as Discord holds it. */
export interface Held {
  id: string
  type?: number
  name: string
  [more: string]: unknown
}
/** The kind of command that starts the game inside Discord. Discord makes one itself when Activities are switched on. */
const ENTRY = 4
/**
 * The commands that are not ours to write, said again as they are so that a new list leaves them alone.
 * Registering replaces the whole list, and a list without the one that starts the Activity would take it away.
 */
export const keptOf = (held: Held[]) =>
  held
    .filter(c => c.type === ENTRY)
    .map(c =>
      Object.fromEntries(
        ['id', 'type', 'name', 'description', 'handler', 'integration_types', 'contexts']
          .filter(k => c[k] !== undefined && c[k] !== null)
          .map(k => [k, c[k]]),
      ),
    )
