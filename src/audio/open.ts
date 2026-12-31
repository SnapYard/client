/** Recordings that anybody may use, brought by contributors: islands/sounds/open.json, plain data. They are in public/assets/open-sounds. docs/adding-a-recording.md explains it. */
import file from '../../islands/sounds/open.json' with { type: 'json' }
import type { Cue } from './recordings.ts'

/** What the record says of every one of them, whatever it is for. */
interface Brought {
  /** What a destination, an island or the code calls it. Its file has the same name. */
  name: string
  /** Who made it. */
  by: string
  license: string
  /** Where it was recorded, or where it was found. */
  from: string
  /** The tool that made it, if one did. */
  tool?: string
  /** How loud it is played, of what the recording has: at most 1, which it is without this. */
  gain?: number
}
/** Something that burns, pours or laps. `loop` is the part that repeats, and `meters` how far off it is half as loud. */
type Source = Brought & { for: 'source'; loop: Cue; meters?: number }
/** `loop` is its air, `enter` the moment of coming in, and `now` what is heard now and then. */
type RoomAir = Brought & { for: 'room'; loop: Cue; enter?: Cue; now?: Cue[] }
/** `seconds` is how much of it the door is on its way. */
type DoorSound = Brought & { for: 'door'; cue: Cue; seconds: number }
type Voice = Brought & { for: 'voice'; lines: Record<string, Cue> }
type Song = Brought & { for: 'song'; title: string }
/** Played by code of its own, which asks for it with `openFile`. */
type Engine = Brought & { for: 'engine' }
export type Open = Source | RoomAir | DoorSound | Voice | Song | Engine

export const OPEN = file as unknown as Open[]
/** Those that are for one thing. */
export const openFor = <K extends Open['for']>(what: K) =>
  OPEN.filter((o): o is Extract<Open, { for: K }> => o.for === what)

/** The folder that they are in, below public/assets. */
export const FOLDER = 'open-sounds'
/** The name by which the game loads one: `Recordings` takes it as it takes the names of the others. */
export const openFile = (name: string, ending: 'mp3' | 'm4a' = 'mp3') => `${FOLDER}/${name}.${ending}`
/** Where a recording is, by its path in public/assets. One that has no folder in its name is of those that only maintainers have. */
export const soundPath = (name: string) => (name.includes('/') ? name : `sounds/${name}`)
