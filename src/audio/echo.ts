/** Seconds that a great stone room answers for, and seconds for its depth and its brightness to die away by 60 dB. */
export const ANSWER = 4.2
const LOW = 4,
  HIGH = 1.3,
  /** The band of pitches that the room answers in, in hertz. Measured with Sahra's voice and with footsteps. */
  BAND = 2650
/** What a clap in the hall leaves behind, for each ear: smooth noise that swells in at once and dies away, the bright part
 * first. It is evened so that a voice or a footstep sent there comes back as loud as it went, at any rate. */
export function answer(rate: number, seconds = ANSWER): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  // The same room every time.
  let seed = 20261
  const noise = () => (seed = (seed * 48271) % 2147483647) / 1073741823.5 - 1
  const tau = (2 * Math.PI) / rate,
    dark = 1 - Math.exp(-tau * 900),
    bright = 1 - Math.exp(-tau * 4500),
    // Rumble would only turn to mud.
    deep = 1 - Math.exp(-tau * 110),
    lowFall = 10 ** (-3 / (LOW * rate)),
    highFall = 10 ** (-3 / (HIGH * rate)),
    // The nearest wall is a few meters off.
    first = 0.014 * rate,
    swell = 0.045 * rate
  const side = () => {
    const out = new Float32Array(Math.round(rate * seconds)),
      close = out.length - 0.3 * rate
    let a = 0,
      b = 0,
      c = 0,
      low = 1,
      high = 1,
      sum = 0
    for (let i = Math.ceil(first); i < out.length; i++) {
      const x = noise()
      b += bright * (x - b)
      a += dark * (b - a)
      c += deep * (a - c)
      low *= lowFall
      high *= highFall
      const v =
        ((a - c) * low + 0.35 * (b - a) * high) *
        Math.min(1, (i - first) / swell) *
        Math.min(1, (out.length - i) / (out.length - close))
      out[i] = v
      sum += v * v
    }
    const k = Math.sqrt((2 * BAND) / rate / sum)
    for (let i = 0; i < out.length; i++) out[i] *= k
    return out
  }
  return [side(), side()]
}

/** A great stone room that short sounds are sent to as well. Made only where there is one, and let go again. */
export class Echo {
  /** Connect what should ring to this. */
  readonly send: GainNode
  private readonly room: ConvolverNode
  constructor(c: AudioContext, out: AudioNode) {
    const sides = answer(c.sampleRate),
      buffer = c.createBuffer(2, sides[0].length, c.sampleRate)
    sides.forEach((s, n) => buffer.copyToChannel(s, n))
    this.send = c.createGain()
    this.send.gain.value = 0
    this.room = c.createConvolver()
    this.room.normalize = false
    this.room.buffer = buffer
    this.send.connect(this.room).connect(out)
  }
  /** How much of each sound rings. What rings already dies away by itself. */
  level(k: number) {
    this.send.gain.setTargetAtTime(k, this.send.context.currentTime, 0.12)
  }
  drop() {
    this.send.disconnect()
    this.room.disconnect()
  }
}
