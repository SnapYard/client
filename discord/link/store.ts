import { open, readFile, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { isId } from '../settings.ts'

/** That a Discord user and a Snapyard account are the same person. This is all that is kept about anybody. */
export interface Link {
  discord: string
  account: string
  /** What the account is called on Snapyard. */
  name: string
  /** When they were connected, in seconds. */
  at: number
}
/** More than this would need a real database. */
const MOST = 50_000

export const isAccount = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v)
export const isName = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(v)

function read(text: string): Link[] {
  const all = JSON.parse(text) as { links?: unknown }
  if (!Array.isArray(all?.links)) throw new Error('it has no list')
  return (all.links as unknown[][]).map(([discord, account, name, at]) => {
    if (!isId(discord) || !isAccount(account) || !isName(name) || !Number.isSafeInteger(at))
      throw new Error('a line in it is not whole')
    return { discord, account, name, at: at as number }
  })
}

/** The accounts that the file has now, for a program that only looks: it opens nothing for writing and removes nothing. */
export const linksIn = async (file: string) => read(await readFile(file, 'utf8'))

/**
 * The connected accounts, in one file that is always whole: each change writes a new one beside it, which then takes its place. Nothing
 * says that it is done before it is on the disk.
 */
export class Links {
  private readonly file: string
  private readonly byDiscord = new Map<string, Link>()
  private readonly byAccount = new Map<string, Link>()
  private writing: Promise<void> = Promise.resolve()
  private next: Promise<void> | null = null

  private constructor(file: string) {
    this.file = file
  }
  /** Throws if there is a file that cannot be read, so that it is never written over. */
  static async open(file: string) {
    const links = new Links(file)
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      text = '{"links":[]}'
    }
    for (const l of read(text)) links.put(l)
    // Half a file from a crash may hold somebody who has left since.
    await rm(`${file}.new`, { force: true })
    return links
  }
  get size() {
    return this.byDiscord.size
  }
  ofDiscord(id: string) {
    return this.byDiscord.get(id)
  }
  ofAccount(id: string) {
    return this.byAccount.get(id)
  }
  private put(l: Link) {
    this.byDiscord.set(l.discord, l)
    this.byAccount.set(l.account, l)
  }
  private take(l: Link) {
    if (this.byDiscord.get(l.discord) === l) this.byDiscord.delete(l.discord)
    if (this.byAccount.get(l.account) === l) this.byAccount.delete(l.account)
  }
  /** Connects the two, and undoes whatever either was connected to. False if there is no room for more. */
  async join(l: Link) {
    const was = [...new Set([this.byDiscord.get(l.discord), this.byAccount.get(l.account)])].filter(
      w => w !== undefined,
    )
    if (!was.length && this.size >= MOST) return false
    was.forEach(w => this.take(w))
    this.put(l)
    await this.save(() => {
      this.take(l)
      was.forEach(w => this.put(w))
    })
    return true
  }
  async drop(l: Link) {
    this.take(l)
    await this.save(() => this.put(l))
  }
  async rename(l: Link, name: string) {
    const now = { ...l, name }
    this.put(now)
    await this.save(() => {})
  }
  /** Resolves once what is known now is on the disk. If it cannot be, `undo` puts back what was, because the file still says so. */
  private async save(undo: () => void) {
    // Whoever comes while the file is being written shares the next one.
    this.next ??= this.writing
      .catch(() => {})
      .then(() => {
        this.next = null
        return (this.writing = this.write())
      })
    try {
      await this.next
    } catch (e) {
      undo()
      throw e
    }
  }
  private async write() {
    const text = JSON.stringify({ links: [...this.byDiscord.values()].map(l => [l.discord, l.account, l.name, l.at]) }),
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
