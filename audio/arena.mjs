// Cut the ElevenLabs takes for Training Ground and Beacon Keep into one sheet, and the wind and sea into loops. Offline. Run node audio/arena.mjs.
// It also writes src/audio/arena-cuts.ts, which says where each sound begins. Add --list to see what it made of them.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const at = p => fileURLToPath(new URL(p, import.meta.url)),
  takes = at('takes/arena/'),
  out = at('../public/assets/sounds/'),
  RATE = 44100,
  /** Silence between sounds: an MP3 may begin a few hundredths of a second early or late in some browsers. */
  REST = 0.08 * RATE,
  LOOPS = ['wind', 'sea'],
  /** The first attack must come at once, or a blow is heard after it is seen. */
  LEAD = 0.004 * RATE
const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 64_000_000 })

function edit(name) {
  const pcm = ffmpeg([
      '-i',
      `${takes}${name}.mp3`,
      '-af',
      'highpass=f=45',
      '-ac',
      '1',
      '-ar',
      `${RATE}`,
      '-f',
      'f32le',
      'pipe:1',
    ]),
    all = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
  const top = all.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  if (top < 0.004) throw Error(`Nothing on ${name}`)
  const first = Math.max(0, all.findIndex(v => Math.abs(v) > top * 0.05) - LEAD),
    last = Math.min(all.length, all.findLastIndex(v => Math.abs(v) > top * 0.012) + 0.02 * RATE),
    part = all.slice(first, last)
  // As loud as each other in their loudest 60 ms, without clipping.
  const w = Math.round(0.06 * RATE)
  let sum = 0,
    loudest = 0,
    when = 0
  part.forEach((v, i) => {
    sum += v * v
    if (i >= w) sum -= part[i - w] ** 2
    if (sum > loudest) {
      loudest = sum
      when = i
    }
  })
  const gain = Math.min(0.8 / top, 0.16 / Math.sqrt(loudest / w)),
    end = Math.min(part.length * 0.3, 0.12 * RATE)
  for (let i = 0; i < part.length; i++) part[i] *= gain * Math.min(1, i / (LEAD * 0.7), (part.length - 1 - i) / end)
  return { name, part, peak: Math.max(0, when - w) / RATE }
}

mkdirSync(out, { recursive: true })
const names = readdirSync(takes)
    .map(f => f.replace('.mp3', ''))
    .filter(n => !LOOPS.includes(n))
    .sort(),
  cuts = names.map(edit),
  sheet = [new Float32Array(REST)],
  spots = {}
let n = REST
for (const { name, part, peak } of cuts) {
  spots[name] = [+(n / RATE).toFixed(3), +(part.length / RATE).toFixed(3)]
  if (process.argv.includes('--list'))
    console.log(name.padEnd(12), spots[name][1].toFixed(2), 's, loudest at', peak.toFixed(2))
  sheet.push(part, new Float32Array(REST))
  n += part.length + REST
}
ffmpeg(
  [
    '-f',
    'f32le',
    '-ar',
    `${RATE}`,
    '-ac',
    '1',
    '-i',
    'pipe:0',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '112k',
    `${out}arena.mp3`,
  ],
  Buffer.concat(sheet.map(s => Buffer.from(s.buffer, s.byteOffset, s.byteLength))),
)
// The last two seconds fade into the start, making 18 that repeat, then the first second again: the game loops inside the file.
for (const name of LOOPS)
  ffmpeg([
    '-i',
    `${takes}${name}.mp3`,
    '-filter_complex',
    '[0]highpass=f=60,loudnorm=I=-26:TP=-3:LRA=7,aresample=44100,asplit[a][b];[a]atrim=18:20,asetpts=N/SR/TB[tail];' +
      '[b]atrim=0:18,asetpts=N/SR/TB[body];[tail][body]acrossfade=d=2:c1=qsin:c2=qsin,asplit[c][d];' +
      '[d]atrim=0:1[again];[c][again]concat=n=2:v=0:a=1[out]',
    '-map',
    '[out]',
    '-ac',
    '1',
    '-b:a',
    '80k',
    `${out}arena-${name}.mp3`,
  ])
writeFileSync(
  at('../src/audio/arena-cuts.ts'),
  `// Written by audio/arena.mjs. Where each sound begins on the sheet, and how long it is, in seconds.\nexport const ARENA_CUTS = {\n${Object.entries(
    spots,
  )
    .map(([k, v]) => `  '${k}': [${v}],`)
    .join(
      '\n',
    )}\n} as const\nexport type ArenaCut = keyof typeof ARENA_CUTS\n/** Which sheet these are the places on. A browser that kept an older one must fetch this one instead. */\nexport const ARENA_SHEET = '${createHash(
    'sha256',
  )
    .update(readFileSync(`${out}arena.mp3`))
    .digest('hex')
    .slice(0, 8)}'\n`,
)
console.log('arena.mp3', (n / RATE).toFixed(1), 's')
