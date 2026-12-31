// A thread of pretend players: replays recorded traffic to the relay in many worlds and times it.
import { performance } from 'node:perf_hooks'
import { parentPort } from 'node:worker_threads'
import { WebSocket } from 'ws'
import type { Trace } from './traffic.ts'

export interface WorkerConfig {
  url: string
  worldCount: number
  traces: Trace[]
  warmupMs: number
  measureMs: number
  deflate: boolean
  seed: number
}

export async function runLoadWorker(cfg: WorkerConfig) {
  interface SimWorld {
    host: WebSocket
    guests: WebSocket[]
    guestIds: number[]
    trace: Trace
    hostIdx: number
    guestIdx: number
    pendingHost: number[][] // per guest index 0..2: queue of tCall
    pendingGuest: number[][] // per guest index 0..2 -> host
    base: number
    timer?: NodeJS.Timeout
  }
  const worlds: SimWorld[] = []
  let measuring = false
  const e2eLat: number[] = []
  const upLat: number[] = []
  let hostFramesSent = 0,
    guestFramesRecv = 0,
    guestFramesSent = 0,
    hostFramesRecv = 0
  let appBytesOut = 0,
    appBytesIn = 0
  let errors = 0
  let wireHostIn0 = 0,
    wireGuestOut0 = 0

  const wsBytes = (ws: WebSocket) => {
    const s = (ws as unknown as { _socket?: { bytesRead: number; bytesWritten: number } })._socket
    return { r: s?.bytesRead ?? 0, w: s?.bytesWritten ?? 0 }
  }

  const openWs = () =>
    new Promise<WebSocket>((yes, no) => {
      const ws = new WebSocket(cfg.url, { perMessageDeflate: cfg.deflate })
      ws.once('open', () => yes(ws))
      ws.once('error', no)
    })

  // Connect worlds in small batches to avoid handshake burst
  for (let i = 0; i < cfg.worldCount; i++) {
    const trace = cfg.traces[(cfg.seed + i) % cfg.traces.length]
    const host = await openWs()
    const code = await new Promise<string>((yes, no) => {
      host.once('message', d => {
        const s = String(d)
        if (s[0] === 'w') yes((JSON.parse(s.slice(1)) as { code: string }).code)
        else no(new Error(`host got ${s}`))
      })
      host.send('{"does":"host"}')
    })
    const guests: WebSocket[] = []
    const guestIds: number[] = []
    const pendingHost: number[][] = [[], [], []]
    const pendingGuest: number[][] = [[], [], []]

    const idWaiters: ((id: number) => void)[] = []
    host.on('message', d => {
      const s = String(d)
      if (s[0] === '+') {
        const id = Number(s.slice(1))
        idWaiters.shift()?.(id)
      } else if (s[0] === 'm') {
        const sp = s.indexOf(' ')
        const gid = Number(s.slice(1, sp))
        const gi = guestIds.indexOf(gid)
        if (gi >= 0) {
          const t0 = pendingGuest[gi].shift()
          if (measuring) {
            hostFramesRecv++
            if (t0 !== undefined && t0 > 0) upLat.push(performance.now() - t0)
          }
        }
      }
    })
    host.on('error', () => {
      errors++
    })

    for (let g = 0; g < 3; g++) {
      const idPromise = new Promise<number>(r => idWaiters.push(r))
      const gs = await openWs()
      await new Promise<void>((yes, no) => {
        gs.once('message', d => {
          if (String(d)[0] === 'w') yes()
          else no(new Error(`guest got ${String(d)}`))
        })
        gs.send(JSON.stringify({ does: 'join', code }))
      })
      const gid = await idPromise
      guestIds.push(gid)
      const gi = g
      gs.on('message', d => {
        const s = String(d)
        if (s[0] === 'm') {
          const t0 = pendingHost[gi].shift()
          if (measuring) {
            guestFramesRecv++
            if (t0 !== undefined && t0 > 0) e2eLat.push(performance.now() - t0)
          }
        }
      })
      gs.on('error', () => {
        errors++
      })
      guests.push(gs)
    }

    const phase = (((cfg.seed * 131 + i * 37) % 1000) / 1000) * trace.duration
    const w: SimWorld = {
      host,
      guests,
      guestIds,
      trace,
      hostIdx: trace.host.findIndex(m => m.t >= phase),
      guestIdx: trace.guest.findIndex(m => m.t >= phase),
      pendingHost,
      pendingGuest,
      base: performance.now() - phase * 1000,
    }
    if (w.hostIdx < 0) w.hostIdx = 0
    if (w.guestIdx < 0) w.guestIdx = 0
    worlds.push(w)
  }

  // Pump trace events with a 4ms tick per worker
  const pump = () => {
    const now = performance.now()
    for (const w of worlds) {
      let rel = (now - w.base) / 1000
      while (rel >= w.trace.duration) {
        w.base += w.trace.duration * 1000
        w.hostIdx = 0
        w.guestIdx = 0
        rel = (now - w.base) / 1000
      }
      // Send due host frames
      while (w.hostIdx < w.trace.host.length && w.trace.host[w.hostIdx].t <= rel) {
        const m = w.trace.host[w.hostIdx++]
        const targets = m.to.map(n => w.guestIds[n - 1]).filter(Boolean)
        if (!targets.length || w.host.readyState !== 1) continue
        const frame = `${m.droppable ? 'd' : 'm'}${targets.join()} ${m.text}`
        const tCall = measuring ? performance.now() : -1
        for (const n of m.to) w.pendingHost[n - 1].push(tCall)
        w.host.send(frame)
        if (measuring) {
          hostFramesSent += m.to.length
          appBytesOut += (1 + m.text.length) * m.to.length
          appBytesIn += frame.length
        }
      }
      // Send due guest frames
      while (w.guestIdx < w.trace.guest.length && w.trace.guest[w.guestIdx].t <= rel) {
        const m = w.trace.guest[w.guestIdx++]
        const gi = m.from - 1
        const gs = w.guests[gi]
        if (!gs || gs.readyState !== 1) continue
        const frame = `${m.droppable ? 'd' : 'm'}${m.text}`
        w.pendingGuest[gi].push(measuring ? performance.now() : -1)
        gs.send(frame)
        if (measuring) {
          guestFramesSent++
          appBytesIn += frame.length
          appBytesOut += 2 + String(w.guestIds[gi]).length + m.text.length
        }
      }
    }
  }

  const loop = setInterval(pump, 4)

  const totalWire = () => {
    let r = 0,
      w = 0
    for (const wd of worlds) {
      const hb = wsBytes(wd.host)
      r += hb.r
      w += hb.w
      for (const g of wd.guests) {
        const gb = wsBytes(g)
        r += gb.r
        w += gb.w
      }
    }
    return { r, w }
  }

  parentPort!.postMessage({ type: 'connected', negotiatedDeflate: worlds[0]?.host.extensions ?? '' })

  parentPort!.on('message', (msg: { cmd: string }) => {
    if (msg.cmd === 'start-measure') {
      const b = totalWire()
      wireHostIn0 = b.w
      wireGuestOut0 = b.r
      measuring = true
      parentPort!.postMessage({ type: 'measuring' })
    } else if (msg.cmd === 'stop-measure') {
      measuring = false
      const b = totalWire()
      clearInterval(loop)
      for (const w of worlds) {
        w.host.terminate()
        for (const g of w.guests) g.terminate()
      }
      parentPort!.postMessage({
        type: 'done',
        e2eLat,
        upLat,
        hostFramesSent,
        guestFramesRecv,
        guestFramesSent,
        hostFramesRecv,
        appBytesOut,
        appBytesIn,
        wireBytesToRelay: b.w - wireHostIn0,
        wireBytesFromRelay: b.r - wireGuestOut0,
        errors,
      })
    }
  })
}
