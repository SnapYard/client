// Edit the original ElevenLabs takes. This is offline. Run node audio/emotes.mjs.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CUES, effectsFor, DANCE } from '../src/audio/emote-cuts.ts'
import { CLAP_FIRST, CLAP_STEP, DANCE_SECONDS, EMOTES } from '../src/core/emotes.ts'
import { gestures, performance, outfit, recorded } from './emote-cast.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const dir = here + 'takes/emotes/',
  out = here + '../public/assets/sounds/'
const rate = 48000,
  ms = rate / 1000
const recordings = new Map()
function convert(args, input) {
  return execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 12_000_000 })
}
function take(name) {
  if (recordings.has(name)) return recordings.get(name)
  const music = name === 'dance'
  const source = dir + 'elevenlabs/' + name + '.mp3'
  if (!existsSync(source)) throw Error('Missing original take: ' + source)
  const pcm = convert([
    '-i',
    source,
    ...(music ? [] : ['-af', 'highpass=f=65']),
    '-ar',
    String(rate),
    '-ac',
    music ? '2' : '1',
    '-f',
    'f32le',
    'pipe:1',
  ])
  const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
  recordings.set(name, samples)
  return samples
}
function save(name, samples, channels) {
  if (samples.some(x => !Number.isFinite(x) || Math.abs(x) > 0.98)) throw Error('Invalid or clipped edit: ' + name)
  const wav = dir + name.replace('.mp3', '.wav')
  convert(
    ['-f', 'f32le', '-ar', String(rate), '-ac', String(channels), '-i', 'pipe:0', '-c:a', 'pcm_s16le', wav],
    Buffer.from(samples.buffer),
  )
  convert(['-i', wav, '-codec:a', 'libmp3lame', '-q:a', '2', out + name])
}

// First attack at 25 ms. Leave its leading edge intact. Only crossfade the room tone just before it.
function dance() {
  const src = take('dance')
  const head = 20 * ms * 2,
    join = 16 * ms * 2
  const loop = src.slice(head, head + rate * 2 * DANCE_SECONDS)
  if (loop.length !== rate * 2 * DANCE_SECONDS) throw Error('Dance take too short')
  for (let j = 0; j < join; j++) {
    const k = (j >> 1) / (join / 2 - 1),
      p = loop.length - join + j
    loop[p] = loop[p] * (1 - k) + src[head - join + j] * k
  }
  for (let i = 0; i < loop.length; i++) loop[i] *= 0.55
  return loop
}

