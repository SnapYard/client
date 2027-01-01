// Only from the game's own local, authorized sound library. No remote
// calls and no effect on the source library. An open build omits private audio.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const root = process.argv[2] || '..'
const dest = resolve(root, 'public/assets/sounds')
const client = resolve(process.env.LOST_HEART_CLIENT || 'client')
mkdirSync(client, { recursive: true })
const directories = [dest, ...process.argv.slice(3)]
mkdirSync(dest, { recursive: true })
const locate = name => directories.map(dir => resolve(dir, name)).find(file => existsSync(file))
const make = (name, parts, stereo = false) => {
  const hz = 32000,
    channels = stereo ? 2 : 1
  const pieces = [],
    cues = {}
  let at = 0
  const silence = time => {
    pieces.push(Buffer.alloc(Math.round(hz * time) * channels * 2))
    at += time
  }
  for (const [ref, file, from, duration] of parts) {
    const path = locate(file)
    if (!path)
      throw Error('No local copy of ' + file + '. Pass the authorized recordings directory as an additional argument.')
    const f = [
      '-v',
      'error',
      '-ss',
      String(from),
      '-i',
      path,
      '-t',
      String(duration),
      '-vn',
      '-ac',
      String(channels),
      '-ar',
      String(hz),
      '-f',
      's16le',
      'pipe:1',
    ]
    const pcm = execFileSync('ffmpeg', f, { maxBuffer: 12 * 1024 * 1024 })
    const count = pcm.length / 2
    let power = 0,
      peak = 0
    for (let i = 0; i < pcm.length; i += 2) {
      const v = pcm.readInt16LE(i)
      power += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    const gain = Math.min(28000 / peak, 2750 / Math.sqrt(power / count))
    const length = count / (hz * channels)
    for (let i = 0; i < pcm.length; i += 2) {
      const time = (0.5 * i) / (hz * channels)
      const fade = Math.max(0, Math.min(1, time / 0.003, (length - time) / 0.044))
      pcm.writeInt16LE(Math.round(pcm.readInt16LE(i) * gain * fade), i)
    }
    silence(0.125)
    cues[ref] = [+at.toFixed(6), +length.toFixed(6)]
    at += length
    pieces.push(pcm)
  }
  if (!pieces.length) return {}
  silence(0.125)
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      's16le',
      '-ar',
      String(hz),
      '-ac',
      String(channels),
      '-i',
      'pipe:0',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      stereo ? '128k' : '96k',
      resolve(dest, name + '.mp3'),
    ],
    { input: Buffer.concat(pieces) },
  )
  console.log(name, at.toFixed(1) + 's')
  return Object.fromEntries(Object.entries(cues).map(([id, [start, duration]]) => [id, [name, start, duration]]))
}
const cues = {
  ...make('companions', [
    ['place', 'place.wav', 0, 0.26],
    ['click', 'rivet-works.mp3', 23.82, 0.28],
    ['hinge', 'rivet-works.mp3', 24.95, 0.279],
    ['snap', 'rivet-works.mp3', 28.465, 0.735],
    ['latch', 'rivet-works.mp3', 32.385, 1.138],
    ['hoist', 'rivet-works.mp3', 17.735, 3.78],
    ['seat', 'rivet-works.mp3', 23.066, 0.57],
    ['gate', 'temple.mp3', 0.16, 5.14],
    ['socket', 'temple.mp3', 5.48, 1.53],
    ['under', 'great-shutter.mp3', 13.94, 2.91],
    ['rock', 'great-shutter.mp3', 17.04, 3.56],
    ['release', 'great-shutter.mp3', 24.33, 2.55],
    ['lift', 'great-shutter.mp3', 27.063, 5.6],
    ['break', 'bridge-break.mp3', 0, 1.018],
    ['crack', 'bridge-break-2.mp3', 0, 1.1],
    ['debris', 'bridge-after.mp3', 0, 1.519],
    ['fall', 'bridge-fall.mp3', 0, 2.62],
    ['splash', 'tides.mp3', 48.905, 1.798],
    ['scoop', 'tides.mp3', 54.98, 0.84],
    ['tide', 'tides.mp3', 68.33, 2.53],
    ['deluge', 'tides.mp3', 71.069, 3.036],
    ['gull', 'sunny-shore.m4a', 84, 3.97],
  ]),
  ...make(
    'jungle',
    [
      ['forest', 'oasis.m4a', 0, 28.72],
      ['gears', 'rivet-works.mp3', 0.315, 9.78],
    ],
    true,
  ),
  ...make(
    'heights',
    [
      ['wind', 'hangar-hall.mp3', 123.424, 28.22],
      ['waterfall', 'tides.mp3', 31.125, 7.78],
      ['sail', 'hangar-hall.mp3', 21.53, 7.92],
    ],
    true,
  ),
  ...make(
    'depths',
    [
      ['stone', 'stone-hall.mp3', 86.105, 28.01],
      ['fire', 'stone-hall.mp3', 114.546, 28.21],
      ['jewel', 'stone-vault.mp3', 0.16, 6.5],
    ],
    true,
  ),
  ...make(
    'journey',
    [
      ['sea', 'sunny-shore.m4a', 0, 28.73],
      ['breeze', 'sunny-shore.m4a', 29, 27.89],
    ],
    true,
  ),
}
writeFileSync(
  resolve(client, 'sound-cuts.mjs'),
  '// From Snapyard’s local recordings. Created by tools/pier-sounds.mjs.\nexport const clips=' +
    JSON.stringify(cues) +
    '\n',
)
