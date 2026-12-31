/** Nearby players hear the worm burst from the sand. Only its rider hears the winches and the rolling underfoot. */
import type { Sound } from '../audio.ts'
import { smooth } from '../core/noise.ts'
import { FLIGHT, STAGGER, type Perch } from '../core/rider.ts'
import { CRUISE } from '../core/worm-body.ts'
import { Recordings, type Cue, type Track } from './recordings.ts'

export const THUD = 'harpoon-thud.mp3',
  RUMBLE = 'worm-rumble-ride.mp3'
/** How loud each is, of what its recording has. The rumble is never above this, and lies under the wind over the dunes. */
export const THUD_LEVEL = 0.91,
  RUMBLE_LEVEL = 0.5
/** The part of the rumble that repeats. The recording goes on a little at both ends, clear of the padding. */
export const ROUND: Cue = [0.5, 8]
/** The second bite is a little quieter and lower. */
const SECOND = 0.85,
  LOWER = 0.96,
  ASIDE = 0.25
/** The rumble comes and follows the worm slowly, being there after about a second. It goes at once, and is stopped after so many seconds. */
const COMES = 0.35,
  GOES = 0.07,
  GONE = 0.45

/** How loud the rumble is at a worm's speed in meters a second: nothing when it lies still. `t` is in seconds. It swells a little, so that no round is like the last. */
export const rumbleLevel = (speed: number, t: number) =>
  RUMBLE_LEVEL * smooth(0.5, CRUISE, speed) * (0.85 + 0.1 * Math.sin(t * 0.37) + 0.05 * Math.sin(t * 0.91))

export interface Emergence {
  event: 'rise' | 'break'
  level: number
  pan: number
}

export class RideAudio {
  private readonly sound: Pick<Sound, 'tone' | 'hit' | 'harpoons'>
  private second?: { track?: Track }
  private swell?: Track
  private readonly from: Recordings
  private rumble?: Track
  /** Whether harpoons are in the air. */
  private flying = false

  constructor(c: AudioContext, output: AudioNode, sound: Pick<Sound, 'tone' | 'hit' | 'harpoons'>) {
    this.sound = sound
    this.from = new Recordings(c, output)
    this.from.load(THUD)
    this.from.load(RUMBLE)
  }
  /** The call is audible beside the runway whether or not the listener is on a worm. */
  frame(perch: Perch | null, event?: Emergence, playing = true) {
    const ride = perch?.riding ? perch : null
    if (this.swell && !playing) {
      this.swell.s.stop()
      this.swell = undefined
    }
    if (playing && event?.level) this.breach(event)
    // Whoever jumps off before they bite hears nothing of them, nor does whoever turns the sound on in the middle of a ride.
    if (!this.flying && ride && ride.since < STAGGER) {
      this.sound.harpoons()
      this.sound.hit(2700, 1.4, 0.08, 0.24)
      this.sound.hit(680, 0.87, 0.4, 0.28)
      this.sound.hit(1920, 1.6, 0.12, 0.23, 'bandpass', STAGGER)
    }
    if (this.flying && ride && ride.since >= FLIGHT) this.bite()
    if (this.second) {
      if (!ride || ride.since < FLIGHT) {
        this.second.track?.s.stop()
        this.second = undefined
      } else if (ride.since >= FLIGHT + STAGGER) {
        // The winch locks and the full weight comes onto the two lines together.
        this.sound.hit(2250, 1.1, 0.087, 0.27)
        this.sound.tone(148, 57, 0.31, 0.24)
        this.sound.hit(380, 1.3, 0.35, 0.36, 'bandpass', 0.022)
        this.second = undefined
      }
    }
    this.flying = !!ride && ride.since < FLIGHT
    if (ride) this.roll(ride.worm.speed)
    else this.stop()
  }
  private pan(track: Track, place: number) {
    const side = this.from.ctx.createStereoPanner()
    side.pan.value = place
    track.g.disconnect()
    track.g.connect(side).connect(this.from.out)
    return track
  }
  private bite() {
    const clip = this.from.get(THUD)
    this.sound.hit(1550, 1.3, 0.09, 0.24)
    this.sound.tone(222, 93, 0.158, 0.16)
    this.second = {}
    if (!clip) return
    this.pan(this.from.play(clip, [0, clip.duration], THUD_LEVEL, 1), -ASIDE)
    this.second.track = this.pan(
      this.from.play(clip, [0, clip.duration], THUD_LEVEL * SECOND, LOWER, false, STAGGER),
      ASIDE,
    )
  }
  private breach({ event, level, pan }: Emergence) {
    const { sound, from } = this,
      now = from.ctx.currentTime
    if (event === 'rise') {
      const roll = from.get(RUMBLE)
      if (roll) {
        // Pitch a short stretch down. Its peak arrives just as the ridge splits.
        this.swell = this.pan(from.play(roll, [1.05, 3.15], 0.05 * level, 0.79), pan * 0.65)
        const gain = this.swell.g.gain
        gain.setValueAtTime(0.05 * level, now)
        gain.exponentialRampToValueAtTime(1.42 * level, now + 1.15)
        gain.setTargetAtTime(0, now + 1.58, 0.49)
      }
      sound.hit(149, 1.25, 2.3, 0.4 * level, 'lowpass')
      sound.hit(190, 1.4, 1.95, 0.5 * level, 'lowpass', 0.44)
      return
    }
    const crust = from.get(THUD)
    if (crust) this.pan(from.play(crust, [0, crust.duration], 1.05 * level, 0.55), pan * 0.64)
    sound.tone(104, 39, 0.93, 0.31 * level)
    sound.hit(425, 0.72, 1.28, 0.78 * level, 'lowpass')
    sound.hit(1600, 0.84, 1.23, 0.17 * level, 'bandpass', 0.035)
    sound.hit(206, 0.81, 2.15, 0.56 * level, 'lowpass', 0.15)
    sound.hit(770, 0.8, 2.2, 0.17 * level, 'bandpass', 0.32)
  }
  private roll(speed: number) {
    const now = this.from.ctx.currentTime,
      level = rumbleLevel(speed, now)
    if (!this.rumble) {
      const clip = this.from.get(RUMBLE)
      if (!clip || !level) return
      // Each ride begins somewhere else in the round.
      this.rumble = this.from.play(clip, ROUND, 0, 1, true, 0, Math.random() * ROUND[1])
    }
    this.rumble.g.gain.setTargetAtTime(level, now, COMES)
  }
  private stop() {
    if (!this.rumble) return
    const now = this.from.ctx.currentTime
    this.rumble.g.gain.setTargetAtTime(0, now, GOES)
    this.rumble.s.stop(now + GONE)
    this.rumble = undefined
  }
}
