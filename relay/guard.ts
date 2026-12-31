import type { EventEmitter } from 'node:events'
import type { ServerResponse } from 'node:http'
import type { WebSocket } from 'ws'
import { CLOSED } from './options.ts'

/** Kinds of fault that are written down, so that nobody can fill the disk by finding more of them. */
const KINDS = 50
interface Heard {
  message: [said: Buffer, binary: boolean]
  ping: [said: Buffer]
  pong: []
  error: [e: Error]
  close: [code: number]
}

/**
 * Keeps a fault of ours to the connection that brought it out. Whatever listens to a socket or answers a request goes through here:
 * if it fails, that one line is closed, and everybody else plays on. The log hears of each kind of fault once, with the place in the
 * code. It does not hear the words of the error, because they can hold what a player said.
 */
export class Guard {
  private readonly kinds = new Set<string>()
  private readonly note: (text: string) => void
  constructor(note: (text: string) => void) {
    this.note = note
  }
  /** Does something for one connection, at once or in its own time. If it fails, `failed` sees to that connection. */
  run(what: string, does: () => unknown, failed: () => void = () => {}) {
    const caught = (e: unknown) => {
      this.tell(what, e)
      try {
        failed()
      } catch (e) {
        this.tell(`${what}, on closing it`, e)
      }
    }
    try {
      const done = does()
      if (done instanceof Promise) done.catch(caught)
    } catch (e) {
      caught(e)
    }
  }
  /** The same for one line. When it brings out a fault it is heard no more, and is closed like one that sends nonsense. */
  line(socket: WebSocket, what: string, does: () => unknown) {
    this.run(what, does, () => {
      socket.removeAllListeners('message')
      socket.close(CLOSED.nonsense)
    })
  }
  /** Listens to a line. */
  on<K extends keyof Heard>(socket: WebSocket, what: K, hear: (...said: Heard[K]) => void) {
    ;(socket as EventEmitter).on(what, (...said: unknown[]) =>
      this.line(socket, what, () => hear(...(said as Heard[K]))),
    )
  }
  once<K extends keyof Heard>(socket: WebSocket, what: K, hear: (...said: Heard[K]) => void) {
    ;(socket as EventEmitter).once(what, (...said: unknown[]) =>
      this.line(socket, what, () => hear(...(said as Heard[K]))),
    )
  }
  /** Answers a request. If that fails, the answer is that it did, or the line is dropped when an answer has begun. */
  answer(r: ServerResponse, does: () => unknown) {
    this.run('a request', does, () => {
      if (r.headersSent) r.destroy()
      else r.writeHead(500).end()
    })
  }
  private tell(what: string, e: unknown) {
    const name = e instanceof Error ? e.name : typeof e,
      at = e instanceof Error ? (e.stack ?? '').split('\n').filter(l => /^\s+at /.test(l)) : [],
      kind = [what, name, ...at.slice(0, 3)].join('\n')
    if (this.kinds.has(kind) || this.kinds.size >= KINDS) return
    this.kinds.add(kind)
    this.note([`A fault in ${what}, noted once: ${name}`, ...at].join('\n'))
  }
}
