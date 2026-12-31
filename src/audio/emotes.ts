import { DANCE_SECONDS, EMOTES, EMOTE_RANGE, type EmotePlay } from '../core/emotes.ts'
import type { Sim } from '../core/sim.ts'
import type { Look } from '../core/look.ts'
import { voiceOf } from '../core/voices.ts'
import { CUES, DANCE, EFFECTS, effectsFor } from './emote-cuts.ts'
import { recording } from './recordings.ts'

const recordings = new Set(__RECORDED__)
export const hasDance = recordings.has(DANCE)
export const hasEmoteFX = recordings.has(EFFECTS)

type Playing = {
  play: EmotePlay
  started: number
  clock: number
  source: AudioBufferSourceNode
  gain: GainNode
  level: number
}

type Costume = (id: number) => Look | undefined
function bank(look?: Look) {
  const file = effectsFor(voiceOf(look))
  return recordings.has(file) ? file : EFFECTS
}

type Options = { music: boolean; emoteFX: boolean }

/** The recordings stay on this device. Only the host's accepted moves can make a sound. */
export class EmoteAudio {
  private readonly context: AudioContext
  private readonly output: AudioNode
  private readonly clips = new Map<string, AudioBuffer | null>()
  private readonly playing = new Map<number, Playing>()
  private danceEnd = 0

  constructor(context: AudioContext, output: AudioNode) {
    this.context = context
    this.output = output
  }

  /** Warm the two recordings on opening the wheel. Previews are silent. */
  prepare(options: Options, look?: Look) {
    if (options.emoteFX) this.load(bank(look))
    if (options.music) this.load(DANCE)
  }

  private remember(file: string, clip: AudioBuffer) {
    // Decoded audio is much bigger than the download. Keep the music and at most six outfits.
    this.clips.delete(file)
    this.clips.set(file, clip)
    let kept = 0
    for (const [name, sound] of Array.from(this.clips).reverse()) {
      if (name !== DANCE && sound && ++kept > 6) this.clips.delete(name)
    }
  }

  private load(file: string) {
    if (!recordings.has(file) || this.clips.has(file)) return
    this.clips.set(file, null)
    void recording(this.context, file)
      .then(clip => this.remember(file, clip))
      .catch(e => {
        // A broken character download can still use the shared recording.
        if (file !== DANCE && file !== EFFECTS) recordings.delete(file)
        console.warn('No emote recording', file, e)
      })
  }

  private stop(id: number, p: Playing, correcting = false) {
    const now = this.context.currentTime
    const dance = p.play.move === 'dance'
    const end = now + (correcting ? 0.012 : dance ? 0.09 : 0.025)
    const volume = p.gain.gain
    volume.cancelScheduledValues(now)
    volume.setValueAtTime(volume.value, now)
    volume.linearRampToValueAtTime(0, end)
    p.source.stop(end)
    if (dance) this.danceEnd = end
    this.playing.delete(id)
  }

  /** Whether the island playlist should make room for our own dance. */
  frame(sim: Sim | null, me: number, local: boolean, options: Options, lookOf: Costume) {
    const ctx = this.context
    if (ctx.state !== 'running' || document.hidden) sim = null
    const moves = sim?.emotes.playing
    for (const [id, track] of this.playing) {
      const p = moves?.get(id)
      if (
        !p ||
        p.move !== track.play.move ||
        (p.move !== 'dance' && p.start !== track.play.start) ||
        (id === me && !local) ||
        (p.move === 'dance' ? id !== me || !options.music : !options.emoteFX)
      )
        this.stop(id, track)
    }
    if (!sim || !moves?.size) return false

    const own = moves.get(me)
    if (local && own && (own.move === 'dance' ? options.music : options.emoteFX))
      this.follow(me, own, sim.time, own.move === 'dance' ? 0.86 : 0.72, lookOf)
    if (options.emoteFX) {
      // Leave room for the player's own move, even on a crowded island.
      let heard = 0
      for (const [id, p] of moves) {
        if (id === me || p.move === 'dance') continue
        const other = sim.battle?.of(id)?.body ?? sim.others.get(id)
        const distance = other?.pos.distanceTo(sim.character.pos) ?? Infinity
        if (distance < EMOTE_RANGE && heard < 2) {
          this.follow(id, p, sim.time, 0.34 * (1 - distance / EMOTE_RANGE), lookOf)
          heard++
        } else {
          const track = this.playing.get(id)
          if (track) this.stop(id, track)
        }
      }
    }
    return this.playing.get(me)?.play.move === 'dance'
  }

  private follow(id: number, play: EmotePlay, clock: number, level: number, lookOf: Costume) {
    const { move, start } = play,
      dance = move === 'dance'
    const ctx = this.context,
      now = ctx.currentTime,
      age = clock - start
    if (age < 0 || age >= EMOTES[move].seconds) return
    const current = this.playing.get(id)
    if (current) {
      // The simulation can lose time after a stall. Rejoin on the current beat, never replay missed cues.
      const drift = clock - current.clock - (now - current.started)
      if (Math.abs(drift) < 0.085) {
        if (Math.abs(current.level - level) > 0.012) {
          current.level = level
          current.gain.gain.setTargetAtTime(level, now, 0.045)
        }
        return
      }
      this.stop(id, current, true)
    }
    const file = dance ? DANCE : bank(lookOf(id))
    if (!this.clips.has(file)) this.load(file)
    const clip = this.clips.get(file)
    if (!clip) return
    // Keep the phase shared with the renderer, including when a recording arrives late.
    const lead = Math.min(0.18, (ctx.outputLatency || 0) + (ctx.baseLatency || 0))
    const at = age + lead
    if (at >= EMOTES[move].seconds) return
    const source = ctx.createBufferSource(),
      gain = ctx.createGain()
    source.buffer = clip
    gain.gain.value = 0
    // Finish a correction before the next downbeat is audible. Carry that delay into the seek.
    const when = dance ? Math.max(now, this.danceEnd) : now
    gain.gain.setTargetAtTime(level, when, dance && !current ? 0.024 : 0.005)
    source.connect(gain).connect(this.output)
    if (dance) {
      source.loop = true
      source.loopEnd = DANCE_SECONDS
      source.start(when, (clock + lead + (when - now)) % DANCE_SECONDS)
    } else {
      source.start(now, CUES[move] + at, EMOTES[move].seconds - at)
    }
    this.playing.set(id, { play, started: now, clock, source, gain, level })
  }
}
