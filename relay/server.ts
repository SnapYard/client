import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { performance } from 'node:perf_hooks'
import { WebSocketServer } from 'ws'
import { Cell } from './cell.ts'
import { Dashboard } from './dashboard.ts'
import { nearly } from './day.ts'
import { callsFor, Door } from './door.ts'
import { DEFAULTS, LONGEST, type Options } from './options.ts'
import { Reports } from './reports.ts'
import { Rooms } from './rooms.ts'
import { Status } from './status.ts'

export { CLOSED, type Options } from './options.ts'

/**
 * Passes messages between the host of a world and its guests. It never looks inside them, and keeps none of them.
 *
 * The first frame says who is calling: {"does":"host"} or {"does":"join","code"}, with the "code" and "key" from before to pick up
 * after a dropped connection. A guest may add "who", a random name for their browser, by which they are kept out once sent away. The answer is "w" and some JSON. After that every frame starts with a letter:
 *   host to relay    m1,2 text   for those guests      d1,2 text  same, droppable if a guest is behind   x1  kick   q  close the world
 *                    b1  kick, and keep them out of this world      ptext  list the world for anyone, with this text   p  stop listing it
 *   relay to host    m1 text     from that guest       +1  came      -1  went        ~1  was cut off for a moment: some messages are lost
 *   guest to relay   mtext       for the host          dtext  same, droppable if host is behind           q  leaving
 *   relay to guest   mtext       from the host         ~   the host was cut off for a moment
 *
 * Those who came by a party's link (see parties.ts) have a second line: {"does":"party","party","island","who"}, with the "key" from before to
 * come back. The answer is "w" with the key, and then "P" and some JSON whenever something changes: "me" and "lead", the numbers of who is
 * told and who leads, the "island" and the "code" of the leader's world, or null until it is open, and "nth", which party of the link it is.
 *   member to relay  tisland  the leader takes everybody there      z  the page is closing or loading again      q  leaving
 * The leader opens its world with {"does":"host","party","seat"}, and the others join with "seat", which is that key.
 *
 * Hosts may pass an opaque group in their hello. Accept: application/vnd.snapyard.directory+json also gives
 * public player counts for groups that don't fit on the list, including full rooms. No details of those rooms leave here.
 * GET /list gives the listed worlds that have room, as JSON: [{"code","free","text"}]. The text is the host's own words, passed on unread.
 * POST /report keeps a bug report, if there is a place for them: see reports.ts.
 * GET /status and /status.json show how the relay is doing to those who may watch it: see dashboard.ts.
 * Several relays can stand behind a router, as its cells, and one that is told to drain empties without closing a game: see cell.ts.
 */
