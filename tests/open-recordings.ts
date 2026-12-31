/** Checks the recordings that contributors bring: the record in islands/sounds/open.json, and the files in public/assets/open-sounds. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Open } from '../src/audio/open.ts'
import type { Cue } from '../src/audio/recordings.ts'
import { type Check, each, list, num, one, row, shape, text, thing } from '../src/core/check.ts'

const FILE = 'islands/sounds/open.json'
/** The licenses under which a recording may be here. What somebody made for the game is CC-BY-SA-4.0, as models and pictures are. */
export const LICENSES = ['CC-BY-SA-4.0', 'CC-BY-4.0', 'CC0-1.0', 'public domain']
/** How large a file may be, in bytes, and how long, in seconds: one sound, one song, and all of them together. */
export const LIMITS = { sound: { bytes: 1e6, seconds: 60 }, song: { bytes: 3e6, seconds: 240 }, all: 30e6 }

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/,
  /** As long as each may be in the file that names it. */
  LONGEST = { room: 30, source: 20, door: 30, voice: 30, song: 40, engine: 40 },
  LINES = ['offer', 'taken', 'helping', 'stuck', 'call', 'ready', 'done'],
  time = num(0, LIMITS.song.seconds),
  cue = row(time, num(0.02, LIMITS.song.seconds)),
  gain = { 'gain?': num(0.05, 1) },
  /** What each kind has besides what all of them have. */
  OWN: Record<Open['for'], Record<string, Check>> = {
    source: { loop: cue, 'meters?': num(1, 10), ...gain },
    room: { loop: cue, 'enter?': cue, 'now?': list(cue, 1, 12), ...gain },
    door: { cue, seconds: num(0.5, 20), ...gain },
    voice: { lines: each(one(LINES), cue, 1, LINES.length) },
    song: { title: text(40) },
    engine: {},
  }
/** What is wrong with the record itself. `ours` has the names of the maintainers' recordings, without their endings. */
export function checkRecord(v: unknown, ours: readonly string[]): string[] {
  const out: string[] = [],
    say = (p: string) => void out.push(p),
    seen = new Set<string>()
  if (!Array.isArray(v)) return [`${FILE} should be a list`]
  v.forEach((o: unknown, i) => {
    const at = `${FILE}[${i}]`,
      kind = thing(o) && typeof o.for === 'string' && Object.hasOwn(OWN, o.for) ? (o.for as Open['for']) : null
    if (!kind) return say(`${at}.for should be one of: ${Object.keys(OWN).join(', ')}`)
    const all = {
      name: text(LONGEST[kind], NAME),
      for: one([kind]),
      by: text(80),
      license: one(LICENSES),
      from: text(400),
      'tool?': text(200),
    }
    shape({ ...all, ...OWN[kind] })(o, at, say)
    const { name } = o as Open
    if (ours.includes(name)) say(`${at}: ${name} is the name of one of the maintainers' recordings. Choose another`)
    if (seen.has(name)) say(`${at}: ${name} is there twice`)
    seen.add(name)
  })
  return out
}

/** How long an MP3 lasts, in seconds, frame by frame. Throws, in words for whoever made it, when it is anything but sound. */
function mp3(b: Buffer) {
  if (b.toString('latin1', 0, 3) === 'ID3') throw new Error('has notes of the program or the phone that made it')
  const RATES = [44100, 48000, 32000],
    KILOBITS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
  let at = 0,
    seconds = 0
  while (at < b.length) {
    // The first two bytes of every frame of an MP3 at 32, 44.1 or 48 kHz.
    const begins = at + 4 <= b.length && b[at] === 0xff && (b[at + 1] & 0xfe) === 0xfa,
      kilobits = begins ? KILOBITS[b[at + 2] >> 4] : 0,
      rate = begins ? RATES[(b[at + 2] >> 2) & 3] : 0
    if (!kilobits || !rate)
      throw new Error(at ? 'has something after its sound, or is broken' : 'is no MP3 at 44.1 or 48 kHz')
    at += Math.floor((144000 * kilobits) / rate) + ((b[at + 2] >> 1) & 1)
    seconds += 1152 / rate
  }
  if (at !== b.length) throw new Error('is cut short')
  return seconds
}

