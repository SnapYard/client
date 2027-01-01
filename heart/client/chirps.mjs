import { voice } from '../sim/parts.mjs'
import { call } from './voice.mjs'

// Short calls, all inflected from the same seed and unloaded body mass.
// [onset, vowel length, start / turn / end as multiples of the root].
const inflections = {
  excited: [
    [0, 0.11, 0.75, 1.26, 1],
    [0.094, 0.164, 0.92, 1.56, 1.3],
    [0.26, 0.13, 1.31, 1.74, 1.1],
  ],
  proud: [
    [0, 0.12, 0.77, 0.88, 1],
    [0.115, 0.235, 1, 1.54, 1.37],
  ],
  curious: [
    [0, 0.1, 0.85, 1, 0.9],
    [0.16, 0.226, 0.79, 1.24, 1.69],
  ],
  confused: [
    [0, 0.168, 1, 1.2, 0.72],
    [0.254, 0.19, 0.77, 0.88, 1.39],
  ],
  sheepish: [
    [0, 0.238, 1.18, 0.9, 0.56],
    [0.253, 0.143, 0.68, 0.62, 0.51],
  ],
  shy: [
    [0, 0.14, 0.88, 0.97, 0.68],
    [0.243, 0.09, 0.69, 0.85, 0.83],
  ],
  sleepy: [[0, 0.413, 0.5, 0.79, 0.43]],
  surprised: [[0, 0.161, 0.8, 1.56, 1.15]],
  affection: [
    [0, 0.18, 0.71, 1.02, 0.87],
    [0.128, 0.29, 0.89, 1.13, 0.65],
  ],
}
export function chirp(ctx, out, seed, mass, t, kind, volume = 0.48) {
  if (kind === 'welcome') return call(ctx, out, seed, mass, t, false, volume)
  const v = voice(seed, mass),
    soft = ['shy', 'affection', 'sleepy', 'sheepish'].includes(kind)
  const vowels = inflections[kind === 'dancing' ? 'excited' : kind]
  if (!vowels) return
  for (const [i, [start, length, a, b, c]] of vowels.entries()) {
    const begin = t + start * (0.91 + v.times[1]),
      end = begin + length
    const key = v.key * (1 + v.notes[i + 1] * 0.016)
    for (const harmonic of [1, 2, 3]) {
      const tone = ctx.createOscillator(),
        amp = ctx.createGain()
      const f = key * harmonic
      tone.frequency.setValueAtTime(f * a, begin)
      tone.frequency.exponentialRampToValueAtTime(f * b, begin + length * 0.36)
      tone.frequency.exponentialRampToValueAtTime(f * c, end)
      const loud = volume * (soft ? 0.044 : 0.069) * [0, 1, 0.115, mass > 21 ? 0.072 : 0.027][harmonic]
      amp.gain.setValueAtTime(0, begin)
      amp.gain.linearRampToValueAtTime(loud, begin + 0.017)
      amp.gain.linearRampToValueAtTime(0.69 * loud, begin + length * 0.57)
      amp.gain.exponentialRampToValueAtTime(0.00001, end)
      tone.connect(amp)
      amp.connect(out)
      tone.start(begin)
      tone.stop(end + 0.012)
    }
  }
}
