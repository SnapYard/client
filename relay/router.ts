import { Agent, createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'
import { Dashboard } from './dashboard.ts'
import { Guard } from './guard.ts'
import { Cells, follow, type Place, readPlaces } from './router/cells.ts'
import { answer, hand } from './router/hand.ts'
import { headersFor, requestFor } from './router/hello.ts'
import { mergeLists, mergeStatus, type Numbers, Past, Self } from './router/merge.ts'
import { pass } from './router/pass.ts'
import { MAX_CALLERS } from './options.ts'
import { same } from './seats.ts'

export interface RouterOptions {
  port: number
  /** The address to listen on. Leave empty for all of them. */
  host: string
  /** The cells to begin with: relays started with `cell`, on this computer. */
  cells: Place[]
  /** A file that lists the cells, one to a line, and is read again whenever it changes. Empty for none: then `set` changes the list. */
  file: string
  /** What the cells take the router's word by. It says this to them with each caller's address, as a web server in front says it to a relay. */
  secret: string
  /** Set when everything arrives through a web server in front: it must say the same secret, and its word is taken for who is calling. */
  behind: boolean
  /** The file that says who may see the dashboard, and the file that its history is kept in: as for a relay. */
  watchers: string
  history: string
  /** Milliseconds between asking the cells how they are, that a cell has to answer, and after which one that stays silent is given up. */
  every: number
  patience: number
  lost: number
}
export const ROUTER: RouterOptions = {
  port: 5190,
  host: '',
  cells: [],
  file: '',
  secret: '',
  behind: false,
  watchers: '',
  history: '',
  every: 1000,
  patience: 1000,
  lost: 30_000,
}
const DIRECTORY = 'application/vnd.snapyard.directory+json'

/**
 * Stands where a relay stands, in front of several relays: its cells (see cell.ts). Every world and every party lives on one cell, and the
 * router finds out which by asking them. It remembers nothing that it could not ask again, so it can stop and start: every line drops for a
 * moment, and everybody calls again and is back in their place.
 *
 * A caller who wants a WebSocket is passed to the cell that has their world or their party, and one who begins something to the cell with
 * the fewest connections that is not draining: see router/pass.ts. The router never reads past a caller's first words.
 * GET /list is the lists of all the cells in one, and POST /report goes to one of them. Each cell counts the caller as it would by itself.
 * GET /status and /status.json show the numbers of all the cells added up, to those who may watch: the router keeps the list of them.
 * GET /healthz says whether any cell answers.
 *
 * What a relay counts for each address and for each day, each cell counts by itself: see relay/aws/README.md.
 */
export async function route(some: Partial<RouterOptions> = {}, note: (text: string) => void = () => {}) {
  const o = { ...ROUTER, ...some }
  if (!o.secret) throw new Error('A router needs a secret, which its cells are started with as well')
  const cells = new Cells(o.secret, o.patience, o.lost, note),
    past = new Past(o.history),
    self = new Self(),
    agent = new Agent({ keepAlive: true }),
    guard = new Guard(note),
    open = new Set<Socket>()
  /** Whom to count a caller as: as a relay does, but for Discord's players, whom each cell tells apart by itself. */
  const addressOf = (q: IncomingMessage) =>
    (o.behind &&
      String(q.headers['x-forwarded-for'] ?? '')
        .split(',')
        .at(-1)
        ?.trim()) ||
    q.socket.remoteAddress ||
    '?'
  /** The secret is said only for a caller who came the right way. For anybody else the cells hear none, and say what a relay says to a stranger. */
  const vouch = (q: IncomingMessage) => (!o.behind || same(o.secret, q.headers['x-snapyard-origin']) ? o.secret : '')
  const set = (places: Place[]) => {
    cells.set(places)
    return cells.look()
  }
  /** Makes a caller's request of a cell, saying who they are. */
  const ask = (cell: Place, q: IncomingMessage, ms: number, body = false) =>
    hand(agent, cell, q, headersFor(q, addressOf(q), vouch(q), false), body ? q : null, ms)
  const list = async (q: IncomingMessage, r: ServerResponse) => {
    const up = cells.list.filter(c => c.up),
      said = (await Promise.all(up.map(c => ask(c, q, o.patience)))).filter(s => s !== null),
      good = said.filter(s => s.status === 200),
      // What a cell says about the caller stands. A cell that is in trouble itself is passed over, unless they all are.
      no = said.find(s => s.status !== 200 && s.status !== 503) ?? (good.length ? null : said[0])
    if (no || !good.length) return answer(r, no ?? null)
    const lists = good.map(s => s.body.toString())
    answer(r, good[0], Buffer.from(mergeLists(lists, q.headers.accept === DIRECTORY)))
  }
  /** One address may send only so many reports, and each cell counts by itself, so they all go to the same cell while it is there. */
  const report = async (q: IncomingMessage, r: ServerResponse) => {
    const cell = cells.list.find(c => c.up && !c.load.draining) ?? cells.list.find(c => c.up)
    answer(r, cell ? await ask(cell, q, 15_000, true) : null)
  }
  const numbers = async (since: number) => {
    const up = cells.list.filter(c => c.up),
      // Their own histories are not wanted here: the router has put them together already.
      said = await Promise.all(up.map(c => cells.call(c, '/cell/status?since=99999999999'))),
      all = said.filter(s => s?.status).map(s => s!.status as Numbers)
    if (!all.length) throw new Error('No cell answers')
    const history = { kept: past.history.kept, ...past.history.since(since) }
    return mergeStatus(all, history, self.read(), up.filter(c => c.load.draining).length)
  }
  /** Puts together what the cells counted in the minutes that are over. */
  const gather = async () => {
    const up = cells.list.filter(c => c.up),
      said = await Promise.all(up.map(c => cells.call(c, `/cell/status?since=${past.last}`)))
    past.note(said.filter(s => s?.status).map(s => (s!.status as Numbers).history))
  }
  const dashboard = new Dashboard({ read: numbers }, o.watchers, o.behind ? o.secret : '', addressOf, guard)
  await Promise.all([past.history.load(), dashboard.open()])
  const file = o.file
    ? await follow(o.file, o.every, (places, wrong) => {
        if (wrong.length) note(`Not a cell: ${wrong.join(', ')}`)
        void set(places)
      })
    : null
  if (!file) cells.set(o.cells)
  await cells.look()
  await gather()

  const others = new Map<string, number>()
  const asked = (q: IncomingMessage, r: ServerResponse): Promise<void> | void => {
    if (q.method === 'GET' && q.url === '/list') return list(q, r)
    if (q.method === 'POST' && q.url === '/report') return report(q, r)
    if (dashboard.answer(q, r)) return
    // What the router answers by itself is bounded for each address, as a cell bounds what it refuses: see `other` in door.ts.
    const address = addressOf(q),
      n = (others.get(address) ?? 0) + 1
    if (n > 300 || (n === 1 && others.size >= MAX_CALLERS)) return void q.socket.destroy()
    others.set(address, n)
    const well = q.url === '/healthz',
      ok = well && cells.list.some(c => c.up)
    r.writeHead(ok ? 200 : well ? 503 : 404, { 'content-type': 'text/plain' }).end(
      ok ? 'ok\n' : well ? 'No relay answers\n' : 'This is the Snapyard relay\n',
    )
  }
  const http = createServer((q, r) => guard.answer(r, () => asked(q, r)))
  http.headersTimeout = 10_000
  http.requestTimeout = 15_000
  http.keepAliveTimeout = 5_000
  http.on('upgrade', (q, socket, head) => {
    const client = socket as Socket
    open.add(client)
    client.on('close', () => open.delete(client))
    guard.run(
      'a call',
      () => pass(cells, requestFor(q, addressOf(q), vouch(q)), client, head, o.patience, guard),
      () => client.destroy(),
    )
  })

  let minute = Math.floor(Date.now() / 60_000)
  /** One timer for everything: how the cells are, and once a minute, a little after they have closed theirs, what they counted in it. */
  const look = async () => {
    const now = Date.now(),
      at = Math.floor(now / 60_000),
      looked = cells.look()
    if (at !== minute && now % 60_000 >= 5000) {
      minute = at
      others.clear()
      self.minute()
      await gather()
      if (at % 5 === 0) await past.history.save()
    }
    await looked
  }
  const beat = setInterval(() => guard.run('the look at the cells', look), o.every)
  beat.unref()

  await new Promise<void>(done => http.listen(o.port, o.host || undefined, done))
  return {
    port: (http.address() as AddressInfo).port,
    cells,
    /** Makes these the cells. Nobody is cut off: whoever is on a cell that is no longer listed stays there. */
    set,
    /** Reads the file of cells again now, without waiting to see that it has changed. */
    reload: () => file?.load(),
    async stop() {
      clearInterval(beat)
      file?.stop()
      for (const s of open) s.destroy()
      http.closeAllConnections()
      await new Promise(done => http.close(done))
      dashboard.close()
      cells.stop()
      agent.destroy()
      self.stop()
      await past.history.save()
    },
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('router.ts')) {
  const e = process.env,
    said = readPlaces(e.CELLS ?? '')
  if (said.wrong.length) {
    console.error(`Not a cell: ${said.wrong.join(', ')}`)
    process.exit(1)
  }
  const router = await route(
    {
      port: e.PORT && Number.isFinite(Number(e.PORT)) ? Number(e.PORT) : ROUTER.port,
      host: e.HOST ?? '',
      cells: said.places,
      file: e.CELLS_FILE ?? '',
      secret: e.ORIGIN_SECRET ?? '',
      behind: !!e.BEHIND,
      watchers: e.WATCHERS ?? '',
      history: e.HISTORY ?? '',
    },
    console.log,
  )
  console.log(`Router ready on port ${router.port}`)
  for (const s of ['SIGTERM', 'SIGINT'] as const)
    process.once(s, () => {
      void router.stop().then(() => process.exit(0))
    })
  if (process.platform !== 'win32') process.on('SIGHUP', () => void router.reload())
}
