// Cut the original Sound foley into one small lossless bank. Run with node audio/forts.mjs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CUTS } from '../src/audio/cuts.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const cache = new Map()
function take(name) {
  if (!cache.has(name)) {
    const data = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        here + 'takes/forts/' + name + '.wav',
        '-af',
        'highpass=f=48,lowpass=f=12400',
        '-ac',
        '1',
        '-ar',
        '32000',
        '-f',
        'f32le',
        'pipe:1',
      ],
      { maxBuffer: 8000000 },
    )
    cache.set(name, new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4))
  }
  return cache.get(name)
}

function edit([name, start, end]) {
  const samples = take(name).slice(start * 32, end * 32)
  if (samples.length !== (end - start) * 32) throw Error('Short take: ' + name)
  // Match the loudest 60 ms of each gesture without clipping the leading edge.
  let peak = 0,
    sum = 0,
    loudest = 0
  for (const [i, x] of samples.entries()) {
    peak = Math.max(peak, Math.abs(x))
    sum += x * x
    if (i >= 1920) sum -= samples[i - 1920] ** 2
    loudest = Math.max(loudest, sum)
  }
  if (!peak) throw Error('Empty take: ' + name)
  const gain = Math.min(0.84 / peak, 0.159 / Math.sqrt(loudest / 1920))
  for (let i = 0; i < samples.length; i++) {
    const fade = Math.min(1, i / 185, (samples.length - 1 - i) / 1072)
    samples[i] *= gain * fade * fade * (3 - 2 * fade)
  }
  return Buffer.from(samples.buffer)
}

const pcm = Buffer.concat(Object.values(CUTS).map(edit))
const dest = here + '../public/assets/sounds/'
mkdirSync(dest, { recursive: true })
const wav = execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-f',
    'f32le',
    '-ar',
    '32000',
    '-ac',
    '1',
    '-i',
    'pipe:0',
    '-bitexact',
    '-c:a',
    'pcm_s16le',
    '-f',
    'wav',
    'pipe:1',
  ],
  { input: pcm },
)
// ffmpeg cannot seek backwards on a pipe to finalize the sizes.
wav.writeUInt32LE(wav.length - 8, 4)
wav.writeUInt32LE(wav.length - 44, 40)
writeFileSync(dest + 'forts.wav', wav)
console.log('forts.wav', wav.length, 'bytes')
