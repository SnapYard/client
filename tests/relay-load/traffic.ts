// Records what a real four-player game sends, for the relay load test to repeat, and prints what is in it.
import { performance } from 'node:perf_hooks'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Act } from '../../src/core/act.ts'
import type { Part } from '../../src/core/build.ts'
import { def } from '../../src/core/catalog.ts'
import { startLook } from '../../src/core/look.ts'
import { Orientation } from '../../src/core/orientation.ts'
import { stanceOf } from '../../src/core/other.ts'
import { Sim } from '../../src/core/sim.ts'
import { startersOf } from '../../src/core/starter.ts'
import { Terrain } from '../../src/core/terrain.ts'
import { IDLE, type Controls } from '../../src/core/vehicle.ts'
import { Guest, knock } from '../../src/net/guest.ts'
import { Host } from '../../src/net/host.ts'
import { pair, type Door, type Wire } from '../../src/net/wire.ts'

interface HostMsg {
  t: number
  to: number[]
  text: string
  droppable?: boolean
}
interface GuestMsg {
  t: number
  from: number
  text: string
  droppable?: boolean
}
export interface Trace {
  name: string
  duration: number
  host: HostMsg[]
  guest: GuestMsg[]
  welcomeBytes: number
  startBytes: number
  parts: number
  hostTickMsPerSec: number
  hostTickMaxMs: number
  hostStringifyMsPerSec: number
  guestHearMsPerSec: number
  guestParseMsPerSec: number
}

const DOWN = new Vector3(0, -1, 0)

function drop(sim: Sim, id: string, x: number, z: number): Act {
  const from = new Vector3(x, sim.terrain.heightAt(x, z) + 6, z)
  const s = sim.snapper.solve(def(id), new Orientation(), sim.snapper.aim(from, DOWN, 20), from, DOWN, 20)!
  return {
    do: 'place',
    def: id,
    color: 1,
    pos: s.pose.pos.toArray(),
    quat: s.pose.quat.toArray() as [number, number, number, number],
    group: s.group?.id ?? 0,
    clip: s.clip === 'ground' ? 'ground' : s.clip ? [s.clip.part.id, s.clip.index] : null,
  }
}

