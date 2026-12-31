// Edit the optional field recordings made for Blitz Bay. Run with node audio/stadium.mjs.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CROWD, TAKES, sounds, duration } from '../src/audio/stands.ts'

const dir = fileURLToPath(new URL('.', import.meta.url))
const dest = dir + '../public/assets/sounds/'
const rate = 32000,
  channels = 1
function samples(t) {
  return Math.round(t * rate) * channels
}
function take(name) {
  const data = execFileSync(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-i',
      dir + 'takes/football/' + name + '.mp3',
      '-af',
      'highpass=f=78,lowpass=f=11800',
      '-ac',
      String(channels),
      '-ar',
      String(rate),
      '-f',
      'f32le',
      'pipe:1',
    ],
    { maxBuffer: 8000000 },
  )
  return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4)
}
const track = new Float32Array(samples(duration))
function cut(cue, take, from, fade) {
  const out = track.subarray(samples(cue.start), samples(cue.start + cue.length))
  const start = samples(from),
    mix = samples(fade)
  if (start + mix + out.length > take.length) throw new Error('Check the length of the source recording')
  let peak = 0,
    power = 0
  for (let i = 0; i < out.length; i++) {
    const u = Math.floor(i / channels) * channels
    let v = take[start + mix + i]
    if (mix && u >= out.length - mix) {
      const a = (((u + mix - out.length) / mix) * Math.PI) / 2
      v = v * Math.cos(a) + take[start + mix + i - out.length] * Math.sin(a)
    }
    if (!mix) v *= Math.min(1, u / samples(0.004), (out.length - u) / samples(Math.min(0.46, cue.length * 0.16)))
    out[i] = v
    power += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  if (!peak) throw new Error('Empty cut')
  const scale = Math.min(0.86 / peak, (mix ? 0.107 : 0.139) / Math.sqrt(power / out.length))
  for (let i = 0; i < out.length; i++) out[i] *= scale
}
// Align the two attacks before normalization. Leave a short reflection
// from the stands on the punt, with enough space before the return.
function punt(laces, from, length, [source, start, gain]) {
  const body = take(source)
  const dry = laces.slice(samples(from), samples(from + length))
  if (dry.length !== samples(length) || samples(start) + dry.length > body.length)
    throw new Error('Check the length of both punt recordings')
  for (let i = 0; i < dry.length; i++) dry[i] += gain * body[samples(start) + i]
  const out = dry.slice()
  for (const [delay, level] of [
    [0.011, 0.16],
    [0.025, 0.13],
    [0.052, -0.115],
    [0.083, 0.08],
    [0.094, 0.06],
    [0.121, -0.05],
    [0.163, 0.027],
    [0.209, -0.015],
  ]) {
    const dt = samples(delay)
    for (let i = dt; i < out.length; i++) out[i] += dry[i - dt] * level
  }
  return out
}
for (const name of sounds) {
  const [source, from, length, fade, second] = TAKES[name]
  const recording = take(source)
  if (second) cut(CROWD[name], punt(recording, from, length, second), 0, fade)
  else cut(CROWD[name], recording, from, fade)
}
mkdirSync(dest, { recursive: true })
execFileSync(
  'ffmpeg',
  [
    '-nostdin',
    '-v',
    'error',
    '-f',
    'f32le',
    '-ar',
    String(rate),
    '-ac',
    String(channels),
    '-i',
    'pipe:0',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '96k',
    '-y',
    dest + 'football-stadium.mp3',
  ],
  { input: Buffer.from(track.buffer) },
)
