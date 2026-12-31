/** Sounds that a destination asks for and nobody has recorded yet: islands/sounds/wanted.json, plain data. docs/adding-a-destination.md explains it. */
import file from '../../islands/sounds/wanted.json' with { type: 'json' }

export interface Wanted {
  /** What destinations call it. */
  name: string
  /** What it is the sound of: a room, something that goes on in one, a door, or the lines of a person. */
  for: 'room' | 'source' | 'door' | 'voice'
  /** What whoever records it needs to know, in plain words. */
  what: string
  /** The recorded sound of the same kind to hear until then. */
  meanwhile?: string
}
export const WANTED = file as unknown as Wanted[]

/** What a name stands for among the recordings of one kind: its own, or until there is one, what plays in the meantime. Nothing means silence. */
export function soundOf<T>(recorded: Record<string, T>, kind: Wanted['for'], name: string): T | undefined {
  if (Object.hasOwn(recorded, name)) return recorded[name]
  const other = WANTED.find(w => w.for === kind && w.name === name)?.meanwhile
  return other && Object.hasOwn(recorded, other) ? recorded[other] : undefined
}