export async function recordScenario(island: 'island' | 'desert', mode: 'busy' | 'idle', seconds = 8): Promise<Trace> {
  await RAPIER.init()
  class Seat {
    sim: Sim
    seat: Part | null = null
    controls: Controls = { ...IDLE }
    steer = 0
    constructor(name: string) {
      this.sim = new Sim(RAPIER, new Terrain(name))
    }
    get stance() {
      return stanceOf(this.sim.character, this, this.sim.worms, this.sim.eagles)
    }
  }
  const h = new Seat(island)
  const kit = startersOf(h.sim.terrain.island)
  kit.car(h.sim, 0, 0)
  kit.flyer(h.sim, 9.1, 0)

  const hostFrames: HostMsg[] = []
  const guestFrames: GuestMsg[] = []
  const wireIds = new Map<Wire, number>()
  let nextId = 1,
    recording = false,
    t0 = 0
  let hostTickMs = 0,
    hostTickMaxMs = 0,
    guestHearMs = 0

  const door: Door = {
    answer: () => {},
    close: () => {},
    all(to, text, droppable?: boolean) {
      if (recording) hostFrames.push({ t: h.sim.time - t0, to: to.map(w => wireIds.get(w)!), text, droppable })
      for (const w of to) w.send(text, droppable)
    },
  } as Door & { all(to: Wire[], text: string, droppable?: boolean): void }

  const host = new Host(h.sim, door, {
    me: () => ({ name: 'Ann', look: startLook(), stance: h.stance, seat: h.seat }),
    joined: () => {},
    left: () => {},
    dressed: () => {},
  })

  const carriers: (() => void)[] = []
  const players: (Seat & { net: Guest; id: number })[] = []

  const frame = () => {
    host.steer()
    if (h.seat) {
      const m = h.sim.vehicles.machineOf(h.seat)
      if (m) {
        m.occupied = true
        m.controls = h.controls
      }
    }
    h.sim.advance(1 / 60)
    const s0 = performance.now()
    host.tick(1 / 60)
    if (recording) {
      const dt = performance.now() - s0
      hostTickMs += dt
      if (dt > hostTickMaxMs) hostTickMaxMs = dt
    }
    for (const c of carriers) c()
    for (const p of players) {
      p.sim.advance(1 / 60)
      p.net.tick(1 / 60)
    }
  }

  const join = async (name: string) => {
    const line = pair(3)
    const id = nextId++
    const origA = line.a.send.bind(line.a)
    let insideAll = false
    const wrappedAll = door.all!
    door.all = (to: Wire[], text: string, ...rest: unknown[]) => {
      insideAll = true
      try {
        ;(wrappedAll as (...a: unknown[]) => void)(to, text, ...rest)
      } finally {
        insideAll = false
      }
    }
    ;(line.a as { send(text: string, droppable?: boolean): void }).send = (text: string, droppable?: boolean) => {
      if (recording && !insideAll) hostFrames.push({ t: h.sim.time - t0, to: [id], text, droppable })
      origA(text)
    }
    const origB = line.b.send.bind(line.b)
    ;(line.b as { send(text: string, droppable?: boolean): void }).send = (text: string, droppable?: boolean) => {
      if (recording) guestFrames.push({ t: h.sim.time - t0, from: id, text, droppable })
      origB(text)
    }
    wireIds.set(line.a, id)
    carriers.push(line.carry)
    door.answer(line.a)
    const met = knock(line.b, name, startLook())
    let done = false
    void met.finally(() => {
      done = true
    })
    for (let i = 0; i < 400 && !done; i++) {
      frame()
      await null
    }
    const from = await met
    const p = new Seat(from.island.id)
    const net = new Guest(from, p.sim, {
      me: () => ({ stance: p.stance, seat: p.seat }),
      joined: () => {},
      left: () => {},
      dressed: () => {},
      out: () => {},
      over: () => {},
    })
    const origHear = line.b.hear
    line.b.hear = text => {
      if (recording) {
        const g0 = performance.now()
        origHear(text)
        guestHearMs += performance.now() - g0
      } else origHear(text)
    }
    const at = net.enter()
    done = false
    void at.finally(() => {
      done = true
    })
    for (let i = 0; i < 400 && !done; i++) {
      frame()
      await null
    }
    p.sim.character.teleport(await at)
    const pl = Object.assign(p, { net, id })
    players.push(pl)
    return pl
  }

  const [p1, p2, p3] = [await join('Bo'), await join('Cy'), await join('Di')]
  for (let i = 0; i < 30; i++) frame()

  const startMsg = JSON.stringify({
    k: 'start',
    t: h.sim.time,
    patch: h.sim.build.describe(h.sim.build.parts.values()),
    worms: h.sim.worms.list.map(w => w.lie),
    at: [0, 0, 0],
    clips: h.sim.build.rules.clips,
  })
  const welcomeMsg = JSON.stringify({ k: 'welcome', id: 1, name: 'Bo', island: h.sim.terrain.island })

  if (mode === 'busy') {
    const carSeat = p1.sim.vehicles.machines.find(m => m.seat && !m.balloons.length)!.seat!
    const flySeat = p2.sim.vehicles.machines.find(m => m.seat && m.balloons.length)!.seat!
    void p1.net.ask({ do: 'release', at: [carSeat.id, 0] })
    void p2.net.ask({ do: 'release', at: [flySeat.id, 0] })
    for (let i = 0; i < 60; i++) frame()
    p1.sim.character.sit(carSeat)
    p1.seat = carSeat
    p1.controls = { ...IDLE, throttle: 0.7, steer: 0.25 }
    p2.sim.character.sit(flySeat)
    p2.seat = flySeat
    void p2.net.ask({ do: 'press', seat: flySeat.id, n: 2 })
    p2.controls = { ...IDLE, throttle: 1, on: 1 << 1 }
    for (let i = 0; i < 30; i++) frame()
  }

  t0 = h.sim.time
  recording = true
  let buildIdx = 0
  for (let f = 0; f < seconds * 60; f++) {
    if (mode === 'busy') {
      // Realistic keyboard driving: discrete steer/channel changes every ~0.6s
      const steer = f % 120 < 40 ? 0.5 : f % 120 < 80 ? -0.5 : 0
      p1.controls = { ...IDLE, throttle: 0.7, steer }
      p2.controls = { ...IDLE, throttle: 1, on: (1 << 1) | (f % 120 < 60 ? 1 << 5 : 0) }
      p3.sim.input.z = -1
      p3.sim.input.x = f % 90 < 45 ? 0.5 : -0.5
      h.sim.input.z = f % 120 < 60 ? 1 : -1
      h.sim.input.x = f % 80 < 40 ? 0.5 : -0.5
      if (f > 0 && f % 120 === 0) {
        try {
          void p3.net.ask(drop(p3.sim, 'brick-2x4', -6 + buildIdx * 1.4, 6))
        } catch {}
        buildIdx++
      }
    }
    frame()
  }
  recording = false

  // Microbenchmark JSON.stringify and JSON.parse cost on the exact recorded messages
  const parsedHost = hostFrames.map(m => JSON.parse(m.text) as unknown)
  const s1 = performance.now()
  for (let r = 0; r < 20; r++) for (const obj of parsedHost) JSON.stringify(obj)
  const stringifyMs = (performance.now() - s1) / 20
  const s2 = performance.now()
  for (let r = 0; r < 20; r++) for (const m of hostFrames) JSON.parse(m.text)
  const parseMs = (performance.now() - s2) / 20

  return {
    name: `${island}-${mode}`,
    duration: seconds,
    host: hostFrames,
    guest: guestFrames,
    welcomeBytes: welcomeMsg.length,
    startBytes: startMsg.length,
    parts: h.sim.build.parts.size,
    hostTickMsPerSec: hostTickMs / seconds,
    hostTickMaxMs,
    hostStringifyMsPerSec: stringifyMs / seconds,
    guestHearMsPerSec: guestHearMs / seconds / 3,
    guestParseMsPerSec: parseMs / seconds,
  }
}

