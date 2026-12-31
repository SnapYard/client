/** Going back to the start of an island: a soft rush up, and a soft settling where somebody comes down. Both are recordings, and it is silent without them. */
import { Recordings } from './recordings.ts'

export const GO = 'homeward-go.mp3',
  COME = 'homeward-come.mp3'
/** How loud each is for the one who goes, of what its recording has: at its loudest no more than the click of a piece. */
export const LEVEL = 0.45

export class HomewardAudio {
  private readonly from: Recordings
  constructor(c: AudioContext, output: AudioNode) {
    this.from = new Recordings(c, output)
    this.from.load(GO)
    this.from.load(COME)
  }
  /** `share` is how much of it is heard here, from 0 to 1. */
  play(file: typeof GO | typeof COME, share = 1) {
    const clip = this.from.get(file)
    if (clip && share > 0.01) this.from.play(clip, [0, clip.duration], LEVEL * Math.min(1, share))
  }
}
