import { HEROES, RAIDERS } from './heroes.ts'
import { DESERT_OUTFITS, OUTFITS, type Look, type SlotId } from './look.ts'

// Use the pieces, never a player's name, colors or skin. A shared outfit should
// sound the same on every device without adding a voice field to messages or saves.
const parts: [SlotId, number][] = [
  ['head', 12],
  ['chest', 5],
  ['back', 5],
  ['emblem', 4],
  ['shirt', 4],
  ['marks', 3],
  ['gaze', 2],
  ['beard', 2],
  ['shoulders', 2],
  ['legs', 2],
  ['mouth', 1],
]
const cast = [...OUTFITS, ...DESERT_OUTFITS, ...HEROES, ...RAIDERS].map(({ name, look }) => ({
  id: name.toLowerCase().replaceAll(' ', '-'),
  look,
  traits: parts.filter(([slot]) => !['none', 'plain', 'bright', 'smile'].includes(look[slot][0])),
}))
export const VOICES = [...new Set(cast.map(c => c.id))]

/** Keep a preset's voice through small edits. Custom outfits use their closest match. */
export function voiceOf(look?: Look) {
  let voice = 'builder'
  let best = 0
  if (look) {
    for (const c of cast) {
      if (c.look === look) return c.id
      let score = 0
      for (const [slot, weight] of c.traits) if (look[slot][0] === c.look[slot][0]) score += weight
      if (score > best) {
        voice = c.id
        best = score
      }
    }
  }
  return voice
}
