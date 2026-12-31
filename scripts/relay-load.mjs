/**
 * Finds out how many players one relay can carry on this computer.
 *
 *     node scripts/relay-load.mjs                      40, 100, 200, 400, 800 and 1600 players, 20 seconds each
 *     node scripts/relay-load.mjs --steps 40,200       other steps
 *     node scripts/relay-load.mjs --seconds 60         longer ones
 *     node scripts/relay-load.mjs --workers 8          more threads of pretend players, 6 unless you say
 *     node scripts/relay-load.mjs --only ladder        just the steps, or just `limits`: what a player is told when there is no room
 *
 * The relay runs by itself, as it does on a server: `relay/server.ts` in a process of its own, so that what it uses is not mixed up with
 * what the pretend players use. They sit in rooms of four, a host and three guests, and send again and again what a real game was recorded
 * sending: friends building and driving on two islands, and a wave at Beacon Keep. Each has an address of their own, as behind Caddy.
 * The number of worlds and the day's traffic are raised for the steps, or those would stop them first. `limits` leaves them as they are.
 *
 * It stops early when one message in a hundred takes longer than 250 ms, or when a line fails. A delay is from the moment a host's
 * message is sent until a guest has it, all on this computer: no internet, no HTTPS and no Caddy. "Players late" is how far behind the
 * pretend players' own clocks ran: when that is as large as the delays, the delays are theirs and not the relay's.
 *
 * `tests/relay-load.ts` asks another question: what one busy world costs, straight or through a router.
 */
import { execFile, spawn } from 'node:child_process'
import { cpus, loadavg } from 'node:os'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { WebSocket } from 'ws'

const SECRET = 'only-for-this-test',
  GUESTS = 3,
  TOO_LATE = 250,
  /** Milliseconds to let what is on its way arrive, before anything counts as lost. */
  SETTLE = 2000
const sleep = ms => new Promise(done => setTimeout(done, ms))
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0

// ---------------------------------------------------------------- the relay

