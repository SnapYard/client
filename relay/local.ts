// A router with a cell behind it on this computer, to try out putting up a new relay without closing a game: see router.ts and cell.ts.
//   node relay/local.ts        then press Enter whenever the relay's code has changed
// Each Enter starts a cell from the code as it is now, on a free port, tells the router of it, and tells the cell before to drain. That one
// stops by itself when its last world and party have gone, or after DRAIN_MINUTES. PORT is where the router listens: 5190 if not given.
import { type ChildProcess, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { ASKS } from './cell.ts'

interface Running {
  port: number
  child: ChildProcess
  /** Waits for a line that it prints, and gives what was caught in it. */
  says(line: RegExp): Promise<string>
}
const here = (name: string) => fileURLToPath(new URL(name, import.meta.url))

/** Starts one of the two programs, and waits until it says which port it listens on. */
async function start(file: string, env: Record<string, string>, log: (text: string) => void) {
  const child = spawn(process.execPath, [here(file)], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'inherit'],
    }),
    waiting = new Set<{ line: RegExp; yes: (found: string) => void }>(),
    said: string[] = []
  createInterface(child.stdout!).on('line', text => {
    said.push(text)
    log(text)
    for (const w of waiting)
      if (w.line.test(text)) {
        waiting.delete(w)
        w.yes(w.line.exec(text)![1] ?? '')
      }
  })
  const says = (line: RegExp) =>
    new Promise<string>((yes, no) => {
      const before = said.find(text => line.test(text))
      if (before) return yes(line.exec(before)![1] ?? '')
      waiting.add({ line, yes })
      child.once('exit', () => no(new Error(`${file} stopped before it said ${line}`)))
    })
  return { port: Number(await says(/ ready on port (\d+)$/)), child, says } satisfies Running
}

/** The router and its first cell. `roll` puts up a new cell and drains the one before, and gives the new one's port. */
export async function up(some: { port?: number; drain?: number; log?: (text: string) => void } = {}) {
  const log = some.log ?? (() => {}),
    secret = randomBytes(24).toString('base64url'),
    dir = await mkdtemp(join(tmpdir(), 'snapyard-cells-')),
    file = join(dir, 'cells'),
    cells: Running[] = []
  /** Written whole beside it and swapped, so that the router never reads half a list. */
  const list = async () => {
    await writeFile(`${file}.new`, cells.map(c => `127.0.0.1:${c.port}\n`).join(''))
    await rename(`${file}.new`, file)
    if (process.platform !== 'win32') router?.child.kill('SIGHUP')
  }
  const cell = async () => {
    const c = await start(
      'server.ts',
      { PORT: '0', HOST: '127.0.0.1', CELL: '1', ORIGIN_SECRET: secret, DRAIN_MINUTES: String(some.drain ?? 120) },
      text => log(`  cell: ${text}`),
    )
    cells.push(c)
    c.child.once('exit', () => {
      cells.splice(cells.indexOf(c), 1)
      log(`The cell on port ${c.port} has stopped`)
      void list().catch(() => {})
    })
    return c
  }
  let router: Running | null = null
  const first = await cell()
  await list()
  router = await start(
    'router.ts',
    { PORT: String(some.port ?? 5190), CELLS_FILE: file, ORIGIN_SECRET: secret },
    text => log(`  router: ${text}`),
  )
  log(`The router is on port ${router.port}, with a cell on port ${first.port}`)
  return {
    port: router.port,
    /** The ports of the cells that run: the newest last. */
    cells: () => cells.map(c => c.port),
    async roll() {
      const old = cells.at(-1),
        next = await cell()
      await list()
      // Not before the router sends new worlds there: otherwise nobody would take them for a moment.
      await router!.says(new RegExp(`^Cell 127\\.0\\.0\\.1:${next.port} answers$`))
      if (old) await fetch(`http://127.0.0.1:${old.port}/cell/drain`, { method: 'POST', headers: { [ASKS]: secret } })
      log(`A new cell is on port ${next.port}${old ? `, and the one on port ${old.port} is draining` : ''}`)
      return next.port
    },
    async stop() {
      const all = [router!, ...cells].map(r => r.child),
        gone = all.map(c => new Promise(done => (c.exitCode === null ? c.once('exit', done) : done(0))))
      for (const c of all) c.kill('SIGTERM')
      await Promise.all(gone)
      await rm(dir, { recursive: true, force: true })
    },
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('local.ts')) {
  const e = process.env,
    yard = await up({
      port: e.PORT ? Number(e.PORT) : undefined,
      drain: e.DRAIN_MINUTES ? Number(e.DRAIN_MINUTES) : undefined,
      log: console.log,
    })
  console.log('Press Enter to put up the relay’s code as it is now. Open games go on.')
  let busy = Promise.resolve()
  createInterface(process.stdin).on('line', () => {
    busy = busy.then(() => yard.roll().then(() => {}, console.error))
  })
  for (const s of ['SIGTERM', 'SIGINT'] as const)
    process.once(s, () => {
      void yard.stop().then(() => process.exit(0))
    })
}
