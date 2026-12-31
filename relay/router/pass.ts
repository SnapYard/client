import { connect, type Socket } from 'node:net'
import type { Guard } from '../guard.ts'
import type { Cell, Cells } from './cells.ts'
import { type Aim, aimOf } from './hello.ts'

/** What a relay itself says when it cannot take a call: see server.ts. */
const SHUT = 'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'
/** Milliseconds that a caller has to take what was still on its way to them when their cell closed the line. */
const LINGER = 5000

/** Opens a line to a cell and makes the caller's request on it. Null when the cell cannot be reached in time. */
function dial(cells: Cells, cell: Cell, request: string, patience: number) {
  return new Promise<Socket | null>(done => {
    const s = connect({ host: cell.host, port: cell.port, noDelay: true }),
      late = setTimeout(() => {
        cells.failed(cell)
        s.destroy()
      }, patience)
    const failed = (e: Error) => cells.failed(cell, e as { code?: string })
    s.on('error', failed)
    s.once('connect', () => {
      clearTimeout(late)
      // From here on, what goes wrong is this line's own and says nothing about the cell: lines break all the time.
      s.off('error', failed)
      s.on('error', () => {})
      s.write(request)
      done(s)
    })
    s.once('close', () => {
      clearTimeout(late)
      done(null)
    })
  })
}
/** Waits for a cell's answer to the request. Gives what came after it, or null when the answer is not a yes. */
function yes(s: Socket, patience: number) {
  return new Promise<Buffer | null>(done => {
    let got = Buffer.alloc(0)
    const end = (rest: Buffer | null) => {
      clearTimeout(late)
      s.off('data', hear)
      s.off('close', no)
      s.pause()
      done(rest)
    }
    const no = () => end(null)
    const hear = (d: Buffer) => {
      got = Buffer.concat([got, d])
      const at = got.indexOf('\r\n\r\n')
      if (at >= 0) end(got.subarray(0, 12).toString() === 'HTTP/1.1 101' ? got.subarray(at + 4) : null)
      else if (got.length > 8192) no()
    }
    const late = setTimeout(no, patience)
    s.on('data', hear)
    s.on('close', no)
  })
}

/**
 * Takes a caller who asks for a WebSocket to the cell where they belong. Nothing in the request says where that is. The first words do, and
 * they come only once a relay has said yes. So the request goes, as it came, to the cell where a new world would begin, and what that cell
 * answers goes back as it comes: its yes, or its no and why. The first words are then looked at before they are passed on. When they are
 * for a world or a party that another cell has, the line to the first cell is dropped and the same request is made of the other. Its yes is
 * kept back, because the caller has had one, and the words go there. After that, bytes go both ways untouched.
 */
export function pass(cells: Cells, request: string, client: Socket, early: Buffer, patience: number, guard: Guard) {
  let line: Socket | null = null,
    cell: Cell | null = null,
    said = early,
    passing = false
  /** Both lines go at once: for a caller who has gone, and for one who is to call again. */
  const drop = () => {
    client.destroy()
    line?.destroy()
  }
  /** What a cell says goes to the caller from here on. When the cell closes, the caller gets what is still on its way and then the same. */
  const join = (c: Cell, to: Socket) => {
    line = to
    cell = c
    c.sent++
    to.on('close', () => {
      if (line !== to) return
      line = null
      client.end()
      setTimeout(() => client.destroy(), LINGER).unref()
    })
    to.pipe(client)
  }
  const first = (async () => {
    for (let tries = cells.list.length; tries > 0; tries--) {
      const c = cells.first(),
        to = c && (await dial(cells, c, request, patience))
      if (to) return [c, to] as const
      if (!c) break
    }
    return null
  })()
  const met = first.then(found => {
    if (client.destroyed) return void found?.[1].destroy()
    if (found) return join(...found)
    client.once('finish', () => client.destroy())
    client.end(SHUT)
  })
  guard.run('a call', () => met, drop)
  /** The line to the first cell goes, for one to the cell that has what the caller wants. */
  const move = async (to: Cell) => {
    const old = line
    line = null
    old?.unpipe(client)
    old?.destroy()
    const next = await dial(cells, to, request, patience),
      rest = next && (await yes(next, patience))
    if (!rest || client.destroyed) {
      next?.destroy()
      return false
    }
    if (rest.length) client.write(rest)
    join(to, next)
    return true
  }
  const settle = async (aim: Aim) => {
    await first
    const here = cell,
      found = aim.key && here ? await cells.where(aim.key, !!aim.fresh) : null
    // The first cell may have said no meanwhile, and closed.
    if (!line || !here) return
    let to = found === null ? here : found
    if (aim.begins && (!here.up || here.load.draining)) to = cells.least() ?? here
    // If a cell that may have their world does not answer, the caller calls again in a moment. They are not told that it is gone.
    if (!to || (to !== here && !(await move(to)))) return drop()
    if (!line) return
    passing = true
    line.write(said)
    said = Buffer.alloc(0)
    client.pipe(line)
  }
  const listen = (d: Buffer) => {
    if (d.length) said = said.length ? Buffer.concat([said, d]) : d
    const aim = aimOf(said)
    if (!aim) return
    client.off('data', hear)
    client.pause()
    return settle(aim)
  }
  const hear = (d: Buffer) => guard.run('first words', () => listen(d), drop)
  client.setNoDelay(true)
  client.on('error', () => {})
  client.on('close', drop)
  // Until bytes pass both ways, nobody else would hear that the caller has no more to say.
  client.on('end', () => {
    if (!passing) drop()
  })
  client.on('data', hear)
  if (early.length) hear(Buffer.alloc(0))
}
