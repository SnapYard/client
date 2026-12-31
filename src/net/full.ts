import type { Ending } from './wire.ts'

const FULL = 'Snapyard is full for today'
/**
 * The relay sends only so much in a day. Near the end of that it lets nobody new in, and at the end everybody out, and says `day` and the
 * hours until the next begins: see relay/day.ts. Gives that as the end of a line, or nothing if it said something else.
 */
export const dayOver = (said: string): Ending | undefined =>
  /^day ([1-9]|1\d|2[0-4])$/.test(said) ? (said as Ending) : undefined
/** What to tell the player then, or an empty text if that is not how it ended. */
export function fullToday(how: string | undefined) {
  const hours = how && dayOver(how) ? Number(how.slice(4)) : 0
  if (!hours) return ''
  return `${FULL}. Playing alone still works; shared play returns in about ${hours === 1 ? 'an hour' : `${hours} hours`}.`
}
/** Whether an error says that. It is a whole sentence, and calling again does not help. */
export const isFull = (why: string) => why.startsWith(FULL)