export async function serve(some: Partial<Options> = {}, note?: (text: string) => void) {
  const o = { ...DEFAULTS, ...some },
    rooms = new Rooms(o, note),
    door = new Door(rooms),
    { guard } = rooms,
    maxOpen = (o.worlds + o.parties) * (o.guests + 1) + 64
  const look = (q: IncomingMessage, r: ServerResponse) => {
    const head = door.allow(q, r, door.looks, o.looks)
    if (!head) return
    // Nobody new comes in any more, so there is nothing to choose from.
    if (nearly(rooms.day)) return door.full(q, r, head, 'nearly')
    const address = door.addressOf(q)
    if (rooms.day.greedy(address)) return door.full(q, r, head, 'busy')
    const { body, zipped } = rooms.listed(
      q.headers.accept === 'application/vnd.snapyard.directory+json',
      /\bgzip\b/.test(String(q.headers['accept-encoding'])),
    )
    rooms.day.send(body.length + 300)
    rooms.day.charge(address, body.length + 300)
    r.writeHead(200, {
      ...head,
      'content-type': 'application/json',
      'content-length': body.length,
      ...(zipped && { 'content-encoding': 'gzip' }),
    }).end(body)
  }
  const reports = o.reports ? new Reports(o.reports) : null
  await reports?.tidy()
  const report = async (q: IncomingMessage, r: ServerResponse) => {
    const address = door.addressOf(q),
      today = door.toldToday.get(address) ?? 0,
      head = door.allow(q, r, door.told, today < o.reportsPerDay ? o.reportsPerAddress : 0)
    if (!head) return
    door.toldToday.set(address, today + 1)
    const code = await reports!.take(q).catch(() => 500)
    if (code === 413) r.setHeader('connection', 'close')
    if (!r.destroyed) r.writeHead(code, head).end()
  }
  const status = new Status({ rooms, callers: () => door.callers, connections: maxOpen, reports, history: o.history }),
    dashboard = new Dashboard(status, o.watchers, o.secret, q => door.addressOf(q), guard),
    cell = new Cell(rooms, status, () => relay.stop())
  await Promise.all([status.history.load(), dashboard.open()])
  const asked = (q: IncomingMessage, r: ServerResponse) => {
    if (q.method === 'GET' && q.url === '/list') return look(q, r)
    if (q.method === 'POST' && q.url === '/report' && reports) return report(q, r)
    if (dashboard.answer(q, r) || cell.answer(q, r)) return
    const ok = q.url === '/healthz'
    if (!door.other(q)) return void q.socket.destroy()
    r.writeHead(ok ? 200 : 404, { 'content-type': 'text/plain' }).end(ok ? 'ok\n' : 'This is the Snapyard relay\n')
  }
  const http = createServer((q, r) => guard.answer(r, () => asked(q, r)))
  http.headersTimeout = 10_000
  http.requestTimeout = 15_000
  http.keepAliveTimeout = 5_000
  // No permessage-deflate: avoids per-connection zlib state, libuv threadpool bottlenecks and zip-bomb exposure.
  const wss = new WebSocketServer({
    noServer: true,
    autoPong: false,
    maxPayload: LONGEST.host,
    perMessageDeflate: false,
  })

  const call = callsFor(door, wss, maxOpen)
  http.on('upgrade', (q, socket, head) =>
    guard.run(
      'a call',
      () => call(q, socket, head),
      () => socket.destroy(),
    ),
  )

  let ticks = 0
  /** One timer for everything: byte counting, hello timeouts, pings, daily cap and rate-limit resets. */
  const everySecond = () => {
    const now = performance.now()
    ticks++
    rooms.lines.beat(now, ticks % 10 === 0, ticks % Math.max(1, Math.round(o.still / 1000)) === 0)
    if (ticks % 60 === 0) {
      const hour = ticks % 3600 === 0
      rooms.forgive()
      door.forget(hour, rooms.day.begin(now))
      if (hour) reports?.tidy().catch(() => {})
    }
    if (rooms.day.capped()) rooms.halt()
    status.tick()
    cell.tick(now)
  }
  const sweep = setInterval(() => guard.run('the sweep', everySecond), 1000)
  sweep.unref()

  await new Promise<void>(done => http.listen(o.port, o.host || undefined, done))
  let stopped: Promise<void> | undefined
  const relay = {
    port: (http.address() as AddressInfo).port,
    worlds: rooms.worlds,
    parties: rooms.parties,
    get sent() {
      return rooms.day.sent
    },
    /** Cuts everybody off without a word, as a bad network would. For tests. */
    cut() {
      for (const s of wss.clients) s.terminate()
    },
    /** Takes no new world and no new party from now on, and stops by itself. Says why it did: see cell.ts. */
    drain: (minutes?: number) => cell.drain(minutes),
    done: cell.done,
    get draining() {
      return cell.draining
    },
    stop: () =>
      (stopped ??= (async () => {
        door.stopping = true
        clearInterval(sweep)
        for (const w of [...rooms.worlds.values()]) rooms.end(w)
        for (const s of wss.clients) s.terminate()
        wss.close()
        http.closeAllConnections()
        await new Promise(done => http.close(done))
        dashboard.close()
        await status.stop()
      })()),
  }
  return relay
}

if (import.meta.main ?? process.argv[1]?.endsWith('server.ts')) {
  const e = process.env,
    n = (v: string | undefined, or: number) => (v && Number.isFinite(Number(v)) ? Number(v) : or)
  const relay = await serve(
    {
      port: n(e.PORT, DEFAULTS.port),
      host: e.HOST ?? '',
      origins: (e.ORIGINS ?? '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      secret: e.ORIGIN_SECRET ?? '',
      discordApp: e.DISCORD_APP ?? '',
      discordKey: e.DISCORD_KEY ?? '',
      reports: e.REPORTS ?? '',
      history: e.HISTORY ?? '',
      watchers: e.WATCHERS ?? '',
      guests: n(e.GUESTS, DEFAULTS.guests),
      worlds: n(e.WORLDS, DEFAULTS.worlds),
      daily: n(e.DAILY_GB, DEFAULTS.daily),
      share: n(e.DAILY_SHARE, DEFAULTS.share),
      cell: !!e.CELL,
      drain: n(e.DRAIN_MINUTES, DEFAULTS.drain),
    },
    console.log,
  )
  console.log(`Relay ready on port ${relay.port}`)
  // Numbers only, here and in the notes: never who, or what they said.
  setInterval(() => {
    const w = [...relay.worlds.values()]
    if (w.length)
      console.log(
        `${w.length} worlds, ${w.reduce((s, x) => s + x.guests.size, 0)} guests, ${(relay.sent / 1e6).toFixed(0)} MB sent today`,
      )
  }, 300_000).unref()
  for (const s of ['SIGTERM', 'SIGINT'] as const)
    process.once(s, () => {
      void relay.stop().then(() => process.exit(0))
    })
  // Told to drain, by this signal or by a router, it stops by itself: see cell.ts.
  if (process.platform !== 'win32') process.on('SIGUSR2', () => void relay.drain())
  void relay.done.then(why => {
    console.log(why === 'empty' ? 'Drained: nobody was left' : 'Drained: the time was up')
    process.exit(0)
  })
}