export function inspectTrace(tr: Trace) {
  const byKind = new Map<string, { count: number; bytes: number; max: number }>()
  let nowSample = '',
    nowG = 0,
    nowM = 0,
    nowW = 0,
    nowP = 0,
    nowCount = 0
  for (const m of tr.host) {
    const raw = JSON.parse(m.text) as Record<string, unknown> | unknown[]
    const k = Array.isArray(raw) ? 'now' : String(raw.k)
    const e = byKind.get(k) ?? { count: 0, bytes: 0, max: 0 }
    e.count++
    e.bytes += m.text.length
    e.max = Math.max(e.max, m.text.length)
    byKind.set(k, e)
    if (k === 'now') {
      nowCount++
      const arr = Array.isArray(raw) ? raw : [0, raw.g, raw.m, raw.w, raw.p]
      if (!nowSample && Array.isArray(arr[1]) && arr[1].length) nowSample = m.text
      if (!nowSample) nowSample = m.text
      nowG += arr[1] ? JSON.stringify(arr[1]).length : 0
      nowM += arr[2] ? JSON.stringify(arr[2]).length : 0
      nowW += arr[3] ? JSON.stringify(arr[3]).length : 0
      nowP += arr[4] ? JSON.stringify(arr[4]).length : 0
    }
  }
  const gByKind = new Map<string, { count: number; bytes: number; max: number }>()
  for (const m of tr.guest) {
    const raw = JSON.parse(m.text) as Record<string, unknown> | unknown[]
    const k = Array.isArray(raw) ? 'me' : String(raw.k)
    const e = gByKind.get(k) ?? { count: 0, bytes: 0, max: 0 }
    e.count++
    e.bytes += m.text.length
    e.max = Math.max(e.max, m.text.length)
    gByKind.set(k, e)
  }
  const hostTotal = tr.host.reduce((s, m) => s + m.text.length, 0)
  const hostOutTotal = tr.host.reduce((s, m) => s + m.text.length * m.to.length, 0)
  const guestTotal = tr.guest.reduce((s, m) => s + m.text.length, 0)
  console.log(`\n=== ${tr.name} (${tr.duration}s, 4 players, ${tr.parts} parts) ===`)
  console.log(`  welcome: ${tr.welcomeBytes} B | start: ${tr.startBytes} B`)
  console.log(
    `  Host->relay: ${tr.host.length} frames (${(tr.host.length / tr.duration).toFixed(1)}/s), ${(hostTotal / tr.duration / 1024).toFixed(2)} KB/s in -> ${(hostOutTotal / tr.duration / 1024).toFixed(2)} KB/s out to 3 guests`,
  )
  for (const [k, v] of byKind)
    console.log(
      `    host.${k}: ${v.count} frames (${(v.count / tr.duration).toFixed(1)}/s), avg ${(v.bytes / v.count).toFixed(0)} B, max ${v.max} B, ${(v.bytes / tr.duration / 1024).toFixed(2)} KB/s`,
    )
  if (nowCount)
    console.log(
      `    now fields avg B: g=${(nowG / nowCount).toFixed(0)}, m=${(nowM / nowCount).toFixed(0)}, w=${(nowW / nowCount).toFixed(0)}, p=${(nowP / nowCount).toFixed(0)}`,
    )
  console.log(
    `  Guests->relay (all 3): ${tr.guest.length} frames (${(tr.guest.length / tr.duration).toFixed(1)}/s), ${(guestTotal / tr.duration / 1024).toFixed(2)} KB/s (${(guestTotal / 3 / tr.duration / 1024).toFixed(2)} KB/s each)`,
  )
  for (const [k, v] of gByKind)
    console.log(
      `    guest.${k}: ${v.count} frames (${(v.count / tr.duration).toFixed(1)}/s), avg ${(v.bytes / v.count).toFixed(0)} B, max ${v.max} B`,
    )
  console.log(
    `  Host CPU: tick=${tr.hostTickMsPerSec.toFixed(2)} ms/s (max ${tr.hostTickMaxMs.toFixed(2)} ms), stringify=${tr.hostStringifyMsPerSec.toFixed(2)} ms/s | Guest CPU: hear=${tr.guestHearMsPerSec.toFixed(2)} ms/s, parse=${tr.guestParseMsPerSec.toFixed(2)} ms/s`,
  )
  if (nowSample)
    console.log(
      `  Sample now (${nowSample.length} B): ${nowSample.slice(0, 420)}${nowSample.length > 420 ? '...' : ''}`,
    )
}
