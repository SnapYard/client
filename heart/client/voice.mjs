import { voice } from '../sim/parts.mjs'

// A synthetic contact call with a seed-specific contour. Transpose the carrier,
// not the event clock, so the deep response has the same timing as the call.
export function call(ctx, output, seed, mass, start, deep = false, volume = 1) {
  const v = voice(seed, mass)
  for (let i = 0; i < v.notes.length; i++) {
    const t = start + v.times[i],
      length = (i === 3 ? 0.235 : 0.11) * (deep ? 1.38 : 1)
    const pitch = (v.key * 2 ** (v.notes[i] / 12)) / (deep ? 8 : 1)
    for (const harmonic of deep ? [1, 2, 3, 4] : [1, 2]) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      const f = pitch * harmonic
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f * 0.86, t)
      osc.frequency.exponentialRampToValueAtTime(f * 1.04, t + 0.031)
      osc.frequency.exponentialRampToValueAtTime(f * (i === 3 ? 0.69 : 0.97), t + length)
      const peak = (deep ? 0.134 : 0.064) * volume * (harmonic === 1 ? 1 : deep ? 0.57 / harmonic : 0.114)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(peak, t + 0.017)
      gain.gain.exponentialRampToValueAtTime(0.00006, t + length)
      osc.connect(gain)
      gain.connect(output)
      osc.start(t)
      osc.stop(t + length + 0.01)
    }
  }
}
export class Calls {
  on = true
  unlock() {
    if (!this.on) return
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      const c = (this.ctx = new Audio())
      const bus = (this.bus = c.createGain())
      bus.gain.value = 0.6
      bus.connect(c.destination)
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {})
  }
  toggle() {
    this.on = !this.on
    if (this.on) this.unlock()
    if (this.bus) this.bus.gain.setTargetAtTime(this.on ? 0.6 : 0, this.ctx.currentTime, 0.015)
    return this.on
  }
  // Light mallet strikes. Short non-harmonic transients leave room for
  // the creature's actual voice. The same bus handles mute and capture.
  chime(kind, number = 0, delay = 0, volume = 1) {
    const ctx = this.ctx
    if (!this.on || !ctx || ctx.state === 'closed') return
    const praise = kind === 'praise'
    const big = kind === 'unlock' || (kind === 'pair' && number === 3)
    const base = praise ? 912 : kind === 'unlock' ? 624 : [0, 488, 617, 732][number] || 488
    // Leave the beginning of the call to Pip, then answer with the lantern.
    const start = ctx.currentTime + 0.013 + delay + (kind === 'keeper' ? 0.215 : 0)
    // Soft stereo placement also preserves both cues in a mono downmix.
    const pan =
      kind !== 'lock' ? 0 : number === 'listen' ? 0.63 : number === 'snooze' || number === 'startled' ? -0.63 : 0
    const out = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : this.bus
    if (out !== this.bus) {
      out.pan.value = pan
      out.connect(this.bus)
    }
    const stroke = (f, offset, gain, fall) => {
      for (const [multiple, strength, life] of [
        [1, 1, 1],
        [2.013, 0.32, 0.54],
        [3.62, 0.097, 0.21],
        [5.45, 0.031, 0.12],
      ]) {
        const voice = ctx.createOscillator(),
          amp = ctx.createGain()
        const t = start + offset,
          length = fall * life,
          hz = multiple * f
        voice.frequency.setValueAtTime(hz * 1.025, t)
        voice.frequency.exponentialRampToValueAtTime(hz, t + 0.022)
        amp.gain.setValueAtTime(0, t)
        amp.gain.linearRampToValueAtTime(volume * gain * strength, t + 0.005)
        amp.gain.exponentialRampToValueAtTime(0.00003, t + length)
        voice.connect(amp)
        amp.connect(out)
        voice.start(t)
        voice.stop(t + length + 0.012)
      }
    }
    if (
      kind === 'rumble' ||
      kind === 'hoist' ||
      kind === 'spray' ||
      kind === 'winch' ||
      kind === 'crumble' ||
      kind === 'bolt' ||
      kind === 'slip' ||
      kind === 'splash' ||
      kind === 'updraft'
    ) {
      // The ratchet, cracks and splashes share a short deterministic noise
      // buffer. Every plank sounds on its own simulation tick. Recalling a
      // pet does not leave an entire collapse scheduled on the audio bus.
      if (!this.debris || this.debris.sampleRate !== ctx.sampleRate) {
        const size = Math.ceil(ctx.sampleRate * 0.84)
        this.debris = ctx.createBuffer(1, size, ctx.sampleRate)
        const samples = this.debris.getChannelData(0)
        let state = 637
        for (let i = 0; i < size; i++) {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0
          samples[i] = state / 2147483648 - 1
        }
      }
      const rustle = (offset, from, to, len, gain, peak = 0.006, Q = 1.2) => {
        const source = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter(),
          env = ctx.createGain()
        source.buffer = this.debris
        const t = start + offset
        filter.type = 'bandpass'
        filter.Q.value = Q
        filter.frequency.setValueAtTime(from, t)
        filter.frequency.exponentialRampToValueAtTime(to, t + len)
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(volume * gain, t + peak)
        env.gain.exponentialRampToValueAtTime(0.00003, t + len)
        source.connect(filter)
        filter.connect(env)
        env.connect(this.bus)
        source.start(t, ((number % 7) + offset) * 0.012, len)
      }
      if (kind === 'rumble' || kind === 'hoist' || kind === 'spray') {
        // Short, band-limited layers. The low rock movement is still audible
        // through small speakers via its higher transients and loose gravel.
        const rubble = kind === 'rumble',
          wind = kind === 'spray'
        const count = rubble ? 6 : wind ? 15 : 18
        for (let i = 0; i < count; i++) {
          const v = i / (count - 1)
          const t = i * (wind ? 0.331 : 0.23)
          const k = Math.sin(0.18 + v * 2.85)
          if (wind) {
            rustle(t, 835 + 173 * Math.sin(i * 1.72), 290, 0.715, 0.079 * k, 0.31, 0.47)
            rustle(t, 1952 - 30 * i, 1538, 0.588, 0.016 * k, 0.27, 0.68)
          } else {
            rustle(t, 63 + 17 * k, 39, 0.68, 0.52 * k, 0.194, 0.58)
            rustle(t + 0.03, 135 + 37 * k, 91, 0.49, 0.103 * k, 0.173, 0.91)
            if (rubble) {
              rustle(t + 0.054, 1453, 580, 0.114, 0.048, 0.007, 0.89)
              rustle(t + 0.131, 751, 235, 0.192, 0.037, 0.004, 1.41)
            } else {
              rustle(t + 0.12, 421, 185, 0.168, 0.043 * k, 0.012, 1.4)
              if (i % 3 === 0) stroke(172 - v * 34, t + 0.12, 0.021, 0.206)
            }
          }
        }
        if (kind === 'hoist') {
          for (const t of [0.16, 4.43]) {
            rustle(t, 183, 59, 0.46, 0.35, 0.024, 0.61)
            rustle(t + 0.096, 740, 170, 0.27, 0.084, 0.006, 0.77)
            stroke(208, t + 0.064, 0.031, 0.226)
          }
        }
        return
      }
      if (kind === 'updraft') {
        // Air over a wing. The low band lifts first and a softer, higher
        // breath trails it, with a little less weight above the canyon.
        const height = 1 + number * 0.132
        rustle(0, 119 * height, 423 * height, 0.753, 0.081, 0.392, 0.86)
        rustle(0.31, 253 * height, 920 * height, 0.751, 0.052, 0.384, 1.02)
        rustle(0.55, 542 * height, 1346 * height, 0.716, 0.021, 0.243, 1.19)
        rustle(0.782, 390 * height, 611 * height, 0.704, 0.022, 0.137, 0.78)
        return
      }
      if (kind === 'winch') {
        for (let j = 0; j < 9; j++) {
          rustle(j * 0.236, 1090 + 23 * j, 228, 0.23, 0.113)
          rustle(j * 0.236 + 0.067, 1892, 440, 0.082, 0.051)
        }
      } else if (kind === 'bolt') {
        rustle(0, 1780, 363, 0.27, 0.188)
        stroke(253, 0.049, 0.062, 0.21)
        stroke(933, 0.14, 0.033, 0.43)
      } else if (kind === 'crumble') {
        const dry = 0.99 - 0.025 * number
        rustle(0, 630 + (number % 4) * 138, 118, 0.315, 0.216 * dry)
        rustle(0.033, 2384, 680, 0.162, 0.106 * dry)
        stroke(121 + ((number * 3) % 19), 0.011, 0.047 * dry, 0.285)
        rustle(0.647, 655, 2270, 0.453, 0.062, 0.048, 0.69)
      } else if (kind === 'slip') rustle(0, 573, 163, 0.442, 0.118, 0.12)
      else {
        rustle(0, 216, 890, 0.59, 0.209, 0.071, 0.74)
        rustle(0.07, 1228, 5118, 0.54, 0.069, 0.092, 0.58)
        // Two short, upward squeaks at the pitch of this particular Heart.
        // The first clears the spray and the second follows the double take.
        const key = Math.min(990, Math.max(304, Number(number) || 492))
        const squeak = (when, hz, bend, length, strength) => {
          const t = start + when
          for (const harmonic of [1, 2]) {
            const osc = ctx.createOscillator(),
              wave = ctx.createGain()
            const high = hz * bend * harmonic
            const peak = volume * strength * (harmonic === 1 ? 1 : 0.145)
            osc.frequency.setValueAtTime(hz * harmonic, t)
            osc.frequency.exponentialRampToValueAtTime(high, t + length * 0.69)
            osc.frequency.exponentialRampToValueAtTime(high * 0.92, t + length)
            wave.gain.setValueAtTime(0, t)
            wave.gain.linearRampToValueAtTime(peak, t + length * 0.17)
            wave.gain.exponentialRampToValueAtTime(peak * 0.57, t + length * 0.66)
            wave.gain.exponentialRampToValueAtTime(0.00003, t + length)
            osc.connect(wave)
            wave.connect(this.bus)
            osc.start(t)
            osc.stop(t + length + 0.012)
          }
        }
        squeak(0.073, 138, 2.04, 0.122, 0.032)
        squeak(0.156, 287, 1.68, 0.091, 0.019)
        squeak(0.25, key * 0.87, 1.56, 0.123, 0.061)
        squeak(0.412, key * 1.09, 1.62, 0.174, 0.043)
        for (const offset of [0.56, 0.8, 1.06, 1.33]) rustle(offset, 532, 2281, 0.168, 0.058, 0.022, 0.71)
      }
      return
    }
    if (kind === 'lock') {
      if (number === 'snooze' || number === 'startled') {
        const startled = number === 'startled'
        // A rounded two-part owl breath. A chirp in its face produces a
        // shorter, upward squeak instead. No recorded dialogue or music.
        for (const [at, freq, len] of startled
          ? [
              [0, 537, 0.172],
              [0.175, 642, 0.26],
            ]
          : [
              [0, 346, 0.318],
              [0.366, 298, 0.51],
            ]) {
          for (const h of [1, 2, 3]) {
            const voice = ctx.createOscillator(),
              gain = ctx.createGain()
            const t = start + at,
              f = freq * h
            voice.frequency.setValueAtTime(f * (startled ? 0.75 : 0.93), t)
            voice.frequency.exponentialRampToValueAtTime(f * (startled ? 1.19 : 1.04), t + 0.28 * len)
            voice.frequency.exponentialRampToValueAtTime(f * (startled ? 0.91 : 0.74), t + len)
            gain.gain.setValueAtTime(0, t)
            gain.gain.linearRampToValueAtTime((volume * (startled ? 0.039 : 0.075)) / (h * h * h), t + len * 0.21)
            gain.gain.exponentialRampToValueAtTime(0.00004, t + len)
            voice.connect(gain)
            gain.connect(out)
            voice.start(t)
            voice.stop(t + len + 0.01)
          }
        }
      } else if (number === 'chime') {
        stroke(589, 0, 0.092, 1.23)
        stroke(1180, 0.007, 0.022, 0.92)
      } else if (number === 'listen') {
        stroke(886, 0, 0.044, 0.38)
        stroke(1290, 0.146, 0.046, 0.41)
      } else if (number === 'miss') {
        stroke(183, 0, 0.072, 0.21)
        stroke(139, 0.108, 0.046, 0.25)
      } else if (number === 'step' || number === 'choose') stroke(number === 'step' ? 211 : 509, 0, 0.05, 0.138)
      else {
        stroke(397, 0, 0.048, 0.45)
        stroke(796, 0.093, 0.052, 0.63)
        if (number !== 'open') stroke(1190, 0.184, 0.029, 0.83)
      }
      return
    }
    if (kind === 'keeper') {
      stroke(726, 0, 0.041, 0.268)
      stroke(1065, 0.162, 0.04, 0.35)
      for (let k = 0; k < 7; k++) stroke(k % 2 ? 294 : 267, 0.31 + k * 0.177, 0.025, 0.067)
      return
    }
    if (kind === 'meadow') {
      stroke(184, 0, 0.048, 0.189)
      stroke(560, 0.058, 0.025, 0.4)
      return
    }
    if (kind === 'lit') {
      stroke(1136, 0, 0.047, 0.54)
      stroke(1717, 0.033, 0.024, 0.53)
      return
    }
    stroke(base, 0, praise ? 0.052 : 0.083, praise ? 0.34 : 0.7)
    stroke(base * (praise ? 1.33 : 1.49), praise ? 0.087 : 0.11, 0.045, big ? 0.97 : 0.48)
    if (big) stroke(base * 2.01, 0.234, 0.036, 1.17)
  }
  play(who, mass, delay = 0, volume = 1, deep = false) {
    if (!this.on || !this.ctx || this.ctx.state === 'closed') return
    const c = this.ctx
    if (deep && !this.cave) {
      this.cave = c.createGain()
      this.cave.connect(this.bus)
      const ir = c.createBuffer(2, Math.ceil(c.sampleRate * 3), c.sampleRate)
      let v = 1029
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch)
        for (let j = 0; j < data.length; j++) {
          v = (Math.imul(v, 1664525) + 1013904223) >>> 0
          data[j] = (v / 2147483648 - 1) * Math.pow(1 - j / data.length, 3.35)
        }
      }
      const echo = c.createConvolver()
      echo.buffer = ir
      this.cave.connect(echo)
      echo.connect(this.bus)
    }
    call(c, deep ? this.cave : this.bus, who.seed, mass, c.currentTime + 0.025 + delay, deep, volume)
  }
}