function peak(part) {
  let high = 0
  for (const v of part) high = Math.max(Math.abs(v), high)
  if (high < 0.002) throw Error('Empty take')
  return high
}
// Place the recorded sound's accent at the matching gesture in seconds.
function paste(track, move, part, anchor, at, level, speed = 1) {
  const offset = Math.round((CUES[move] + at) * rate - anchor / speed)
  const end = offset + Math.ceil((part.length - 1) / speed)
  if (offset < CUES[move] * rate || end > rate * (CUES[move] + EMOTES[move].seconds))
    throw Error('Check timing for ' + move)
  const gain = level / peak(part)
  for (let i = 0; i + offset < end; i++) {
    const read = i * speed,
      j = Math.floor(read),
      f = read - j
    const fade = Math.min(1, read / (5 * ms), (part.length - 1 - read) / (18 * ms))
    track[offset + i] += ((1 - f) * part[j] + f * part[j + 1]) * gain * fade
  }
}
function gesturesFor(track, id) {
  const { armor, mechanical, bones, cape, speed } = outfit(id)
  const cue = (move, name, from, accent, to, at, level, tempo = 1) => {
    paste(track, move, take(name).subarray(from * ms, to * ms), (accent - from) * ms, at, level, tempo)
  }
  for (const [j, g] of [0.21, 0.135, 0.176, 0.115, 0.09].entries()) {
    const at = 0.28 + ((j + 1) * Math.PI) / 10
    cue('wave', 'wave-air', 315, 528, 805, at, g, speed * (1.45 + (j % 2) * 0.16))
    if (mechanical) cue('wave', 'salute-servo', 120, 240, 385, at, 0.062, speed + j * 0.02)
    if (bones && j % 2 === 0) cue('wave', 'rattle', 120, 163, 240, at, 0.21)
  }
  const hits = [546, 1026, 1470, 1946, 546]
  for (const [i, level] of [0.69, 0.55, 0.64, 0.53, 0.71].entries()) {
    const at = CLAP_FIRST + i * CLAP_STEP
    const hit = hits[i]
    const tempo = speed * (0.97 + i * 0.015)
    cue('clap', 'clap', hit - 42, hit, hit + 192, at, level * (mechanical || bones ? 0.43 : 1), tempo)
    if (armor) {
      const m = [1696, 939, 157, 1012, 1696][i]
      cue('clap', 'metal-hands', m - 27, m, m + 56, at + 0.004, level * (mechanical ? 0.78 : 0.4), tempo)
    }
    if (bones) cue('clap', 'rattle', 120, 163, 279, at, 0.36, tempo)
  }
  cue('bow', 'bow-silk', 106, 789, 1050, 0.777, cape ? 0.27 : 0.193, speed * 1.16)
  cue('bow', 'bow-silk', 1010, 1399, 1740, 1.584, cape ? 0.202 : 0.145, speed * 1.1)
  if (armor) cue('bow', 'metal-hands', 900, 939, 1100, 0.81, 0.175, 0.78)
  if (mechanical) cue('bow', 'salute-servo', 155, 510, 777, 0.64, 0.081, 1.37)
  if (bones) cue('bow', 'rattle', 810, 969, 1260, 0.63, 0.224, 0.8)
  cue('point', 'wave-air', 339, 528, 742, 0.286, 0.106, 1.7)
  cue('point', 'point', 1230, 1308, 1531, 0.419, 0.586, speed)
  cue('point', 'point', 190, 283, 469, 1.073, 0.287, speed)
  if (mechanical) cue('point', 'salute-servo', 120, 330, 580, 0.294, 0.09, 1.31)
  if (id === 'robot') cue('shrug', 'bot-chirp', 0, 109, 290, 1.31, 0.115, 0.54)
  if (bones) cue('laugh', 'rattle', 35, 163, 431, 1.45, 0.17, 0.94)
}

// Preserve each performance's internal rhythm, including the breath at the end.
// Match the short-term voice levels, with headroom for the layered foley.
function voiceFor(track, id, move) {
  const [name, pace] = performance(id, move)
  const src = take(name)
  const gate = peak(src) * 0.018
  const from = Math.max(0, src.findIndex(v => Math.abs(v) > gate) - ms * 32)
  const last = src.findLastIndex(v => Math.abs(v) > gate)
  const part = src.subarray(from, last + ms * 70)
  const start = { cheer: 0.32, laugh: 0.204, shrug: 0.266 }[move]
  const available = EMOTES[move].seconds - start - 0.08
  const speed = Math.max(pace, part.length / (available * rate))
  const high = peak(part)
  let sum = 0,
    n = 0
  for (let j = 0; j < part.length; j += ms * 30) {
    const slice = part.subarray(j, j + ms * 30)
    let power = 0
    for (const x of slice) power += x * x
    if (power / slice.length > (high * 0.036) ** 2) {
      sum += power
      n += slice.length
    }
  }
  if (!n) throw Error('Check ' + name)
  const target = { cheer: 0.118, laugh: 0.104, shrug: 0.081 }[move]
  const level = Math.min(0.73, (target * high) / Math.sqrt(sum / n))
  paste(track, move, part, 0, start, level, speed)
}

mkdirSync(out, { recursive: true })
const tracks = new Map()
for (const id of recorded) {
  const track = new Float32Array((CUES.point + 2.75) * rate)
  gesturesFor(track, id)
  for (const gesture of gestures) voiceFor(track, id, gesture)
  tracks.set(id, track)
}
save(DANCE, dance(), 2)
for (const [id, track] of tracks) save(effectsFor(id), track, 1)
console.log('Edited one dance loop and ' + tracks.size + ' character recordings.')
