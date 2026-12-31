import { open, readFile, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { isId } from '../settings.ts'
import { type First, type Kind, KINDS } from './rules.ts'

/** Points that a maintainer gave or took by hand. */
export interface Note {
  /** The maintainer's Discord number, or nothing when the command line did not say. */
  by: string
  n: number
  why: string
  /** In seconds. */
  at: number
}
/** What is kept about one member, under their Discord number. There is no name in it. */
export interface Member {
  total: number
  /** The UTC day that `today` is about, counted from 1970. */
  day: number
  /** What each kind has given on that day, before any event multiplied it. The daily limits look at this. */
  today: Partial<Record<Kind, number>>
  /** Days in a row, and the last of them. */
  streak: number
  last: number
  /** What was had once. */
  firsts: First[]
  /** The role of the tier that they hold, or nothing. */
  tier: string
  /** The last few. */
  notes: Note[]
  /** The UTC day on which they were first found to have left the server, while they are away. */
  gone?: number
}
/** A post in the channel for builds: who wrote it, when in seconds, and who has reacted. Nothing of what it says. */
export interface Post {
  author: string
  at: number
  liked: string[]
}
/** More members than this would need a real database. */
export const MOST = 50_000
/** Posts that are remembered, people whose reaction to one is, notes for one member, and characters in a note. */
export const POSTS = 500,
  LIKES = 200,
  NOTES = 5,
  WHY = 200

const natural = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
const isFirst = (v: unknown): v is First => v === 'linked' || KINDS.includes(v as Kind)
const broken = () => new Error('a line in it is not whole')

function readMember(line: unknown): [string, Member] {
  if (!Array.isArray(line)) throw broken()
  const [id, total, day, today, streak, last, firsts, tier, notes, gone] = line as unknown[]
  if (
    !isId(id) ||
    ![total, day, streak, last].every(natural) ||
    !today ||
    typeof today !== 'object' ||
    !Object.entries(today).every(([k, v]) => KINDS.includes(k as Kind) && natural(v)) ||
    !Array.isArray(firsts) ||
    !firsts.every(isFirst) ||
    typeof tier !== 'string' ||
    !Array.isArray(notes) ||
    !(gone === undefined || natural(gone))
  )
    throw broken()
  return [
    id,
    {
      total: total as number,
      day: day as number,
      today: { ...(today as Member['today']) },
      streak: streak as number,
      last: last as number,
      firsts: [...firsts],
      tier,
      notes: notes.map((n: unknown) => {
        const [by, points, why, at] = Array.isArray(n) ? (n as unknown[]) : []
        if ((by !== '' && !isId(by)) || !Number.isSafeInteger(points) || typeof why !== 'string' || !natural(at))
          throw broken()
        return { by, n: points as number, why, at }
      }),
      ...(gone !== undefined && { gone }),
    },
  ]
}
function readPost(line: unknown): [string, Post] {
  const [id, author, at, liked] = Array.isArray(line) ? (line as unknown[]) : []
  if (!isId(id) || !isId(author) || !natural(at) || !Array.isArray(liked) || !liked.every(isId)) throw broken()
  return [id, { author, at, liked: [...liked] }]
}

/**
 * Everybody's points, in one file that is always whole: each change writes a new one beside it, which then takes its place. One program
 * at a time may have it open for writing: `desk.ts` sees to that.
 */
export class Book {
  private readonly file: string
  private readonly members = new Map<string, Member>()
  /** By the number of the post. The oldest first. */
  readonly posts = new Map<string, Post>()
  /** Members who asked not to be counted. Their number is all that is kept about them, so that counting does not begin again. */
  private readonly uncounted = new Set<string>()
  private writing: Promise<void> = Promise.resolve()
  private next: Promise<void> | null = null
  private soon: ReturnType<typeof setTimeout> | undefined

  private constructor(file: string) {
    this.file = file
  }
  /** What the file says now, for looking at. Throws if there is a file that cannot be read. */
  static async read(file: string) {
    const book = new Book(file)
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      text = '{"members":[],"posts":[]}'
    }
    let all: { members?: unknown; posts?: unknown; uncounted?: unknown }
    try {
      all = JSON.parse(text) as typeof all
    } catch {
      throw new Error(`${file} is not whole, so it is left as it is. Move it away to begin a new one`)
    }
    if (!Array.isArray(all?.members) || !Array.isArray(all.posts)) throw new Error(`${file} has no lists in it`)
    try {
      for (const [id, m] of all.members.map(readMember)) book.members.set(id, m)
      for (const [id, p] of all.posts.map(readPost)) book.posts.set(id, p)
      const { uncounted = [] } = all
      if (!Array.isArray(uncounted) || !uncounted.every(isId)) throw broken()
      for (const id of uncounted) book.uncounted.add(id)
    } catch (e) {
      throw new Error(`${file} cannot be used: ${(e as Error).message}. It is left as it is`, { cause: e })
    }
    return book
  }
  /** The same, for whoever is going to write it. */
  static async open(file: string) {
    const book = await Book.read(file)
    // Half a file from a crash is worth nothing.
    await rm(`${file}.new`, { force: true })
    return book
  }
  get size() {
    return this.members.size
  }
  of(id: string) {
    return this.members.get(id)
  }
  all() {
    return this.members.entries()
  }
  /** Whether somebody asked not to be counted. */
  leavesOut(id: string) {
    return this.uncounted.has(id)
  }
  /** Takes out everything about somebody and counts them no more, until they ask to be counted. */
  leaveOut(id: string) {
    this.forget(id)
    this.uncounted.add(id)
  }
  /** Lets somebody be counted again. Gives whether they were not. */
  countAgain(id: string) {
    return this.uncounted.delete(id)
  }
  /** Somebody's line, begun if they have none. Nothing if there is no room for more, or if they asked not to be counted. */
  enroll(id: string): Member | undefined {
    const is = this.members.get(id)
    if (is || this.members.size >= MOST || this.uncounted.has(id)) return is
    const m: Member = { total: 0, day: 0, today: {}, streak: 0, last: 0, firsts: [], tier: '', notes: [] }
    this.members.set(id, m)
    return m
  }
  /**
   * Takes out everything about somebody: their line, their posts, their reactions to other people’s, and their number where they gave or
   * took points. Gives whether there was any. That they asked not to be counted stays.
   */
  forget(id: string) {
    let was = this.members.delete(id)
    for (const [post, p] of this.posts) {
      if (p.author === id) this.posts.delete(post)
      else if (p.liked.includes(id)) p.liked = p.liked.filter(who => who !== id)
      else continue
      was = true
    }
    for (const m of this.members.values())
      for (const n of m.notes)
        if (n.by === id) {
          n.by = ''
          was = true
        }
    return was
  }
  /** Those with the most points, the highest first. Of two with the same, the one who came first. */
  top(n: number) {
    return [...this.members]
      .filter(([, m]) => m.total > 0)
      .sort(([a, x], [b, y]) => y.total - x.total || (BigInt(a) < BigInt(b) ? -1 : 1))
      .slice(0, n)
  }
  /** Forgets posts that are older than so many days, and the oldest when there are too many. */
  prune(now: number, days: number) {
    const before = Math.floor(now / 1000) - days * 86_400
    let over = this.posts.size - POSTS,
      gone = 0
    for (const [id, p] of this.posts) {
      if (over-- <= 0 && p.at >= before) continue
      this.posts.delete(id)
      gone++
    }
    return gone
  }
  /** Writes within two seconds, for what is not worth a write of its own. `failed` hears if it could not be written. */
  touch(failed: (e: unknown) => void = () => {}) {
    this.soon ??= setTimeout(() => {
      this.soon = undefined
      this.save().catch(failed)
    }, 2000)
  }
  /** Resolves once what is known now is on the disk. */
  async save() {
    clearTimeout(this.soon)
    this.soon = undefined
    // Whoever comes while the file is being written shares the next one.
    this.next ??= this.writing
      .catch(() => {})
      .then(() => {
        this.next = null
        return (this.writing = this.write())
      })
    await this.next
  }
  private async write() {
    const text = JSON.stringify({
        members: [...this.members].map(([id, m]) => [
          id,
          m.total,
          m.day,
          m.today,
          m.streak,
          m.last,
          m.firsts,
          m.tier,
          m.notes.map(n => [n.by, n.n, n.why, n.at]),
          ...(m.gone === undefined ? [] : [m.gone]),
        ]),
        posts: [...this.posts].map(([id, p]) => [id, p.author, p.at, p.liked]),
        ...(this.uncounted.size && { uncounted: [...this.uncounted] }),
      }),
      f = await open(`${this.file}.new`, 'w', 0o600)
    try {
      await f.writeFile(text)
      await f.sync()
    } finally {
      await f.close()
    }
    await rename(`${this.file}.new`, this.file)
    // Without this a power cut could bring the old name of the file back.
    const folder = await open(dirname(this.file), 'r')
    await folder.sync().finally(() => folder.close())
  }
}
