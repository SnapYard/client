import { dayOver, fullToday } from './full.ts'
import type { Door, Ending, Listed, Wire } from './wire.ts'

/** Carries messages between computers through a relay (see relay/server.ts), and picks up again after a dropped connection. */
const WHY: Record<number, string> = {
  4001: 'That island isn’t open',
  4002: 'That island is full',
  4003: 'That island has closed',
  4004: 'The connection was closed',
  4005: 'The relay is busy. Try again in a minute',
  4006: 'The connection was closed',
  4008: 'Your party is open in another window',
}
/** What it means for a visitor. Their place is gone after a long absence, but the island may still be there. */
const HOW: Record<number, Ending> = { 4003: 'closed', 4004: 'removed' }
/** Seconds to keep trying to get back. The relay keeps a place for about as long. */
const PATIENCE = 28,
  /** And to get in at all: the host may be cut off for a moment, or a phone just waking up. */
  FIRST = 12

interface Hello {
  does: 'host' | 'join' | 'party'
  group?: string
  code?: string
  key?: string
  who?: string
  /** A party's link, the island that it starts on, and the key of our place in it. See net/party.ts. */
  party?: string
  island?: string
  seat?: string
}
/** One connection that comes back by itself. `hear` gets whole frames. */
export function line(
  url: string,
  hello: Hello,
  hear: (kind: string, rest: string) => void,
  over: (why: string, how: Ending) => void,
  trouble: (cut: boolean) => void,
) {
  let socket: WebSocket | null = null,
    done = false,
    lost = 0,
    tries = 0,
    known = false,
    welcomed = false,
    timer: ReturnType<typeof setTimeout> | undefined,
    // A line can go dead without closing, and a browser may take many minutes to say so. The relay sends
    // a word now and then, with how many milliseconds may pass before the next. Older ones say nothing.
    quiet = 0,
    deadline = Infinity,
    looked = performance.now()
  const watch = setInterval(() => {
    const now = performance.now()
    // After a sleep, what has come meanwhile is still waiting to be read.
    if (now - looked > 3000) deadline = Math.max(deadline, now + 3000)
    looked = now
    if (!welcomed || now < deadline) return
    again()
  }, 500)
  /** Calls afresh, without waiting to hear that the old line is dead. */
  const again = () => {
    if (!lost) {
      lost = performance.now()
      if (known) trouble(true)
    }
    tries = 0
    clearTimeout(timer)
    const dead = socket
    dial()
    dead?.close()
  }
  // Back on a network, perhaps another one: what was open before is of no use.
  const online = () => {
    if (known || lost) again()
  }
  globalThis.addEventListener?.('online', online)
  const stop = () => {
    done = true
    welcomed = false
    clearTimeout(timer)
    clearInterval(watch)
    globalThis.removeEventListener?.('online', online)
  }
  const end = (why: string, how: Ending = 'lost') => {
    if (done) return
    stop()
    socket?.close()
    over(why, how)
  }
  const dial = () => {
    welcomed = false
    deadline = Infinity
    const s = (socket = new WebSocket(url)),
      slow = setTimeout(() => s.close(), 8000)
    s.onopen = () => s.send(JSON.stringify(hello))
    s.onmessage = e => {
      if (s !== socket || done || typeof e.data !== 'string' || !e.data.length) return
      const kind = e.data[0],
        rest = e.data.slice(1)
      if (kind === '.') {
        quiet = Number(rest) || 0
        deadline = quiet ? performance.now() + quiet : Infinity
        return
      }
      // Something long is on its way, and nothing else can be heard until all of it is here.
      if (kind === ':') deadline = Math.max(deadline, performance.now() + quiet + (Number(rest) || 0))
      else if (quiet) deadline = Math.max(deadline, performance.now() + quiet)
      if (kind === ':') return
      if (kind === 'w') {
        let w: { code?: string; key: string }
        try {
          w = JSON.parse(rest) as typeof w
        } catch {
          s.close()
          return
        }
        clearTimeout(slow)
        hello.key = w.key
        hello.code ??= w.code
        known = welcomed = true
        if (lost) trouble(false)
        lost = tries = 0
      }
      hear(kind, rest)
    }
    s.onclose = e => {
      clearTimeout(slow)
      if (s !== socket || done) return
      welcomed = false
      const day = dayOver(e.reason)
      if (day || WHY[e.code]) {
        end(fullToday(day) || WHY[e.code], day ?? HOW[e.code])
        return
      }
      if (!lost) {
        lost = performance.now()
        if (known) trouble(true)
      }
      if (performance.now() - lost > (known ? PATIENCE : FIRST) * 1000) {
        end(
          known
            ? 'The connection was lost'
            : e.code === 4007
              ? 'Whoever opened that island has lost their connection'
              : 'The relay can’t be reached',
        )
        return
      }
      timer = setTimeout(dial, Math.min(3000, 250 * 2 ** tries++))
    }
  }
  dial()
  return {
    send(frame: string) {
      if (socket?.readyState === 1 && welcomed) socket.send(frame)
    },
    /** Bytes waiting to go out. */
    get waiting() {
      return socket?.bufferedAmount ?? 0
    },
    quit() {
      if (done) return
      if (socket?.readyState === 1) socket.send('q') // after our hello, so that it knows who is leaving
      stop()
      socket?.close()
    },
    /** Drops the connection as a bad network would. For tests. */
    trip() {
      socket?.close()
    },
  }
}
const blank = () => ({ hear: (_: string) => {}, closed: () => {}, gap: () => {} })

