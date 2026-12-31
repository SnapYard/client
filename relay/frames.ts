import type { Socket } from 'node:net'
import type { WebSocket } from 'ws'

export const rawSocket = (s: WebSocket) => (s as unknown as { _socket?: Socket })._socket ?? null
/**
 * The pieces that a message of up to `n` bytes may come in before all of it is here. Each piece that waits costs some 850 bytes
 * beside its own, so a message sent a byte at a time would take hundreds of times the memory it is counted as. A browser sends about
 * 1,400 bytes in a piece at the least, so this leaves honest messages on the slowest line room to spare.
 */
export const chunksFor = (n: number) => Math.max(16, Math.ceil(n / 512))
/** Tightens or raises ws's per-socket payload, fragment and waiting-piece ceilings. */
export const capPayload = (s: WebSocket, n: number) => {
  const r = (s as unknown as { _receiver?: { _maxPayload: number; _maxFragments: number; _maxBufferedChunks: number } })
    ._receiver
  if (r) {
    r._maxPayload = n
    r._maxFragments = 64
    r._maxBufferedChunks = chunksFor(n)
  }
}
/** Bytes here of a message that has not all come yet. */
export const unfinished = (s: WebSocket) => {
  const r = (s as unknown as { _receiver?: { _bufferedBytes: number; _messageLength: number } })._receiver
  return r ? r._bufferedBytes + r._messageLength : 0
}
/** What a piece that waits costs in memory beside its own bytes, coming in or going out. Measured: 340 to 830. */
export const PIECE = 850
/** Memory that is held for a message that has not all come yet: its bytes, its pieces, and what else lay in the piece that it began in. */
export const heldFor = (s: WebSocket) => {
  const r = (s as unknown as { _receiver?: { _buffers: Buffer[]; _fragments: Buffer[] } })._receiver
  if (!r?._buffers) return 0
  const first = r._buffers[0]
  return (
    unfinished(s) +
    PIECE * (r._buffers.length + r._fragments.length) +
    (first ? first.buffer.byteLength - first.length : 0)
  )
}
/** Writes an unmasked RFC 6455 text frame header at `at` for a payload of `len` bytes. */
const headerSize = (len: number) => (len < 126 ? 2 : len < 65536 ? 4 : 10)
function writeHeader(buf: Buffer, at: number, len: number) {
  buf[at] = 0x81
  if (len < 126) buf[at + 1] = len
  else if (len < 65536) {
    buf[at + 1] = 126
    buf[at + 2] = len >> 8
    buf[at + 3] = len & 255
  } else {
    buf[at + 1] = 127
    buf[at + 2] = buf[at + 3] = buf[at + 4] = buf[at + 5] = 0
    buf.writeUInt32BE(len, at + 6)
  }
}
/**
 * Frames `m<b[gap+1..]>`, reusing `b` in place when the prefix leaves room for the WebSocket header and the frame is at least three
 * quarters of the memory that it lies in. A few bytes that arrived in one piece with something large would otherwise keep all of that
 * alive for as long as they wait to be sent, while being counted as a few bytes: a guest who does not read could fill the server so.
 */
export function frameFromHost(b: Buffer, gap: number) {
  const len = b.length - gap,
    h = headerSize(len)
  if (gap >= h && len * 4 >= b.buffer.byteLength * 3) {
    b[gap] = 109
    writeHeader(b, gap - h, len)
    return b.subarray(gap - h)
  }
  // On its own, and not from the pool that small buffers share: one of those would keep its whole block alive.
  const out = Buffer.allocUnsafeSlow(h + len)
  writeHeader(out, 0, len)
  out[h] = 109
  b.copy(out, h + 1, gap + 1)
  return out
}
/** Frames `<from><b[1..]>` into one contiguous WebSocket text frame, in memory of its own for the reason above. */
export function frameFromGuest(from: Buffer, b: Buffer) {
  const len = from.length + b.length - 1,
    h = headerSize(len),
    out = Buffer.allocUnsafeSlow(h + len)
  writeHeader(out, 0, len)
  from.copy(out, h)
  b.copy(out, h + from.length, 1)
  return out
}
/** What a caller says first, or null for what is not JSON. */
export function firstWords(b: Buffer) {
  try {
    return JSON.parse(b.toString()) as Record<string, unknown> | null
  } catch {
    return null
  }
}
/** Parses comma-separated positive decimal guest ids in `b[1..end)` into `out`, without duplicates or allocations. */
export function parseIds(b: Buffer, end: number, out: number[]) {
  out.length = 0
  let id = 0,
    digits = 0
  for (let i = 1; i <= end; i++) {
    const c = i < end ? b[i] : 44
    if (c >= 48 && c <= 57) {
      if (digits === 1 && id === 0) return false
      id = id * 10 + (c - 48)
      if (++digits > 9) return false
    } else if (c === 44) {
      if (!digits || id < 1) return false
      if (!out.includes(id)) out.push(id)
      id = 0
      digits = 0
    } else return false
  }
  return out.length > 0
}