/** Starts the relay as a server does, with these settings, and waits until it listens. */
async function startRelay(settings) {
  const env = {
    ...process.env,
    PORT: '0',
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    ORIGIN_SECRET: SECRET,
    ...settings,
  }
  const child = spawn(process.execPath, [fileURLToPath(new URL('../relay/server.ts', import.meta.url))], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  process.once('exit', () => child.kill())
  const port = await new Promise((yes, no) => {
    let said = ''
    child.once('exit', code => no(new Error(`The relay stopped (${code})`)))
    child.stdout.on('data', d => {
      if (said.length < 10_000) said += d
      const m = /ready on port (\d+)/.exec(said)
      if (m) yes(Number(m[1]))
    })
  })
  return {
    pid: child.pid,
    url: `ws://127.0.0.1:${port}`,
    stop: () =>
      new Promise(done => {
        child.once('exit', done)
        child.kill('SIGTERM')
      }),
  }
}
const run = promisify(execFile)
/** Seconds of processor time that a process has used, and its memory in MB, as the system counts them. Linux gives whole seconds. */
async function used(pid) {
  const { stdout } = await run('ps', ['-o', 'rss=,time=', '-p', String(pid)]),
    [rss, time] = stdout.trim().split(/\s+/),
    [days, clock] = time.includes('-') ? time.split('-') : ['0', time]
  return {
    memory: Number(rss) / 1024,
    cpu: Number(days) * 86_400 + clock.split(':').reduce((sum, n) => sum * 60 + Number(n), 0),
  }
}

// ---------------------------------------------------------------- what they send

/** Twenty seconds of the first wave at Beacon Keep, once its foes are there, with three friends in it. The other recordings are those of tests/relay-load.ts. */
async function recordBattle(seconds = 20) {
  const { world } = await import('../tests/worlds.ts'),
    { h, host, players, run: play } = await world(GUESTS, 'beacon-keep'),
    ids = new Map([...host.guests.values()].map((g, i) => [g.wire, i + 1])),
    trace = { name: 'Beacon Keep', duration: seconds, host: [], guest: [], startBytes: 0 }
  h.sim.battle.start()
  play(25)
  const t0 = h.sim.time,
    now = () => h.sim.time - t0,
    plain = new Map()
  for (const [wire, id] of ids) {
    const send = wire.send
    plain.set(wire, send)
    wire.send = (text, droppable) => {
      trace.host.push({ t: now(), to: [id], text, droppable })
      send(text, droppable)
    }
  }
  // As the relay's own door does it: once for all of them.
  host.door.all = (to, text, droppable) => {
    trace.host.push({ t: now(), to: to.map(w => ids.get(w)), text, droppable })
    for (const w of to) plain.get(w)(text, droppable)
  }
  for (const [i, p] of players.entries()) {
    const { wire } = p.net,
      send = wire.send
    wire.send = (text, droppable) => {
      trace.guest.push({ t: now(), from: i + 1, text, droppable })
      send(text, droppable)
    }
  }
  let f = 0
  play(seconds, () => {
    f++
    for (const [i, p] of players.entries()) {
      p.sim.input.z = f % 120 < 70 ? -1 : 1
      p.sim.input.x = f % (80 + i * 9) < 40 ? 0.5 : -0.5
      const me = p.sim.battle.of(p.net.id)
      if (me) me.intent.attack = f % 60 < 30
    }
  })
  return trace
}
/** Everything the rooms repeat, a third of them each. */
async function recordings() {
  const { recordScenario } = await import('../tests/relay-load/traffic.ts'),
    all = [await recordScenario('island', 'busy', 20), await recordScenario('desert', 'busy', 20), await recordBattle()]
  for (const t of all) {
    const size = list => list.reduce((n, m) => n + m.text.length, 0) / t.duration / 1024,
      each = list => (list.length / t.duration).toFixed(0)
    console.log(
      `  ${t.name}: the host sends ${each(t.host)} messages a second, ${size(t.host).toFixed(1)} KB, and each guest ${(t.guest.length / t.duration / GUESTS).toFixed(0)}, ${(size(t.guest) / GUESTS).toFixed(1)} KB`,
    )
  }
  return all.map(({ duration, host, guest, startBytes }) => ({ duration, host, guest, startBytes }))
}

// ---------------------------------------------------------------- pretend players, in threads

/** A thread with some of the rooms. It adds rooms when told to, and measures between `measure` and `report`. */
async function playRooms({ url, traces, thread }) {
  const rooms = [],
    lag = monitorEventLoopDelay({ resolution: 10 })
  let measuring = false,
    leaving = false,
    delays = [],
    joins = [],
    sent = 0,
    came = 0,
    failed = 0,
    calls = 0,
    bytes0 = 0
  const whys = {}
  const why = text => {
    failed++
    whys[text] = (whys[text] ?? 0) + 1
  }
  /** Calls the relay and gives the line once it has been greeted. */
  const call = (hello, hear) =>
    new Promise((yes, no) => {
      const n = calls++,
        from = performance.now(),
        s = new WebSocket(url, {
          perMessageDeflate: false,
          headers: { 'x-snapyard-origin': SECRET, 'x-forwarded-for': `10.${thread}.${n >> 8}.${n & 255}` },
        })
      let greeted = false
      s.on('open', () => s.send(JSON.stringify(hello)))
      s.on('message', d => {
        if (greeted) return hear(d)
        if (d[0] !== 119) return // 'w'
        greeted = true
        joins.push(performance.now() - from)
        yes({ s, said: JSON.parse(d.toString().slice(1)) })
      })
      s.on('error', e => no(e))
      s.on('close', code => {
        if (!greeted) no(new Error(`turned away (${code})`))
        else if (!leaving) why(`cut off (${code})`)
      })
    })
  /** Counts a message that says when it was sent. The others are from before we measured. */
  const arrived = (d, from) => {
    if (d[from] !== 77) return // 'M'
    came++
    return performance.now() - Number(d.toString('latin1', from + 1, d.indexOf(32, from)))
  }
  /** The recorded words, but for the first few, which say when they were sent. */
  const stamped = text => {
    if (!measuring) return text
    const stamp = `M${performance.now().toFixed(2)} `
    return stamp + text.slice(stamp.length)
  }
  const fill = async trace => {
    const waiting = [],
      ids = [],
      host = await call({ does: 'host', group: 'island' }, d => {
        if (d[0] === 43) waiting.shift()?.(Number(d.toString().slice(1))) // '+'
        if (d[0] === 109) arrived(d, d.indexOf(32) + 1) // 'm'
      }),
      guests = []
    for (let i = 0; i < GUESTS; i++) {
      const id = new Promise(done => waiting.push(done)),
        guest = await call({ does: 'join', code: host.said.code }, d => {
          const ms = d[0] === 109 && arrived(d, 1)
          if (ms) delays.push(ms)
        })
      ids.push(await id)
      guests.push(guest.s)
      // Whoever comes is sent the whole world first.
      host.s.send(`m${ids[i]} ${'.'.repeat(trace.startBytes || 12_000)}`)
    }
    const began = performance.now() - Math.random() * trace.duration * 1000,
      rel = (performance.now() - began) / 1000,
      first = list =>
        Math.max(
          0,
          list.findIndex(m => m.t >= rel),
        )
    rooms.push({ trace, host: host.s, guests, ids, began, h: first(trace.host), g: first(trace.guest) })
  }
  const send = (s, frame, to) => {
    if (s.readyState !== 1) return
    s.send(frame)
    if (measuring) sent += to
  }
  setInterval(() => {
    const now = performance.now()
    for (const r of rooms) {
      const { host, guest, duration } = r.trace
      let rel = (now - r.began) / 1000
      if (rel >= duration) {
        r.began += duration * 1000
        rel -= duration
        r.h = r.g = 0
      }
      for (let m; (m = host[r.h]) && m.t <= rel; r.h++)
        send(r.host, `${m.droppable ? 'd' : 'm'}${m.to.map(n => r.ids[n - 1]).join()} ${stamped(m.text)}`, m.to.length)
      for (let m; (m = guest[r.g]) && m.t <= rel; r.g++)
        send(r.guests[m.from - 1], `${m.droppable ? 'd' : 'm'}${stamped(m.text)}`, 1)
    }
  }, 4)
  const heard = () =>
    rooms.reduce((n, r) => n + [r.host, ...r.guests].reduce((k, s) => k + (s._socket?.bytesRead ?? 0), 0), 0)
  const jobs = {
    async grow({ rooms: n }) {
      joins = []
      // One after another, as people come and not as a flood.
      for (let i = 0; i < n; i++) {
        await fill(traces[(rooms.length + thread) % traces.length]).catch(e => why(e.message))
        await sleep(20)
      }
      return { joins, failed, whys }
    },
    async measure() {
      delays = []
      sent = came = 0
      bytes0 = heard()
      lag.enable()
      lag.reset()
      measuring = true
    },
    async report() {
      measuring = false
      const late = lag.percentile(99) / 1e6 - 10,
        bytes = heard() - bytes0
      await sleep(SETTLE)
      return { delays: Float64Array.from(delays), sent, came, bytes, late, failed, whys }
    },
    async leave() {
      leaving = true
      for (const r of rooms.splice(0)) for (const s of [r.host, ...r.guests]) s.terminate()
    },
  }
  parentPort.on('message', async m => parentPort.postMessage((await jobs[m.job](m)) ?? {}))
}
/** One of those threads, from outside. */
function crowd(url, traces, thread) {
  const w = new Worker(fileURLToPath(import.meta.url), { workerData: { url, traces, thread } })
  w.on('error', e => {
    throw e
  })
  return {
    ask: (job, more) =>
      new Promise(done => {
        w.once('message', done)
        w.postMessage({ job, ...more })
      }),
    stop: () => w.terminate(),
  }
}

// ---------------------------------------------------------------- the steps

const HEADS = [
  'players',
  'CPU of a core',
  'memory MB',
  'delay ms: median',
  '99th',
  'worst',
  'messages/s',
  'not arrived',
  'lines lost',
  'sent MB/s',
  '20 GB last',
  'to join ms: 99th',
  'players late ms',
  "computer's load",
]
async function ladder(steps, seconds, threads) {
  console.log('What a room of four sends, recorded from the game:')
  const traces = await recordings(),
    most = Math.ceil(Math.max(...steps) / 4),
    relay = await startRelay({ WORLDS: String(Math.max(200, most)), DAILY_GB: '100000' }),
    crowds = Array.from({ length: threads }, (_, i) => crowd(relay.url, traces, i + 1)),
    all = (job, more = () => ({})) => Promise.all(crowds.map((c, i) => c.ask(job, more(i))))
  await sleep(1500)
  const empty = await used(relay.pid)
  console.log(
    `\nThe relay with nobody on it: ${empty.memory.toFixed(0)} MB\n\n| ${HEADS.join(' | ')} |\n|${HEADS.map(() => '---').join('|')}|`,
  )
  let rooms = 0
  for (const players of steps) {
    const more = Math.max(0, Math.round(players / 4) - rooms),
      grown = await all('grow', i => ({ rooms: Math.floor((more + i) / threads) }))
    rooms += more
    await sleep(3000)
    await all('measure')
    const before = await used(relay.pid),
      from = performance.now()
    let memory = before.memory
    while (performance.now() - from < seconds * 1000) {
      await sleep(Math.min(1000, Math.max(1, seconds * 1000 - (performance.now() - from))))
      memory = Math.max(memory, (await used(relay.pid)).memory)
    }
    const after = await used(relay.pid),
      took = (performance.now() - from) / 1000,
      load = loadavg()[0],
      told = await all('report'),
      sum = pick => told.reduce((n, t) => n + pick(t), 0),
      delays = Float64Array.from(told.flatMap(t => [...t.delays])).sort(),
      joins = grown.flatMap(g => g.joins).sort((a, b) => a - b),
      failed = sum(t => t.failed),
      out = sum(t => t.bytes) / took
    const row = [
      rooms * 4,
      `${(((after.cpu - before.cpu) / took) * 100).toFixed(1)}%`,
      memory.toFixed(0),
      at(delays, 0.5).toFixed(2),
      at(delays, 0.99).toFixed(2),
      at(delays, 1).toFixed(1),
      Math.round(sum(t => t.sent) / took),
      sum(t => t.sent - t.came),
      failed,
      (out / 1e6).toFixed(2),
      `${(20e9 / out / 3600).toFixed(1)} h`,
      at(joins, 0.99).toFixed(1),
      Math.max(...told.map(t => t.late)).toFixed(1),
      load.toFixed(1),
    ]
    console.log(`| ${row.join(' | ')} |`)
    for (const t of told) if (t.failed) console.log(`  ${JSON.stringify(t.whys)}`)
    if (failed || at(delays, 0.99) > TOO_LATE) {
      console.log(
        failed ? 'Stopped: lines failed' : `Stopped: one message in a hundred takes longer than ${TOO_LATE} ms`,
      )
      break
    }
  }
  // All at once and without a word, which is the slowest way: the relay keeps their seats for 30 seconds.
  await all('leave')
  const left = performance.now()
  console.log('\nMemory after everybody has gone at once, without a word:')
  for (const s of [0, 5, 15, 30, 35, 45, 60, 90, 120]) {
    await sleep(Math.max(0, s * 1000 - (performance.now() - left)))
    console.log(`  after ${s} s: ${(await used(relay.pid)).memory.toFixed(0)} MB`)
  }
  await Promise.all(crowds.map(c => c.stop()))
  await relay.stop()
}

// ---------------------------------------------------------------- no room

/** What the game's own line to the relay says at each limit, in the words that the player reads. */
async function limits() {
  let caller = 0
  // The game opens lines as a browser does, which cannot say where it calls from.
  globalThis.WebSocket = class extends WebSocket {
    constructor(url) {
      const n = caller++
      super(url, { headers: { 'x-snapyard-origin': SECRET, 'x-forwarded-for': `10.99.${n >> 8}.${n & 255}` } })
      this.on('error', () => {}) // a browser has no such event to forget; the line hears that it closed
    }
  }
  const { open, call } = await import('../src/net/relay.ts'),
    timed = async (what, promise) => {
      const from = performance.now(),
        said = await promise.then(
          () => 'let in',
          e => `“${e.message}”`,
        )
      console.log(`  ${what}: ${said}, after ${((performance.now() - from) / 1000).toFixed(1)} s`)
    }
  console.log('\nWith the settings of a real relay:')
  const relay = await startRelay({}),
    first = await open(relay.url, 'island')
  first.door.answer = w => (w.hear = () => {})
  for (let i = 0; i < GUESTS; i++) await call(relay.url, first.code)
  await timed('A fifth player calls a world of four', call(relay.url, first.code))
  let worlds = 1
  const doors = [first.door]
  for (; worlds < 1000; worlds++) {
    const next = await open(relay.url, 'island').catch(() => null)
    if (!next) break
    doors.push(next.door)
  }
  console.log(`  The relay took ${worlds} worlds`)
  await timed('Somebody opens one more', open(relay.url, 'island'))
  await relay.stop()
  for (const d of doors) d.close()

  console.log('When the traffic of the day is used up (a day of 2 MB here):')
  // Eight hosts who each send less than one address may, but together more than the day has.
  const small = await startRelay({ DAILY_GB: '0.002' }),
    ends = []
  for (let i = 0; i < 8; i++) {
    const home = await open(small.url, 'island'),
      wires = []
    home.door.answer = w => wires.push(w)
    const guest = await call(small.url, home.code)
    while (!wires.length) await sleep(5)
    ends.push(
      new Promise(done => (home.door.closed = () => done('host: their world is closed'))),
      new Promise(done => (guest.closed = how => done(`guest: “${how}”`))),
    )
    setTimeout(() => wires[0].send('x'.repeat(400_000)), 500)
  }
  const said = await Promise.race([Promise.all(ends), sleep(20_000).then(() => ['nobody, within 20 seconds'])])
  console.log(`  Cut off: ${[...new Set(said)].join(', ')} (${said.length} lines)`)
  await timed('Somebody opens a world then', open(small.url, 'island'))
  await small.stop()
}

if (!isMainThread) await playRooms(workerData)
else {
  const args = process.argv.slice(2),
    flag = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or),
    only = flag('--only', ''),
    steps = flag('--steps', '40,100,200,400,800,1600').split(',').map(Number)
  if (steps.some(n => !(n >= 4)) || !['', 'ladder', 'limits'].includes(only)) {
    console.log('See the top of scripts/relay-load.mjs for how to use this')
    process.exit(2)
  }
  console.log(`${cpus()[0].model}, ${cpus().length} cores, Node ${process.version}`)
  if (only !== 'limits') await ladder(steps, Number(flag('--seconds', '20')), Number(flag('--workers', '6')))
  if (only !== 'ladder') await limits()
  process.exit(0)
}
