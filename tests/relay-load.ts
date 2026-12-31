// Load test and traffic inspector for the Snapyard multiplayer relay.
// Usage:
//   node tests/relay-load.ts --inspect
//   node tests/relay-load.ts --worlds 50 --seconds 30
//   node tests/relay-load.ts --sweep 20,50,100,150,200 --seconds 25
//   node tests/relay-load.ts --worlds 50 --cells 2       the same through a router with that many cells behind it
import { fork } from 'node:child_process'
import { cpus, totalmem } from 'node:os'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, workerData } from 'node:worker_threads'
import { route } from '../relay/router.ts'
import { serve } from '../relay/server.ts'
import { runLoadWorker, type WorkerConfig } from './relay-load/players.ts'
import { inspectTrace, recordScenario, type Trace } from './relay-load/traffic.ts'

const SECRET = 'only-for-this-bench'
interface Stats {
  elapsedMs: number
  cpuUserMs: number
  cpuSysMs: number
  rssMB: number
  heapMB: number
  extMB: number
  abMB: number
  sentBytes: number
  worlds: number
  eldP50: number
  eldP95: number
  eldP99: number
  eldMax: number
}
/** Answers the bench from a child process: how busy it has been since it was last asked to start counting. */
function meter(port: number, sent: () => number, worlds: () => number, stop: () => Promise<void>) {
  const eld = monitorEventLoopDelay({ resolution: 1 })
  eld.enable()
  let baseCpu = process.cpuUsage()
  let baseTime = performance.now()
  let baseSent = sent()

  process.on('message', async (msg: { cmd: string }) => {
    if (msg.cmd === 'reset') {
      eld.reset()
      baseCpu = process.cpuUsage()
      baseTime = performance.now()
      baseSent = sent()
      process.send!({ type: 'reset-ok' })
    } else if (msg.cmd === 'stats') {
      const cpu = process.cpuUsage(baseCpu)
      const elapsedMs = performance.now() - baseTime
      const mem = process.memoryUsage()
      process.send!({
        type: 'stats',
        elapsedMs,
        cpuUserMs: cpu.user / 1000,
        cpuSysMs: cpu.system / 1000,
        rssMB: mem.rss / 1048576,
        heapMB: mem.heapUsed / 1048576,
        extMB: mem.external / 1048576,
        abMB: mem.arrayBuffers / 1048576,
        sentBytes: sent() - baseSent,
        worlds: worlds(),
        eldP50: eld.percentile(50) / 1e6,
        eldP95: eld.percentile(95) / 1e6,
        eldP99: eld.percentile(99) / 1e6,
        eldMax: eld.max / 1e6,
      } satisfies Stats & { type: string })
    } else if (msg.cmd === 'stop') {
      eld.disable()
      await stop()
      process.exit(0)
    }
  })
  process.send!({ type: 'ready', port })
}
// ---- Isolated relay child process: alone, or as a cell behind a router ----
async function runRelayServer() {
  const worldsMax = Number(process.env.BENCH_WORLDS ?? 500)
  const relay = await serve({
    port: 0,
    host: '127.0.0.1',
    worlds: worldsMax,
    perAddress: worldsMax * 6,
    worldsPerAddress: worldsMax,
    calls: worldsMax * 20,
    daily: 10_000,
    ...(process.env.BENCH_CELL ? { cell: true, secret: SECRET } : {}),
  })
  meter(
    relay.port,
    () => relay.sent,
    () => relay.worlds.size,
    () => relay.stop(),
  )
}
// ---- Isolated router child process ----
async function runRouter() {
  const cells = (process.env.BENCH_CELLS ?? '').split(',').map(port => ({ host: '127.0.0.1', port: Number(port) }))
  const router = await route({ port: 0, host: '127.0.0.1', secret: SECRET, cells })
  meter(
    router.port,
    () => 0,
    () => 0,
    () => router.stop(),
  )
}
/** Starts this file again as a child of that kind, and waits until it listens. */
async function child(kind: string, env: Record<string, string>) {
  const proc = fork(fileURLToPath(import.meta.url), [kind], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  })
  const port = await new Promise<number>(yes => {
    proc.once('message', (m: { type: string; port: number }) => {
      if (m.type === 'ready') yes(m.port)
    })
  })
  const ask = <T>(cmd: string) =>
    new Promise<T>(yes => {
      proc.once('message', yes)
      proc.send({ cmd })
    })
  return {
    port,
    reset: () => ask<void>('reset'),
    stats: () => ask<Stats>('stats'),
    stop: () =>
      new Promise<void>(yes => {
        proc.once('exit', () => yes())
        proc.send({ cmd: 'stop' })
      }),
  }
}

