import { type DatabaseReference, onValue } from 'firebase/database'
import type { Blocks } from '../blocks.ts'

/** Remembers what is at one place in the database for as long as it is wanted. */
export class Watch<T> {
  value: T | null = null
  /** Whether the database has answered yet. */
  known = false
  readonly stop: () => void
  constructor(at: DatabaseReference, changed: () => void) {
    this.stop = onValue(
      at,
      s => {
        this.value = s.val() as T | null
        this.known = true
        changed()
      },
      () => {
        this.value = null // no longer allowed to look
        this.known = true
        changed()
      },
    )
  }
}

export type Times = Record<string, number>
/** Where one page of somebody's is, or an invitation: whatever was written there. */
export interface Line {
  i?: unknown
  n?: unknown
  f?: unknown
  c?: unknown
  at?: unknown
}

/** Everything that is watched while somebody is signed in. */
export class Mine {
  readonly uid: string
  readonly name: Watch<string>
  readonly friends: Watch<Times>
  readonly requests: Watch<Times>
  readonly sent: Watch<Times>
  readonly blocked: Watch<Blocks>
  readonly hidden: Watch<boolean>
  readonly invites: Watch<Record<string, Line>>
  /** Our own pages. */
  readonly pages: Watch<Record<string, Line>>
  readonly names = new Map<string, Watch<string>>()
  readonly status = new Map<string, Watch<Record<string, Line>>>()
  constructor(at: (path: string) => DatabaseReference, uid: string, changed: () => void) {
    this.uid = uid
    const watch = <T>(path: string) => new Watch<T>(at(`${path}/${uid}`), changed)
    this.name = new Watch<string>(at(`people/${uid}/name`), changed)
    this.friends = watch('friends')
    this.requests = watch('requests')
    this.sent = watch('sent')
    this.blocked = watch('blocked')
    this.hidden = watch('hidden')
    this.invites = watch('invites')
    this.pages = watch('status')
  }
  stop() {
    for (const w of [
      this.name,
      this.friends,
      this.requests,
      this.sent,
      this.blocked,
      this.hidden,
      this.invites,
      this.pages,
    ])
      w.stop()
    for (const w of [...this.names.values(), ...this.status.values()]) w.stop()
  }
}
