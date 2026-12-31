import { type StatsListener, unwatchFile, watchFile } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { BlockList, isIP, isIPv4 } from 'node:net'

/** Ranges wider than these are surely a mistake, and would show the dashboard to a whole provider's customers. */
const WIDEST = { ipv4: 16, ipv6: 32 }
const MOST = { lines: 200, bytes: 20_000 }

/** An IPv6 address that only carries an IPv4 one is that IPv4 one, however it was written. */
function plain(address: string) {
  const bare = address.split('%')[0]
  if (isIP(bare) !== 6) return bare
  const short = new URL(`http://[${bare}]`).hostname.slice(1, -1),
    inside = short.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (!inside) return short
  const [a, b] = inside.slice(1).map(s => parseInt(s, 16))
  return [a >> 8, a & 255, b >> 8, b & 255].join('.')
}
/** Reads one address or range, such as 203.0.113.7 or 2001:db8:1::/56. Throws, saying what is wrong with it. */
export function readWatcher(text: string) {
  const [, address, slash] = text.trim().match(/^([0-9a-fA-F.:]+)(?:\/(\d{1,3}))?$/) ?? []
  if (!address || !isIP(address)) throw new Error(`Not an address or a range: ${text}`)
  const net = plain(address),
    v4 = isIPv4(net),
    full = v4 ? 32 : 128,
    given = slash === undefined ? full : Number(slash) - (v4 && !isIPv4(address) ? 96 : 0),
    family = v4 ? 'ipv4' : 'ipv6'
  if (given > full || given < 0) throw new Error(`Not a range: ${text}`)
  if (given < WIDEST[family]) throw new Error(`Too wide a range: ${text}. The widest is /${WIDEST[family]}`)
  return { net, bits: given, family, text: given === full ? net : `${net}/${given}` } as const
}

/** Who may see the dashboard: a file with one address or range to a line, read again whenever it changes. */
export class Watchers {
  private list = new BlockList()
  private readonly file: string
  private readonly every: number
  private readonly changed: StatsListener = () => void this.load()
  constructor(file: string, every = 2000) {
    this.file = file
    this.every = every
  }
  async open() {
    if (!this.file) return
    watchFile(this.file, { interval: this.every, persistent: false }, this.changed)
    await this.load()
  }
  /** A file that is missing or cannot be read lets nobody in, and a line that makes no sense lets in nobody by itself. */
  private async load() {
    const text = await readFile(this.file, 'utf8').catch(() => ''),
      list = new BlockList()
    if (text.length <= MOST.bytes)
      for (const line of text.split('\n').slice(0, MOST.lines)) {
        const said = line.split('#')[0].trim()
        if (!said) continue
        try {
          const w = readWatcher(said)
          list.addSubnet(w.net, w.bits, w.family)
        } catch {}
      }
    this.list = list
  }
  has(address: string) {
    const a = plain(address),
      kind = isIP(a)
    return kind !== 0 && this.list.check(a, kind === 4 ? 'ipv4' : 'ipv6')
  }
  close() {
    if (this.file) unwatchFile(this.file, this.changed)
  }
}
/** Whether an address is this very computer. */
export const isHere = (address: string) => /^(127\.\d+\.\d+\.\d+|::1)$/.test(plain(address))