function pct(sorted: number[], p: number) {
  if (!sorted.length) return 0
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
}

async function runBench(
  worldCount: number,
  seconds: number,
  traces: Trace[],
  deflate: boolean,
  workerCount = 4,
  cellCount = 0,
) {
  const selfPath = fileURLToPath(import.meta.url)
  const places = String(Math.max(250, worldCount + 20))
  const servers = await Promise.all(
    Array.from({ length: cellCount || 1 }, () =>
      child('--server', { BENCH_WORLDS: places, ...(cellCount ? { BENCH_CELL: '1' } : {}) }),
    ),
  )
  const router = cellCount ? await child('--router', { BENCH_CELLS: servers.map(s => s.port).join() }) : null
  const url = `ws://127.0.0.1:${(router ?? servers[0]).port}`

  const nWorkers = Math.min(workerCount, worldCount)
  const workers: Worker[] = []
  let negotiated = ''
  const perWorker = Math.floor(worldCount / nWorkers)
  const rem = worldCount % nWorkers

  await Promise.all(
    Array.from(
      { length: nWorkers },
      (_, wi) =>
        new Promise<void>((yes, no) => {
          const count = perWorker + (wi < rem ? 1 : 0)
          const w = new Worker(selfPath, {
            workerData: {
              url,
              worldCount: count,
              traces,
              warmupMs: 3000,
              measureMs: seconds * 1000,
              deflate,
              seed: wi * 17,
            } satisfies WorkerConfig,
          })
          workers.push(w)
          w.once('message', (m: { type: string; negotiatedDeflate: string }) => {
            if (m.type === 'connected') {
              negotiated = m.negotiatedDeflate
              yes()
            }
          })
          w.once('error', no)
        }),
    ),
  )

  // Warmup 3 seconds
  await new Promise(r => setTimeout(r, 3000))

  // Reset relay stats and start measuring
  await Promise.all([...servers, ...(router ? [router] : [])].map(p => p.reset()))
  await Promise.all(
    workers.map(
      w =>
        new Promise<void>(yes => {
          w.once('message', () => yes())
          w.postMessage({ cmd: 'start-measure' })
        }),
    ),
  )

  await new Promise(r => setTimeout(r, seconds * 1000))

  const cellStats = await Promise.all(servers.map(p => p.stats()))
  const routerStats = await router?.stats()
  const total = (pick: (s: Stats) => number) => cellStats.reduce((n, s) => n + pick(s), 0)
  // The cells together, as if they were one relay. Delays are those of the worst of them.
  const serverStats: Stats = {
    ...cellStats[0],
    cpuUserMs: total(s => s.cpuUserMs),
    cpuSysMs: total(s => s.cpuSysMs),
    rssMB: total(s => s.rssMB),
    heapMB: total(s => s.heapMB),
    extMB: total(s => s.extMB),
    abMB: total(s => s.abMB),
    sentBytes: total(s => s.sentBytes),
    worlds: total(s => s.worlds),
    eldP50: Math.max(...cellStats.map(s => s.eldP50)),
    eldP95: Math.max(...cellStats.map(s => s.eldP95)),
    eldP99: Math.max(...cellStats.map(s => s.eldP99)),
    eldMax: Math.max(...cellStats.map(s => s.eldMax)),
  }

  const workerResults = await Promise.all(
    workers.map(
      w =>
        new Promise<{
          e2eLat: number[]
          upLat: number[]
          hostFramesSent: number
          guestFramesRecv: number
          guestFramesSent: number
          hostFramesRecv: number
          appBytesOut: number
          appBytesIn: number
          wireBytesToRelay: number
          wireBytesFromRelay: number
          errors: number
        }>(yes => {
          w.once('message', m => {
            void w.terminate()
            yes(m)
          })
          w.postMessage({ cmd: 'stop-measure' })
        }),
    ),
  )

  await router?.stop()
  await Promise.all(servers.map(p => p.stop()))

  const e2e = workerResults.flatMap(r => r.e2eLat).sort((a, b) => a - b)
  const up = workerResults.flatMap(r => r.upLat).sort((a, b) => a - b)
  const appOut = workerResults.reduce((s, r) => s + r.appBytesOut, 0)
  const appIn = workerResults.reduce((s, r) => s + r.appBytesIn, 0)
  const wireTo = workerResults.reduce((s, r) => s + r.wireBytesToRelay, 0)
  const wireFrom = workerResults.reduce((s, r) => s + r.wireBytesFromRelay, 0)
  const hSent = workerResults.reduce((s, r) => s + r.hostFramesSent, 0)
  const gRecv = workerResults.reduce((s, r) => s + r.guestFramesRecv, 0)
  const errs = workerResults.reduce((s, r) => s + r.errors, 0)
  const sec = serverStats.elapsedMs / 1000
  const cpuPct = ((serverStats.cpuUserMs + serverStats.cpuSysMs) / serverStats.elapsedMs) * 100
  const cpuUserPct = (serverStats.cpuUserMs / serverStats.elapsedMs) * 100
  const cpuSysPct = (serverStats.cpuSysMs / serverStats.elapsedMs) * 100

  console.log(
    `\n--- Load test: ${worldCount} busy 4-player worlds (${worldCount * 4} sockets), ${sec.toFixed(1)}s, deflate=${deflate} (ext="${negotiated}")${cellCount ? `, through a router with ${cellCount} ${cellCount === 1 ? 'cell' : 'cells'} (worlds on each: ${cellStats.map(s => s.worlds).join(', ')})` : ''} ---`,
  )
  if (routerStats) {
    const all = ((routerStats.cpuUserMs + routerStats.cpuSysMs) / routerStats.elapsedMs) * 100
    console.log(
      `  Router CPU: ${all.toFixed(1)}% of 1 core (user ${((routerStats.cpuUserMs / routerStats.elapsedMs) * 100).toFixed(1)}%, sys ${((routerStats.cpuSysMs / routerStats.elapsedMs) * 100).toFixed(1)}%) | per world: ${(all / worldCount).toFixed(3)}% | RSS ${routerStats.rssMB.toFixed(1)} MB | EL delay (ms): p50=${routerStats.eldP50.toFixed(2)} p99=${routerStats.eldP99.toFixed(2)} max=${routerStats.eldMax.toFixed(2)}`,
    )
  }
  console.log(
    `  Relay CPU: ${cpuPct.toFixed(1)}% of 1 core (user ${cpuUserPct.toFixed(1)}%, sys ${cpuSysPct.toFixed(1)}%) | per world: ${(cpuPct / worldCount).toFixed(3)}%`,
  )
  console.log(
    `  Relay Mem: RSS ${serverStats.rssMB.toFixed(1)} MB (heap ${serverStats.heapMB.toFixed(1)}, ext ${serverStats.extMB.toFixed(1)}, ab ${serverStats.abMB.toFixed(1)}) | per world: ${(serverStats.rssMB / worldCount).toFixed(2)} MB`,
  )
  console.log(
    `  Delay host->guest (ms): p50=${pct(e2e, 0.5).toFixed(2)}  p95=${pct(e2e, 0.95).toFixed(2)}  p99=${pct(e2e, 0.99).toFixed(2)}  max=${pct(e2e, 1).toFixed(2)}  (n=${e2e.length})`,
  )
  console.log(
    `  Delay guest->host (ms): p50=${pct(up, 0.5).toFixed(2)}  p95=${pct(up, 0.95).toFixed(2)}  p99=${pct(up, 0.99).toFixed(2)}`,
  )
  console.log(
    `  Relay EL delay (ms):    p50=${serverStats.eldP50.toFixed(2)}  p95=${serverStats.eldP95.toFixed(2)}  p99=${serverStats.eldP99.toFixed(2)}  max=${serverStats.eldMax.toFixed(2)}`,
  )
  console.log(
    `  Bandwidth (total):      app out ${(appOut / sec / 1024).toFixed(1)} KB/s | wire egress (relay.sent) ${(serverStats.sentBytes / sec / 1024).toFixed(1)} KB/s (${(serverStats.sentBytes / sec / 1024 / worldCount).toFixed(2)} KB/s/world) | ratio ${((serverStats.sentBytes / appOut) * 100).toFixed(1)}%`,
  )
  console.log(
    `  Bandwidth (client tcp): to-relay ${(wireTo / sec / 1024).toFixed(1)} KB/s (app ${(appIn / sec / 1024).toFixed(1)}) | from-relay ${(wireFrom / sec / 1024).toFixed(1)} KB/s | 60GB/day = ${(60e9 / (serverStats.sentBytes / sec) / 3600).toFixed(1)}h at this load`,
  )
  console.log(`  Frames: host->guest sent=${hSent} recv=${gRecv}, errors=${errs}`)
}

