import type { Door, Ending, Listed, Wire } from './wire.ts'

/** Carries messages between tabs of one browser, with no server. The relay will do the same between computers. */
interface Note {
  to: string
  from: string
  text?: string
  does?: 'call' | 'answer' | 'bye' | 'out' | 'still'
}
/** Seconds of silence before the other side counts as gone. A hidden tab may only wake once a minute, unless a Ticker keeps it going. */
const SILENCE = 12
/** Where open worlds answer whoever asks which there are, and the guests one takes. */
const BOARD = 'snapyard-list',
  SEATS = 3
const name = () => crypto.randomUUID().slice(0, 8)

function line(channel: BroadcastChannel, me: string, them: string, done: () => void): Wire & { got(n: Note): void } {
  let open = true,
    heard = performance.now()
  const post = (n: Partial<Note>) => channel.postMessage({ to: them, from: me, ...n })
  const beat = setInterval(() => {
    if (performance.now() - heard > SILENCE * 1000 && !document.hidden) end()
    else post({ does: 'still' })
  }, 2000)
  const end = (how: Ending = 'closed') => {
    if (!open) return
    open = false
    clearInterval(beat)
    done()
    wire.closed(how)
  }
  const leave = (does: 'bye' | 'out') => {
    if (!open) return
    post({ does })
    open = false
    clearInterval(beat)
    done()
  }
  const wire = {
    send: (text: string) => {
      if (open) post({ text })
    },
    hear: (_: string) => {},
    closed: (_?: Ending) => {},
    gap: () => {},
    close: () => leave('bye'),
    bar: () => leave('out'),
    got: (n: Note) => {
      heard = performance.now()
      if (n.does === 'bye') end()
      else if (n.does === 'out') end('removed')
      else if (n.text !== undefined) wire.hear(n.text)
    },
  }
  return wire
}

export function open(code: string): Door {
  const channel = new BroadcastChannel(`snapyard-${code}`),
    lines = new Map<string, ReturnType<typeof line>>()
  const board = new BroadcastChannel(BOARD)
  let about = ''
  board.onmessage = (e: MessageEvent<unknown>) => {
    if (about && ((e.data === 'who' && lines.size < SEATS) || e.data === 'activity'))
      board.postMessage({ code, free: SEATS - lines.size, text: about } satisfies Listed)
  }
  const door: Door = {
    answer: () => {},
    list: text => {
      about = text ?? ''
    },
    close: () => {
      board.close()
      for (const l of [...lines.values()]) l.close()
      channel.close()
    },
  }
  channel.onmessage = (e: MessageEvent<Note>) => {
    const n = e.data
    if (n.to === 'host' && n.does === 'call' && !lines.has(n.from)) {
      const l = line(channel, 'host', n.from, () => lines.delete(n.from))
      lines.set(n.from, l)
      channel.postMessage({ to: n.from, from: 'host', does: 'answer' } satisfies Note)
      door.answer(l)
    } else if (n.to === 'host') lines.get(n.from)?.got(n)
  }
  return door
}

/** The worlds in this browser that anyone may join. */
export function list(patience = 400, includeFull = false): Promise<Listed[]> {
  return new Promise(yes => {
    const board = new BroadcastChannel(BOARD),
      found: Listed[] = []
    board.onmessage = (e: MessageEvent<Listed>) => {
      const w = e.data
      if (
        w &&
        typeof w.code === 'string' &&
        typeof w.text === 'string' &&
        (includeFull || w.free > 0) &&
        !found.some(f => f.code === w.code)
      )
        found.push(w)
    }
    board.postMessage(includeFull ? 'activity' : 'who')
    setTimeout(() => {
      board.close()
      yes(found)
    }, patience)
  })
}

/** Calls the host of a world. Fails if nobody answers. */
export function call(code: string, patience = 5000): Promise<Wire> {
  return new Promise((yes, no) => {
    const channel = new BroadcastChannel(`snapyard-${code}`),
      me = name()
    let l: ReturnType<typeof line> | null = null
    const ring = () => channel.postMessage({ to: 'host', from: me, does: 'call' } satisfies Note),
      again = setInterval(ring, 700)
    const late = setTimeout(() => {
      clearInterval(again)
      channel.close()
      no(new Error('Nobody answered'))
    }, patience)
    channel.onmessage = (e: MessageEvent<Note>) => {
      const n = e.data
      if (n.to !== me) return
      if (n.does === 'answer' && !l) {
        clearInterval(again)
        clearTimeout(late)
        l = line(channel, me, 'host', () => channel.close())
        yes(l)
      } else l?.got(n)
    }
    ring()
  })
}
