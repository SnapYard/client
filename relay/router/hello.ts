import type { IncomingMessage } from 'node:http'
import { ASKS } from '../cell.ts'
import { LONGEST } from '../options.ts'

/** What a caller's first words say about where they belong: the world or party to find, whether it may begin here, or that it is a new world. */
export interface Aim {
  key?: string
  fresh?: boolean
  begins?: boolean
}
const NOWHERE: Aim = {}
const CODE = /^[a-z0-9]{1,40}$/,
  LINK = /^[a-z0-9]{20,40}$/

function read(text: string): Aim {
  let m: Record<string, unknown> | null
  try {
    m = JSON.parse(text) as typeof m
  } catch {
    return NOWHERE
  }
  if (!m || typeof m !== 'object') return NOWHERE
  const code = typeof m.code === 'string' && CODE.test(m.code) ? `code=${m.code}` : '',
    party = typeof m.party === 'string' && LINK.test(m.party) ? `party=${m.party}` : ''
  if (m.does === 'party') return party ? { key: party, fresh: true } : NOWHERE
  if (m.does === 'join') return code ? { key: code } : NOWHERE
  if (m.does !== 'host') return NOWHERE
  // As rooms.ts reads it: a code is a world to come back to, and otherwise a party is the one that this world is for.
  if (m.code !== undefined) return code ? { key: code } : NOWHERE
  if (m.party !== undefined) return party ? { key: party } : NOWHERE
  return { begins: true }
}
/**
 * Looks for a caller's first words in what they have sent so far: the JSON that server.ts describes, whole in one short text frame, masked
 * as everything from a caller is. Null means that more has to come. A browser may answer a ping before its page says anything, so pings and
 * pongs are passed over. Whatever else comes first has no aim: the cell that hears it says what is wrong with it, as a relay always did.
 */
export function aimOf(said: Buffer): Aim | null {
  let at = 0
  for (let frames = 0; frames < 8; frames++) {
    if (said.length < at + 2) return null
    const first = said[at],
      kind = first & 15,
      short = said[at + 1] & 127,
      wide = short === 126 ? 2 : 0
    if (!(first & 0x80) || first & 0x70 || !(said[at + 1] & 0x80) || short === 127) return NOWHERE
    if (said.length < at + 2 + wide) return null
    const length = wide ? said.readUInt16BE(at + 2) : short,
      from = at + 2 + wide + 4
    if (kind === 9 || kind === 10) {
      if (said.length < from + length) return null
      at = from + length
      continue
    }
    if (kind !== 1 || length > LONGEST.hello) return NOWHERE
    if (said.length < from + length) return null
    const text = Buffer.allocUnsafe(length)
    for (let i = 0; i < length; i++) text[i] = said[from + i] ^ said[from - 4 + (i & 3)]
    return read(text.toString())
  }
  return NOWHERE
}

/** What a caller may not say for themselves: who they are, the secret that makes a cell believe it, and what only a router asks. */
const OURS = new Set(['x-forwarded-for', 'x-snapyard-origin', ASKS])
/** What belongs to one connection and not to the request. */
const HOPS = new Set(['connection', 'keep-alive', 'proxy-connection', 'trailer', 'transfer-encoding', 'upgrade'])
/** What a request that the router reads the answer of leaves out: it could not read one that is zipped. */
const READ = 'accept-encoding'
/**
 * A caller's headers as a cell is to hear them: as they came, but with the caller's address as the router knows it and, if they came the
 * right way, the secret. That is how a web server in front tells a relay, and a cell takes it from nobody else.
 */
export function headersFor(q: IncomingMessage, address: string, secret: string, whole = true) {
  const raw: string[] = []
  for (let i = 0; i < q.rawHeaders.length; i += 2) {
    const name = q.rawHeaders[i].toLowerCase()
    if (!OURS.has(name) && (whole || (!HOPS.has(name) && name !== READ))) raw.push(q.rawHeaders[i], q.rawHeaders[i + 1])
  }
  raw.push('X-Forwarded-For', address)
  if (secret) raw.push('X-Snapyard-Origin', secret)
  return raw
}
/** The request for a WebSocket as it came, with those headers. */
export function requestFor(q: IncomingMessage, address: string, secret: string) {
  const raw = headersFor(q, address, secret),
    lines = [`${q.method} ${q.url} HTTP/${q.httpVersion}`]
  for (let i = 0; i < raw.length; i += 2) lines.push(`${raw[i]}: ${raw[i + 1]}`)
  return `${lines.join('\r\n')}\r\n\r\n`
}
