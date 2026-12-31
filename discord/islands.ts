import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export interface Game {
  id: string
  name: string
}
type File = Partial<Game> & { order?: unknown }
const rank = ({ order }: File) => (typeof order === 'number' ? order : Infinity)
/** The island that a game is on if nobody says another. */
export const HOME = 'island'
/** Discord shows no more choices than this. */
const MOST = 25
/** One broken file must not keep people from the other islands. */
function read(file: string): File {
  try {
    const v = JSON.parse(readFileSync(file, 'utf8')) as File | null
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

/**
 * The islands to play on, from the game's own files and in the order of its menu, so that a new one needs no change here. It reads the files
 * by itself: on a server they are there beside the bot, and the rest of the game is not.
 */
export function readGames(folder = fileURLToPath(new URL('../islands', import.meta.url))): Game[] {
  const games = readdirSync(folder)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => read(`${folder}/${f}`))
    .filter((g): g is Game & File => /^[a-z0-9-]{1,40}$/.test(String(g.id)) && typeof g.name === 'string' && !!g.name)
    // Whoever says no game gets the first, so that is always the same.
    .sort(
      (a, b) => Number(b.id === HOME) - Number(a.id === HOME) || (rank(a) < rank(b) ? -1 : Number(rank(a) > rank(b))),
    )
    .map(({ id, name }) => ({ id, name: name.slice(0, 60) }))
  if (games[0]?.id !== HOME) throw new Error(`There is no island called ${HOME} in ${folder}`)
  return games.slice(0, MOST)
}
