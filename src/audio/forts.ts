import { OFFSETS, type Cut } from './cuts.ts'
import { recording } from './recordings.ts'

/** Pan as seen from the player's camera. A distant skirmish leaves room for your own sword. */
export function nearby(x: number, y: number, z: number, yaw: number) {
  const distance = Math.hypot(x, y, z)
  const gain = 0.58 * Math.max(0, 1 - distance / 29) ** 1.6
  const pan = (0.79 * (x * Math.cos(yaw) - z * Math.sin(yaw))) / Math.max(2, Math.hypot(x, z))
  return { gain, pan }
}

export type Cue =
  | 'start'
  | 'fresh'
  | 'taken'
  | 'stolen'
  | 'dropped'
  | 'scored'
  | 'conceded'
  | 'win'
  | 'loss'
  | 'swing'
  | 'heavy'
  | 'hit'
  | 'finish'
  | 'hurt'
  | 'block'
  | 'parry'
  | 'break'
  | 'down'
  | 'respawn'
  | 'step'
  | 'land'
  | 'shield'
  | 'snare'
  | 'grapple'
  | 'wave'
  | 'dodge'
  | 'wait'

type Mix = { ctx: AudioContext; output: GainNode; noise: AudioBuffer }

/** Four Forts' close foley, distinct from the workshop, flight gates and castle alarms. */
export class Forts {
  private mix?: Mix
  private recording?: AudioBuffer
  private lastScore = -10
  private readonly heard = new Map<string, number>()
  private readonly variants = new Map<Cue, number>()
  /** `file` is its recording, where this copy of the game has it. */
  start(ctx: AudioContext, output: GainNode, noise: AudioBuffer, file?: string) {
    this.mix = { ctx, output, noise }
    if (file)
      void recording(ctx, file)
        .then(b => {
          this.recording = b
        })
        .catch(() => {}) // A source checkout can have no recordings.
  }

