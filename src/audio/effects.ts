/**
 * The short sounds that are made in code, with no recording: a tick, a thud, a bell. Each is a function that is given the `Sound`
 * and starts a few rushes of air (`hit`) and tones (`tone`), which say in `src/audio.ts` what their numbers are.
 *
 * To add one, write it here, give `Sound` a method of its name that calls it, and write down in `tests/effects.test.ts` what it starts.
 * Keep it soft and short: most are heard often.
 */
import type { Sound } from '../audio.ts'

/** What an effect is made with. `may` keeps many of a kind in one moment from being louder than one. */
type Maker = Pick<Sound, 'hit' | 'tone' | 'may' | 'snap'>

/** A piece coming off. */
export function pull(sound: Maker) {
  if (!sound.may('pull', 45)) return
  sound.hit(1700, 5, 0.05, 0.5)
  sound.tone(240, 520, 0.07, 0.14, 'triangle')
}
/** What was asked for cannot be done. */
export function deny(sound: Maker) {
  sound.tone(170, 120, 0.11, 0.18, 'square')
}
/** A button. */
export function tick(sound: Maker) {
  sound.hit(3600, 8, 0.02, 0.22)
}
/** A felt beater, the skin bending under the blow, the wooden shell and a soft reflection off the cliffs. */
export function drum(sound: Maker, v: number) {
  sound.hit(780, 0.72, 0.083, 0.29 * v, 'lowpass')
  sound.tone(176, 62, 0.16, 0.32 * v)
  sound.tone(91, 72, 1.31, 0.35 * v)
  sound.tone(193, 158, 0.53, 0.095 * v)
  sound.hit(210, 0.55, 0.91, 0.23 * v, 'lowpass', 0.04)
  sound.tone(88, 62, 1.25, 0.065 * v, 'sine', 0.245)
}
/** Cloth snapping open, softly. */
export function flap(sound: Maker) {
  sound.hit(520, 0.6, 0.26, 0.2, 'lowpass')
  sound.hit(1500, 0.7, 0.12, 0.07, 'bandpass', 0.05)
}
/** Two light springy clicks. */
export function harpoons(sound: Maker) {
  sound.snap(8, 0.8)
  sound.hit(900, 0.8, 0.22, 0.1)
}
/** A soft bell, a step higher each time, for going through a ring. */
export function bell(sound: Maker, n: number, later = 0) {
  const f = 392 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12)
  setTimeout(() => {
    sound.tone(f, f * 0.998, 0.7, 0.13)
    sound.tone(f * 2, f * 2, 0.35, 0.05)
  }, later)
}
/** Fighting. A blade through the air, a blow landing, a shield, a bow, a spell, something big. All kept soft, because there is a lot of it. */
export function swing(sound: Maker, heavy = false, v = 1) {
  sound.hit(heavy ? 420 : 950, 0.9, heavy ? 0.24 : 0.13, (heavy ? 0.24 : 0.14) * v)
}
export function thud(sound: Maker, big: number, v = 1) {
  sound.hit(260 + 260 * (1 - big), 0.8, 0.09 + big * 0.1, (0.3 + big * 0.25) * v, 'lowpass')
  sound.tone(130 - big * 40, 55, 0.1 + big * 0.08, (0.12 + big * 0.14) * v, 'triangle')
}
export function clang(sound: Maker, v = 1) {
  sound.tone(1240, 1180, 0.2, 0.045 * v, 'triangle')
  sound.tone(1870, 1800, 0.13, 0.03 * v, 'triangle')
  sound.hit(2400, 2.5, 0.05, 0.16 * v)
}
export function twang(sound: Maker, v = 1) {
  sound.tone(210, 105, 0.13, 0.16 * v, 'triangle')
  sound.hit(1700, 1.2, 0.1, 0.12 * v)
}
export function bolt(sound: Maker, v = 1) {
  sound.tone(720, 280, 0.16, 0.06 * v)
  sound.hit(2200, 1.5, 0.12, 0.06 * v)
}
export function boom(sound: Maker, size: number, v = 1) {
  sound.hit(190, 0.6, 0.35 + size * 0.45, (0.35 + size * 0.35) * v, 'lowpass')
  sound.tone(95, 34, 0.35 + size * 0.35, (0.2 + size * 0.2) * v)
}
/** A chord that rises for good news and sinks for bad. */
export function chord(sound: Maker, up: boolean) {
  for (const [i, f] of (up ? [262, 330, 392, 523] : [262, 220, 175, 131]).entries())
    sound.tone(f, f, 0.9, 0.09, 'triangle', i * 0.12)
}
/** Low brass, far off. */
export function horn(sound: Maker) {
  for (const [f, d] of [
    [98, 0],
    [147, 0.02],
    [98, 0.9],
    [196, 0.92],
  ])
    sound.tone(f, f * 1.01, 1.1, 0.1, 'sawtooth', d)
  sound.hit(300, 0.7, 1.4, 0.08, 'lowpass')
}
/** A shout. */
export function roar(sound: Maker, v = 1) {
  sound.tone(150, 82, 0.65, 0.12 * v, 'sawtooth')
  sound.tone(203, 110, 0.6, 0.06 * v, 'sawtooth')
  sound.hit(620, 0.9, 0.55, 0.16 * v)
}
/** Bricks scattering. */
export function scatter(sound: Maker, v = 1) {
  for (let i = 0; i < 4; i++)
    sound.hit(1300 + Math.random() * 2200, 5, 0.04, 0.16 * v, 'bandpass', i * 0.035 + Math.random() * 0.03)
}
export function pop(sound: Maker) {
  if (!sound.may('pop', 60)) return
  sound.hit(1500, 0.7, 0.09, 0.7, 'lowpass')
  sound.hit(2600, 1.2, 0.03, 0.35)
}
/** A soft hum rising as antigravity comes on, or sinking as it goes off. */
export function hum(sound: Maker, on: boolean) {
  if (!sound.may(`hum ${on}`, 60)) return
  const [a, b] = on ? [98, 196] : [196, 82]
  sound.tone(a, b, 0.9, 0.16)
  sound.tone(a * 1.5, b * 1.5, 0.75, 0.07)
}
export function hiss(sound: Maker) {
  if (!sound.may('hiss', 60)) return
  sound.hit(3000, 0.5, 0.65, 0.4, 'highpass')
  sound.tone(95, 45, 0.3, 0.5)
}
/** A foot on the ground. */
export function step(sound: Maker) {
  sound.hit(800 + Math.random() * 400, 2, 0.045, 0.16)
}
/** Something meeting the ground or a build: `v` is how hard, from 0 to 1. */
export function impact(sound: Maker, v: number) {
  sound.hit(300 + 700 * (1 - v), 0.9, 0.1 + v * 0.25, 0.14 + v * 0.75)
  sound.tone(150, 50, 0.12 + v * 0.15, v * 0.6, 'triangle')
}
/** Joints giving way. */
export function crack(sound: Maker) {
  if (!sound.may('crack', 60)) return
  for (let i = 0; i < 4; i++) sound.hit(1500 + Math.random() * 2600, 5, 0.05, 0.5, 'bandpass', i * 0.028)
}
