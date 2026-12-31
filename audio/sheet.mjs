/**
 * Draws the spectrograms of recorded cuts on one sheet, for whoever makes them and cannot listen. Needs ffmpeg and ImageMagick.
 *
 *   node audio/sheet.mjs shots/forge.png forge temple        every cut in src/audio/<name>-cuts.ts
 *   node audio/sheet.mjs shots/moments.png forge/HALL.enter temple/HALL.swell      only those
 *
 * Up is pitch, from 30 Hz to 14 kHz, and an octave is the same height everywhere. Loudness is on one scale for all.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cutsIn, loudness } from './measure.mjs'

const SOUNDS = join(dirname(fileURLToPath(import.meta.url)), '../public/assets/sounds'),
  FONT = '/System/Library/Fonts/Supplemental/Arial.ttf',
  [out, ...wanted] = process.argv.slice(2),
  folder = mkdtempSync(join(tmpdir(), 'sheet-')),
  tiles = []
for (const want of wanted) {
  const [name, only] = want.split('/')
  for (const c of await cutsIn(name)) {
    const title = `${c.bank}.${c.name}`
    if (only && only !== title) continue
    const file = join(SOUNDS, c.file),
      raw = join(folder, `${tiles.length}.png`),
      done = join(folder, `${tiles.length}-named.png`),
      { lufs } = loudness(file, c.start, c.length)
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-ss',
      `${c.start}`,
      '-t',
      `${c.length}`,
      '-i',
      file,
      '-lavfi',
      'aformat=channel_layouts=mono,showspectrumpic=s=800x2048:legend=0:scale=log:fscale=log:start=30:stop=14000:drange=80:limit=-6:color=magma',
      raw,
    ])
    execFileSync('magick', [
      raw,
      '-resize',
      '400x240!',
      '-background',
      '#1c1c22',
      '-fill',
      'white',
      '-font',
      FONT,
      '-pointsize',
      '16',
      '-gravity',
      'northwest',
      '-splice',
      '0x24',
      '-annotate',
      '+6+4',
      `${name} ${title}  ${c.length.toFixed(1)} s  ${lufs.toFixed(0)} LUFS`,
      done,
    ])
    tiles.push(done)
  }
}
const across = Math.min(6, Math.ceil(Math.sqrt(tiles.length)))
execFileSync('magick', [
  'montage',
  '-font',
  FONT,
  ...tiles,
  '-tile',
  `${across}x`,
  '-geometry',
  '+4+4',
  '-background',
  '#000',
  out,
])
rmSync(folder, { recursive: true })
console.log(`${tiles.length} cuts in ${out}`)