if (!isMainThread) {
  await runLoadWorker(workerData as WorkerConfig)
} else if (process.argv.includes('--server')) {
  await runRelayServer()
} else if (process.argv.includes('--router')) {
  await runRouter()
} else {
  const args = process.argv.slice(2)
  const flag = (k: string, defVal: string) => {
    const i = args.indexOf(k)
    return i >= 0 && args[i + 1] ? args[i + 1] : defVal
  }
  console.log(
    `Machine: ${cpus()[0].model} (${cpus().length} cores, ${(totalmem() / 1073741824).toFixed(0)} GB RAM), Node ${process.version}, ${process.platform}/${process.arch}`,
  )

  const tRec = performance.now()
  const islandBusy = await recordScenario('island', 'busy', 8)
  const desertBusy = await recordScenario('desert', 'busy', 8)
  if (args.includes('--inspect')) {
    const islandIdle = await recordScenario('island', 'idle', 6)
    const desertIdle = await recordScenario('desert', 'idle', 6)
    inspectTrace(islandBusy)
    inspectTrace(desertBusy)
    inspectTrace(islandIdle)
    inspectTrace(desertIdle)
    process.exit(0)
  }
  console.log(
    `Recorded real 4-player game traffic in ${((performance.now() - tRec) / 1000).toFixed(1)}s (island: ${(islandBusy.host.reduce((s, m) => s + m.text.length, 0) / islandBusy.duration / 1024).toFixed(1)} KB/s, desert: ${(desertBusy.host.reduce((s, m) => s + m.text.length, 0) / desertBusy.duration / 1024).toFixed(1)} KB/s)`,
  )

  const seconds = Number(flag('--seconds', '20'))
  const deflate = !args.includes('--no-deflate')
  const workers = Number(flag('--workers', '4'))
  const sweep = flag('--sweep', '')
  const counts = sweep ? sweep.split(',').map(Number) : [Number(flag('--worlds', '50'))]
  const cells = Number(flag('--cells', '0'))
  for (const n of counts) await runBench(n, seconds, [islandBusy, desertBusy], deflate, workers, cells)
}
