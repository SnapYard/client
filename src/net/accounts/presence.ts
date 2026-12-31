import { type DatabaseReference, onDisconnect, remove, serverTimestamp, set } from 'firebase/database'
import type { Whereabouts } from './social.ts'
import type { Line, Mine } from './watch.ts'

/** A line of our status that no other page of ours has. Any one of the free ones, because two pages may look at the same moment. */
function freeLine(taken: Record<string, Line> | null) {
  const all = [...'0123456789abcdef'],
    free = all.filter(k => !taken?.[k]),
    from = free.length ? free : all
  return from[Math.floor(Math.random() * from.length)]
}

/** Tells friends where we are, unless we would rather they did not know. Each of our pages has a line of its own. */
export class Presence {
  private readonly at: (path: string) => DatabaseReference
  /** This page's own line in our status. */
  private line: DatabaseReference | null = null
  private here: Whereabouts | null = null
  private said = ''
  constructor(at: (path: string) => DatabaseReference) {
    this.at = at
  }
  /** Where we are now. It is told with the next `tell`. */
  move(w: Whereabouts | null) {
    this.here = w
  }
  /** The server has taken our line down, so it is to be said again even if it is the same. */
  again() {
    this.said = ''
  }
  /** Somebody else is signed in now, or nobody. */
  forget() {
    this.said = ''
    this.line = null
  }
  /** What takes down the line of this page and no other: another computer of ours may still be signed in. */
  gone(uid: string): Record<string, null> | null {
    return this.line && { [`status/${uid}/${this.line.key}`]: null }
  }
  /**
   * Takes our line down and lets go of it. Another page of ours may have it from now on, so the server must not take it down when it
   * loses us. The next thing we tell gets a line of its own.
   */
  private giveUp() {
    const { line } = this
    if (!line) return
    this.line = null
    void remove(line).catch(() => {})
    void onDisconnect(line)
      .cancel()
      .catch(() => {})
  }
  tell(m: Mine | null, connected: boolean) {
    if (!m || !connected || !m.hidden.known || !m.pages.known) return
    const w = m.name.value && !m.hidden.value ? this.here : null,
      line = w && { i: w.island, n: w.name.slice(0, 24), f: w.free, ...(w.code ? { c: w.code } : {}) },
      text = JSON.stringify(line)
    if (text === this.said) return
    this.said = text
    if (!line) {
      this.giveUp()
      return
    }
    const at = (this.line ??= this.at(`status/${m.uid}/${freeLine(m.pages.value)}`))
    // The server takes it down itself when it loses us, however that happens.
    void onDisconnect(at)
      .remove()
      // Meanwhile they may have chosen to hide, or gone somewhere else: only what is still true is written.
      .then(() => (this.said === text && this.line === at ? set(at, { ...line, at: serverTimestamp() }) : undefined))
      .catch(() => {
        this.said = ''
      })
  }
}
