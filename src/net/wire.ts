/**
 * Why a line ended: `lost` if the connection failed, so that calling again may work, `closed` if the other side ended it, and `day` with
 * the hours until the relay carries games again, if it has sent all that it may today: see full.ts. `huge` and `versions` are ours
 * alone: we left, because their world is bigger than any island is, or because they sent us a world, or a change to it, that we
 * cannot read.
 */
export type Ending = 'closed' | 'lost' | 'removed' | 'huge' | 'versions' | `day ${number}`
/** A line to one other computer. What goes in at one end comes out at the other, whole and in order. */
export interface Wire {
  send(text: string, drop?: boolean): void
  /** Set these before anything can arrive. */
  hear: (text: string) => void
  closed: (how?: Ending) => void
  /** The line was cut for a moment and some messages are lost. */
  gap: () => void
  /** It is cut, or it is back. */
  trouble?: (cut: boolean) => void
  close(): void
  /** Closes it, and keeps whoever it is from coming back. */
  bar?(): void
  /** Makes them the leader of our party in our place, if they are in it. Every page then loads again, and we come to their world. */
  lead?(): void
  /** Closes it because they took a place and never arrived. Whoever does that again and again is kept out for a while. */
  late?(): void
}
/** Waits for others to call. */
export interface Door {
  answer: (w: Wire) => void
  close(): void
  /** It has closed by itself. */
  closed?: (how?: Ending) => void
  /** It is cut, or it is back. */
  trouble?: (cut: boolean) => void
  /** Sends the same to several at once, where that is cheaper than one by one. */
  all?(to: Wire[], text: string, drop?: boolean): void
  /** Puts the world on the list that anyone can see, with a few words about it, or takes it off. */
  list?(text: string | null): void
  /** Whether so much is waiting to go out that positions had better wait. */
  busy?(): boolean
}

/** A world on the list. Its text is whatever a stranger wrote. */
export interface Listed {
  code: string
  free: number
  players?: number
  text: string
}

/** Two ends in one program, for tests. Messages take `lag` calls of the returned `carry` to arrive. `cut` loses them until it is mended. */
export function pair(lag = 0) {
  const ends: Wire[] = [],
    bag: { due: number; to: number; text: string }[] = []
  let now = 0,
    open = true,
    down = false
  for (const n of [0, 1])
    ends.push({
      send: text => {
        if (open && !down) bag.push({ due: now + lag, to: 1 - n, text })
      },
      hear: () => {},
      closed: () => {},
      gap: () => {},
      close: () => {
        if (!open) return
        open = false
        ends[1 - n].closed()
      },
    })
  const carry = () => {
    now++
    while (bag.length && bag[0].due < now) {
      const m = bag.shift()!
      ends[m.to].hear(m.text)
    }
  }
  const cut = (on: boolean) => {
    down = on
    if (on) bag.length = 0
    else for (const e of ends) e.gap()
  }
  return { a: ends[0], b: ends[1], carry, cut }
}
