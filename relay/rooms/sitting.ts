import { performance } from 'node:perf_hooks'
import type { WebSocket } from 'ws'
import { capPayload, rawSocket } from '../frames.ts'
import { CLOSED } from '../options.ts'
import type { Seat } from '../seats.ts'
import type { Rooms } from '../rooms.ts'

/** Whoever takes a seat: what the log calls them, how long a message of theirs may be, and what becomes of what they say. */
interface Sitter {
  name: string
  longest: number
  /** Gives whether it was a fair share. */
  hear(b: Buffer): boolean
  /** They will not be back. */
  gone(): void
}
/** Puts somebody's line in a seat. When it goes without a word the seat is kept for a while. */
export function sit(r: Rooms, s: Seat, socket: WebSocket, { name, longest, hear, gone }: Sitter) {
  clearTimeout(s.timer)
  const old = s.socket
  s.socket = socket
  s.under = rawSocket(socket)
  s.level = performance.now()
  capPayload(socket, longest)
  // Only now that the seat has another line, or it would be kept for somebody who is here.
  old?.terminate()
  const line = r.lines.all.get(socket)
  if (line) line.seat = s
  const showOut = (what: string, code: number, why: 'nonsense' | 'much') => {
    r.note(`${name} sent ${what}`)
    r.counts.end(why)
    socket.close(code)
    gone()
  }
  r.guard.on(socket, 'message', (b, isBinary) => {
    if (line) line.whole++
    if (s.socket !== socket) return
    if (isBinary || !b.length) showOut('nonsense', CLOSED.nonsense, 'nonsense')
    else if (!hear(b)) showOut('too much', CLOSED.away, 'much')
  })
  r.guard.on(socket, 'close', code => {
    if (s.socket !== socket) return
    s.socket = null
    s.under = null
    r.note(`${name} cut off: ${r.lines.cutFor(socket) ?? `their side closed (${code})`}`)
    const late = () => {
      r.note(`${name} did not come back`)
      gone()
    }
    s.timer = setTimeout(() => r.guard.run('giving a seat up', late), r.o.grace)
  })
}
