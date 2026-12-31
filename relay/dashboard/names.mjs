// What the page calls each limit, and each reason for ending a line that counts.ts has. One without a name here is shown by its
// own.
import { bytes, count } from './words.mjs'

/** For each limit: its name, how its numbers are written, and what happens when it is reached, unless it is for one address. */
export const LIMITS = {
  traffic: ['Traffic sent today', bytes, 'All worlds are closed and nobody can play until the day starts again.'],
  worlds: ['Worlds open', count, 'Nobody can open another world.'],
  parties: ['Parties', count, 'Nobody can start another party.'],
  connections: ['Connections', count, 'Nobody else can connect.'],
  waiting: ['Waiting in memory for slow lines', bytes, 'Those who are furthest behind are being cut off.'],
  callers: ['Different addresses remembered', count, 'Callers from new addresses are turned away.'],
  memory: ['Memory of the relay', bytes, 'The server may stop the relay and start it again.'],
  share: ['Traffic of the busiest address today', bytes],
  lines: ['Most connections from one address', count],
  places: ['Most worlds from one address', count],
}
/** Why callers were turned away. makePage in dashboard.ts puts the names from refusals.ts in here. */
export const REFUSED = {/*refused*/}
/** Why the relay ended the line of somebody who was in. */
export const ENDED = {
  over: 'Left, or the host closed the world',
  gone: 'Taken out by the host, or gone too long',
  away: 'Sent away for good by the host',
  busy: 'Closed because a traffic limit was reached',
  nonsense: 'Sent something that makes no sense',
  much: 'Sent too much',
  slow: 'Too slow for too long',
  behind: 'Too far behind',
  waiting: 'Too much waiting in memory',
  pings: 'Too many pings',
  quiet: 'No answer any more',
}
