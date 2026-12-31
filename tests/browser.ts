import { fromStored, toStored } from '../src/game/stored.ts'

/**
 * The storage of a pretend browser, for tests that keep it in a list with our own names for things. The page is given the old
 * names that a browser really has, and may write nothing else: an open page of an older version could not read it.
 */
export const given = (text?: string) => (text === undefined ? null : toStored(text))
export function taken(text: string) {
  if (/(?<!\\)"color":|(?<=[[,])"(light|dark)-gray"(?=[\],])/.test(text))
    throw Error('This would be stored with a name that older pages cannot read: see src/game/stored.ts')
  return fromStored(text)
}
