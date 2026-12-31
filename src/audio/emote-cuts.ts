import type { Emote } from '../core/emotes.ts'

/** Seconds in the effects recording. The rests between gestures keep their tails separate. */
export const CUES: Record<Exclude<Emote, 'dance'>, number> = {
  wave: 0,
  cheer: 2.5,
  clap: 5,
  bow: 7.5,
  laugh: 10,
  shrug: 12.5,
  point: 15,
}
export const EFFECTS = 'emote-effects.mp3'
export const DANCE = 'emote-dance.mp3'

/** One compact recording per character. All seven cues share the same offsets. */
export const effectsFor = (voice: string) => (voice === 'builder' ? EFFECTS : `emote-${voice}.mp3`)
