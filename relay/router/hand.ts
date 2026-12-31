import { type Agent, type IncomingMessage, request, type ServerResponse } from 'node:http'
import type { Readable } from 'node:stream'
import type { Place } from './cells.ts'

/** A cell's answer to a caller's request, whole. */
export interface Said {
  status: number
  raw: string[]
  body: Buffer
}
/** What an answer says about the line it came on, and its length: the router's own line and length take their place. */
const LINE = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length'])

/** Makes a caller's request of a cell, with these headers, and gives its answer. Null when the cell does not answer in time. */
export function hand(
  agent: Agent,
  cell: Place,
  q: IncomingMessage,
  headers: string[],
  body: Readable | null,
  ms: number,
) {
  return new Promise<Said | null>(done => {
    const out = request(
      {
        host: cell.host,
        port: cell.port,
        method: q.method,
        path: q.url,
        agent,
        // With no body to pass on, a length would make the cell take the next caller's request on this line for one.
        headers: body ? headers : headers.filter((_, i, all) => all[i - (i % 2)].toLowerCase() !== 'content-length'),
        signal: AbortSignal.timeout(ms),
      },
      r => {
        const parts: Buffer[] = [],
          raw = r.rawHeaders.filter((_, i, all) => !LINE.has(all[i - (i % 2)].toLowerCase()))
        r.on('data', (d: Buffer) => parts.push(d))
        r.on('error', () => done(null))
        r.on('end', () => done({ status: r.statusCode ?? 502, raw, body: Buffer.concat(parts) }))
      },
    )
    out.on('error', () => done(null))
    if (body) body.pipe(out)
    else out.end()
  })
}
/** Gives a caller a cell's answer, or one in its place with the same headers. With none, what a relay says that cannot take a call. */
export function answer(r: ServerResponse, said: Said | null, body = said?.body ?? Buffer.alloc(0)) {
  if (said) r.writeHead(said.status, [...said.raw, 'Content-Length', String(body.length)]).end(body)
  else r.writeHead(503).end()
}