  /** Cooldowns belong to each side of a fight. Distant blows cannot silence a local parry. */
  play(cue: Cue, gain = 1, pan = 0, remote = false) {
    // Sounds of a hidden page, or of one that has not been touched yet, would wait and all play at once.
    if (!this.mix || gain < 0.028 || document.hidden || this.mix.ctx.state !== 'running') return
    const { ctx } = this.mix,
      now = ctx.currentTime
    const group = cue === 'heavy' ? 'swing' : cue === 'finish' ? 'hit' : cue === 'parry' ? 'block' : cue
    const key = (remote ? 'far/' : '') + group
    const gap = cue === 'wait' ? 0.3 : remote ? 0.14 : cue === 'step' ? 0.16 : 0.057
    if (now - (this.heard.get(key) ?? -1) < gap) return
    this.heard.set(key, now)
    const i = this.variants.get(cue) ?? 0
    this.variants.set(cue, i + 1)
    const at = (id: Cut, volume: number, rate = 1, delay = 0) => this.cut(id, volume * gain, rate, pan, now + delay)
    const vary = 0.955 + Math.random() * 0.09
    switch (cue) {
      case 'start':
        at('drum', 0.62, 0.82)
        at('flag', 0.4, 1.06, 0.11)
        at('pole', 0.49, 0.96, 0.24)
        at('cheer', 0.18, 0.96, 0.17)
        break
      case 'taken':
      case 'stolen':
        at('flag', cue === 'taken' ? 0.58 : 0.3, cue === 'taken' ? 1.12 : 0.88)
        at('tap', 0.3, 1.07)
        break
      case 'dropped':
        at('rush', 0.33, 1.04)
        at('drop', 0.42, 0.94, 0.052)
        break
      case 'fresh':
      case 'respawn':
        at('pole', 0.29, 1.05)
        at('fabric', 0.38, 0.99, 0.095)
        break
      case 'scored':
      case 'conceded':
      case 'win':
      case 'loss': {
        // A sudden-death capture produces the score and match result together.
        if (now - this.lastScore < 0.65) break
        this.lastScore = now
        const own = cue === 'scored' || cue === 'win'
        at('pole', own ? 0.66 : 0.41, 0.87)
        at('flag', own ? 0.36 : 0.22, 1.09, 0.065)
        if (own) at('cheer', 0.41, 1.01, 0.13)
        else at('drum', 0.37, 0.74, 0.19)
        break
      }
      case 'swing':
      case 'heavy':
        at(i % 2 ? 'slash' : 'slice', cue === 'heavy' ? 0.46 : 0.34, vary * (cue === 'heavy' ? 0.74 : 1))
        break
      case 'hit':
      case 'finish':
        at(i % 2 ? 'smack' : 'crunch', 0.65, vary * (cue === 'finish' ? 0.8 : 0.99))
        at(cue === 'finish' ? 'buckle' : 'nick', cue === 'finish' ? 0.34 : 0.24, 0.87 * vary, 0.009)
        break
      case 'hurt':
        at('crunch', 0.44, 0.83 * vary)
        at('slam', 0.38, 0.97 * vary, 0.013)
        break
      case 'parry':
      case 'block':
        at('brace', 0.49, vary)
        at(
          cue === 'block' ? 'nick' : 'clang',
          cue === 'block' ? 0.32 : 0.55,
          vary * (cue === 'block' ? 0.77 : 0.94),
          0.009,
        )
        break
      case 'down':
      case 'break':
        at('drop', 0.52, 0.87 * vary)
        at(cue === 'break' ? 'splinter' : 'slide', 0.37, 0.83 * vary, 0.072)
        break
      case 'shield':
        at('brace', 0.39, 1.15 * vary)
        break
      case 'snare':
        at('spring', 0.38, 1.13 * vary)
        break
      case 'grapple':
        at('bolt', 0.43, 0.92 * vary)
        at('slice', 0.27, 0.69 * vary, 0.031)
        break
      case 'wave':
        at('slam', 0.73, 0.8 * vary)
        at('slice', 0.38, 0.58 * vary, 0.018)
        break
      case 'dodge':
        at('rush', 0.32, 0.93 * vary)
        break
      case 'step':
        // Alternate boots. The lighter second foot leaves space between impacts.
        at((['step', 'tread', 'sole', 'heel'] as const)[i % 4], i % 2 ? 0.051 : 0.069, (i % 2 ? 0.88 : 0.79) * vary)
        break
      case 'land':
        at('drum', 0.38, 1.05 * vary)
        break
      case 'wait':
        at('tap', 0.16, 0.83)
        break
    }
  }
  private cut(id: Cut, gain: number, rate: number, pan: number, time: number) {
    const { ctx, output, noise } = this.mix!
    const s = ctx.createBufferSource(),
      amp = ctx.createGain()
    if (Math.abs(pan) > 0.03) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      amp.connect(stereo).connect(output)
    } else amp.connect(output)
    if (this.recording) {
      const { start, length } = OFFSETS[id]
      s.buffer = this.recording
      s.playbackRate.value = rate
      amp.gain.value = gain
      s.connect(amp)
      s.start(time, start, length)
    } else {
      // Dry, short filtered impacts in the absence of audio files. No oscillator alarms.
      const cloth = ['fabric', 'flag', 'slice', 'slash', 'rush', 'cheer'].includes(id),
        steel = ['nick', 'clang', 'spring', 'bolt', 'splinter', 'buckle'].includes(id),
        delay = cloth ? 0.048 : 0.002,
        duration = (cloth ? 0.218 : steel ? 0.115 : 0.142) / rate,
        f = ctx.createBiquadFilter()
      f.type = cloth || steel ? 'bandpass' : 'lowpass'
      f.frequency.setValueAtTime((cloth ? 920 : steel ? 1780 : 610) * rate, time)
      f.frequency.exponentialRampToValueAtTime((cloth ? 220 : steel ? 1130 : 135) * rate, time + duration)
      f.Q.value = steel ? 1.7 : 0.84
      amp.gain.setValueAtTime(0.0001, time)
      amp.gain.linearRampToValueAtTime(gain * (cloth ? 0.28 : steel ? 0.47 : 1.42), time + delay)
      amp.gain.exponentialRampToValueAtTime(0.0001, time + duration)
      s.buffer = noise
      s.connect(f).connect(amp)
      s.start(time, Math.random(), duration)
    }
  }
}