export interface Opened {
  door: Door
  code: string
}
/** Opens a world. Gives its door and the code others need. */
export function open(url: string, group?: string, with_: { party?: string; seat?: string } = {}): Promise<Opened> {
  return new Promise((yes, no) => {
    const wires = new Map<number, Wire>(),
      // Whom we have sent away, until the relay says that they are gone. While we are cut off it does not hear us.
      away = new Map<number, string>()
    let ready = false,
      text = ''
    const send = (id: number, how: 'x' | 'b', late = false) => {
      if (!wires.delete(id)) return
      away.set(id, how)
      // A relay from before it knew of `t` takes no notice of it, so they are taken out as well.
      if (late) l.send(`t${id}`)
      l.send(`${how}${id}`)
    }
    const add = (id: number) => {
      const w: Wire = {
        ...blank(),
        send: (t, drop) => l.send(`${drop ? 'd' : 'm'}${id} ${t}`),
        close: () => send(id, 'x'),
        bar: () => send(id, 'b'),
        lead: () => l.send(`l${id}`),
        late: () => send(id, 'x', true),
      }
      wires.set(id, w)
      door.answer(w)
    }
    const drop = (id: number) => {
      const w = wires.get(id)
      if (w && wires.delete(id)) w.closed()
    }
    const door: Door & { trip(): void } = {
      trip: () => l.trip(),
      answer: () => {},
      closed: () => {},
      close: () => {
        wires.clear()
        l.quit()
      },
      busy: () => l.waiting > 128_000,
      list: t => {
        text = t ?? ''
        l.send(`p${text}`)
      },
      all: (list, text, drop) => {
        const ids = [...wires].filter(([, w]) => list.includes(w)).map(([id]) => id)
        if (ids.length) l.send(`${drop ? 'd' : 'm'}${ids.join()} ${text}`)
      },
    }
    const l = line(
      url,
      { does: 'host', group, ...with_ },
      (kind, rest) => {
        if (kind === 'm') {
          const at = rest.indexOf(' ')
          if (at > 0) wires.get(Number(rest.slice(0, at)))?.hear(rest.slice(at + 1))
        } else if (kind === '+') add(Number(rest))
        else if (kind === '-') {
          away.delete(Number(rest))
          drop(Number(rest))
        } else if (kind === '~') wires.get(Number(rest))?.gap()
        else if (kind === 'w') {
          const w = JSON.parse(rest) as { code: string; guests: number[] }
          for (const id of [...wires.keys()]) if (!w.guests.includes(id)) drop(id)
          for (const id of w.guests)
            if (away.has(id)) l.send(`${away.get(id)}${id}`)
            else if (!wires.has(id)) add(id) // they came while we were cut off
          for (const id of [...away.keys()]) if (!w.guests.includes(id)) away.delete(id)
          if (text || ready) l.send(`p${text}`) // it may have changed while we were cut off
          if (!ready) {
            ready = true
            yes({ door, code: w.code })
          }
        }
      },
      (why, how) => {
        if (!ready) {
          no(new Error(why))
          return
        }
        for (const id of [...wires.keys()]) drop(id)
        door.closed?.(how)
      },
      cut => door.trouble?.(cut),
    )
  })
}

/** The worlds anyone may join. */
export async function list(url: string): Promise<Listed[]> {
  return tidyList(await browse(url))
}
/** Older relays send just the joinable worlds. A new one also counts people in full public worlds. */
export async function directory(url: string) {
  const data = await browse(url, true),
    more = new Map<string, number>()
  if (Array.isArray(data?.more))
    for (const pair of data.more)
      if (Array.isArray(pair) && typeof pair[0] === 'string' && Number.isSafeInteger(pair[1]) && pair[1] > 0)
        more.set(pair[0], pair[1])
  return { open: tidyList(data?.open ?? data), more }
}
async function browse(url: string, all = false) {
  const r = await fetch(`${url.replace(/^ws/, 'http').replace(/\/+$/, '')}/list`, {
    signal: AbortSignal.timeout(8000),
    headers: all ? { Accept: 'application/vnd.snapyard.directory+json' } : {},
  })
  if (r.status === 429) throw new Error('Too many looks at once. Try again in a minute')
  if (!r.ok) throw new Error(fullToday(await r.text()) || WHY[4005])
  return r.json()
}
const tidyList = (v: unknown): Listed[] =>
  (Array.isArray(v) ? (v as Partial<Listed>[]) : []).filter(
    (l): l is Listed =>
      !!l &&
      typeof l.code === 'string' &&
      /^[a-z0-9]{1,20}$/.test(l.code) &&
      Number.isInteger(l.free) &&
      typeof l.text === 'string',
  )

/** Calls the host of a world. `who` tells the relay our browser from others in the same house. */
export function call(url: string, code: string, who?: string, seat?: string): Promise<Wire> {
  return new Promise((yes, no) => {
    let ready = false
    const wire: Wire & { trip(): void } = {
      ...blank(),
      send: (t, drop) => l.send(`${drop ? 'd' : 'm'}${t}`),
      close: () => l.quit(),
      trip: () => l.trip(),
    }
    const l = line(
      url,
      { does: 'join', code, who, seat },
      (kind, rest) => {
        if (kind === 'm') wire.hear(rest)
        else if (kind === '~') wire.gap()
        else if (kind === 'w')
          if (ready) wire.gap()
          else {
            ready = true
            yes(wire)
          }
      },
      (why, how) => {
        if (ready) wire.closed(how)
        else no(new Error(why))
      },
      cut => wire.trouble?.(cut),
    )
  })
}
