import { fetchKept } from '../kept-store.ts'
import { soundPath } from './open.ts'

/** Where a sound is in its file, and how long it lasts, in seconds. */
export type Cue = readonly [start: number, length: number]
export type Track = { s: AudioBufferSourceNode; g: GainNode }

/** A recording, by the name of its file in public/assets/sounds, or as `openFile` names an open one, ready to play. */
export const recording = (ctx: BaseAudioContext, file: string) =>
  fetchKept(soundPath(file), bytes => ctx.decodeAudioData(bytes))

/** Optional recordings, each fetched once and only if this copy of the game has it. */
export class Recordings {
  readonly ctx: AudioContext
  readonly out: GainNode
  /** Where short sounds are sent as well, while there is a great room around. */
  echo?: AudioNode
  private readonly asked = new Set<string>()
  private readonly clips = new Map<string, AudioBuffer>()
  constructor(c: AudioContext, output: AudioNode) {
    this.ctx = c
    this.out = c.createGain()
    this.out.connect(output)
  }
  get(file: string) {
    return this.clips.get(file)
  }
  load(file: string) {
    if (this.asked.has(file) || !__RECORDED__.includes(file)) return
    this.asked.add(file)
    void recording(this.ctx, file)
      .then(clip => {
        // It may have been dropped while it was on its way.
        if (this.asked.has(file)) this.clips.set(file, clip)
      })
      .catch(e => console.warn('No recording', file, e))
  }
  /** Lets go of one, which takes much room. What plays goes on, and it can be loaded again. */
  drop(file: string) {
    this.asked.delete(file)
    this.clips.delete(file)
  }
  /** `wait` is in seconds, and so is `into`: where in its round a loop begins. */
  play(buffer: AudioBuffer, cue: Cue, gain: number, rate = 1, loop = false, wait = 0, into = 0): Track {
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain()
    s.buffer = buffer
    s.playbackRate.value = rate
    g.gain.value = gain
    s.connect(g).connect(this.out)
    if (this.echo && !loop) g.connect(this.echo)
    const [start, length] = cue
    if (loop) {
      s.loop = true
      s.loopStart = start
      s.loopEnd = start + length
      s.start(0, start + into)
    } else s.start(wait > 0 ? this.ctx.currentTime + wait : 0, start, length)
    return { s, g }
  }
}
