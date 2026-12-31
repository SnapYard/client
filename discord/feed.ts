/** The public list of a YouTube channel's newest videos, which needs no key. It holds fifteen. */

export interface Video {
  id: string
  title: string
  /** When YouTube says that it came out, in milliseconds since 1970. */
  published: number
  short: boolean
}
export const FEED = 'https://www.youtube.com/feeds/videos.xml'
/** Videos in a full list. Older ones are not in it, and come back when a newer one is taken down. */
export const FULL = 15
/** Bytes that a list may have. A real one has about twenty thousand. */
const MOST = 1_000_000
const SLOWEST = 15_000

const CHARS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (s: string) =>
  s
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (all, ten?: string, hex?: string, name = '') => {
      const n = ten ? Number(ten) : hex ? Number.parseInt(hex, 16) : -1
      return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : (CHARS[name] ?? all)
    })
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Reads such a list. Fails if it is not one, not whole, or somebody else's. */
export function readFeed(xml: string, channel: string): Video[] {
  if (!/<feed[\s>]/.test(xml.slice(0, 1000)) || !xml.trimEnd().endsWith('</feed>'))
    throw new Error('what came is not a whole list of videos')
  const [head, ...entries] = xml.split('<entry>'),
    inside = (s: string, tag: string) => s.split(`<${tag}>`)[1]?.split(`</${tag}>`)[0] ?? ''
  // For the list itself YouTube leaves out the first two letters.
  if (![channel, channel.slice(2)].includes(inside(head, 'yt:channelId')))
    throw new Error('what came is the list of another channel')
  return entries.map(e => {
    const id = inside(e, 'yt:videoId'),
      published = Date.parse(inside(e, 'published'))
    if (!/^[\w-]{11}$/.test(id) || !Number.isFinite(published) || inside(e, 'yt:channelId') !== channel)
      throw new Error('there is something in the list that is not a video of this channel')
    return {
      id,
      published,
      title: plain(inside(e, 'title')),
      short: e.includes(`href="https://www.youtube.com/shorts/${id}"`),
    }
  })
}

/** Fetches the list. What goes wrong is said in words of our own. */
export async function fetchFeed(channel: string, from = FEED): Promise<Video[]> {
  let xml = ''
  try {
    const r = await fetch(`${from}?channel_id=${channel}`, {
      redirect: 'error',
      signal: AbortSignal.timeout(SLOWEST),
    })
    if (!r.ok) {
      await r.body?.cancel()
      throw new Error(`YouTube answered ${r.status}`)
    }
    const read = new TextDecoder()
    let size = 0
    for await (const part of r.body ?? []) {
      size += part.length
      if (size > MOST) throw new Error('what came is far too long for a list of videos')
      xml += read.decode(part, { stream: true })
    }
  } catch (e) {
    if (e instanceof Error && /^(YouTube answered|what came)/.test(e.message)) throw e
    throw new Error('YouTube could not be reached', { cause: e })
  }
  return readFeed(xml, channel)
}
