import type { WebSocket } from 'ws'

/** The most milliseconds that a line is not read for at a time: too few to look as if it were dead. */
const LONGEST = 2000
interface Sender {
  socket: WebSocket | null
  /** Bytes sent lately, as a count that runs down. */
  long: number
}
/**
 * Slows down whoever sends more, for minutes on end, than any game does. Their line is not read for a moment, so what they send waits at
 * their end and never in our memory, and a game's own page sends less when it sees that. Call it with the seconds since the last message.
 */
export function slow(s: Sender, pace: { steady: number; saved: number }, bytes: number, seconds: number) {
  const { socket } = s,
    most = pace.saved + (pace.steady * LONGEST) / 1000
  s.long = Math.min(most, Math.max(0, s.long - seconds * pace.steady) + bytes)
  const over = s.long - pace.saved
  if (over <= 0 || !socket || socket.isPaused) return
  socket.pause()
  setTimeout(() => socket.resume(), Math.ceil((over / pace.steady) * 1000)).unref()
}