/** The same for an M4A, which is boxes within boxes. */
function m4a(b: Buffer) {
  const INSIDE = ['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta', 'meta'],
    found = new Map<string, Buffer[]>()
  const walk = (from: number, to: number, within = '') => {
    for (let at = from; at < to;) {
      const size = at + 8 <= to ? b.readUInt32BE(at) : 0,
        kind = b.toString('latin1', at + 4, at + 8)
      if (size < 8 || at + size > to) throw new Error('is broken, or no M4A')
      // A phone writes the place where it was recorded in one of these. The empty box that ffmpeg leaves there says nothing.
      if (kind === 'uuid' || (within === 'udta' && kind !== 'meta') || (kind === 'ilst' && size > 8))
        throw new Error('has notes of the program or the phone that made it')
      found.set(kind, [...(found.get(kind) ?? []), b.subarray(at + 8, at + size)])
      if (INSIDE.includes(kind)) walk(at + (kind === 'meta' ? 12 : 8), at + size, kind)
      at += size
    }
  }
  walk(0, b.length)
  const first = (kind: string) => {
    const [box] = found.get(kind) ?? []
    if (!box) throw new Error('is broken, or no M4A')
    return box
  }
  if (b.toString('latin1', 4, 8) !== 'ftyp') throw new Error('is no M4A')
  if (found.get('trak')?.length !== 1 || first('hdlr').toString('latin1', 8, 12) !== 'soun')
    throw new Error('has more in it than one sound: a picture, perhaps')
  if (first('stsd').toString('latin1', 12, 16) !== 'mp4a') throw new Error('is not AAC, which every browser plays')
  const head = first('mvhd'),
    long = head[0] === 1
  return (long ? Number(head.readBigUInt64BE(24)) : head.readUInt32BE(16)) / head.readUInt32BE(long ? 20 : 12)
}

const CLEAN = 'docs/adding-a-recording.md has the ffmpeg command that writes it clean'
/** Every part of a recording that is played. */
function cuesOf(o: Open): Cue[] {
  if (o.for === 'source') return [o.loop]
  if (o.for === 'room') return [o.loop, ...(o.enter ? [o.enter] : []), ...(o.now ?? [])]
  if (o.for === 'door') return [o.cue]
  return o.for === 'voice' ? Object.values(o.lines) : []
}
/** What is wrong with the files, for a record that is right in itself. `credits` is CREDITS.md. */
export function checkFiles(all: readonly Open[], dir: string, credits: string): string[] {
  const out: string[] = [],
    there = existsSync(dir) ? readdirSync(dir).filter(f => f !== '.DS_Store') : [],
    fileOf = (o: Open) => `${o.name}.${o.for === 'song' ? 'm4a' : 'mp3'}`,
    listed = all.map(fileOf)
  let whole = 0
  for (const f of there) if (!listed.includes(f)) out.push(`${f} has no entry in ${FILE} that fits it`)
  for (const o of all) {
    const file = fileOf(o),
      limit = LIMITS[o.for === 'song' ? 'song' : 'sound']
    if (!credits.split('\n').some(l => l.includes(`\`${file}\``) && l.includes(o.by) && l.includes(o.license)))
      out.push(`${file}: CREDITS.md has no line with its name, ${o.by} and ${o.license}`)
    if (!there.includes(file)) {
      out.push(`${file} is in ${FILE} and not in public/assets/open-sounds`)
      continue
    }
    const b = readFileSync(join(dir, file))
    whole += b.length
    if (b.length > limit.bytes) out.push(`${file} has ${b.length} bytes, and may have ${limit.bytes}`)
    let seconds: number
    try {
      seconds = o.for === 'song' ? m4a(b) : mp3(b)
    } catch (e) {
      out.push(`${file} ${(e as Error).message}. ${CLEAN}`)
      continue
    }
    if (seconds > limit.seconds) out.push(`${file} lasts ${seconds.toFixed(1)} seconds, and may last ${limit.seconds}`)
    for (const [start, length] of cuesOf(o))
      if (start + length > seconds + 0.01)
        out.push(`${file} lasts ${seconds.toFixed(1)} seconds, and [${start}, ${length}] goes past its end`)
    if (o.for === 'door' && o.seconds > o.cue[1]) out.push(`${file}: seconds is longer than the part that is played`)
  }
  if (whole > LIMITS.all) out.push(`All of them together have ${whole} bytes, and may have ${LIMITS.all}`)
  return out
}
