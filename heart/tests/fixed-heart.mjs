// Isolate locomotion and routing for experiments with frozen, deliberately
// arbitrary weights. No fixtures or alternate training controls ship to the
// browser. Examples, the campaign, saves and reconnections use Expedition.
import { Expedition } from '../sim/expedition.mjs'
import { updatePersonality } from '../sim/personality.mjs'
import { annotate } from '../sim/recollection.mjs'
import assert from 'node:assert/strict'

export class FixedHeart extends Expedition {
  needsExample() {
    return false
  }
}
export function preset(w, id, op) {
  const m = w.members.get(id),
    p = w.profiles.get(id)
  const next = updatePersonality(m.personality, op, m.who.seed)
  assert.ok(next, 'Invalid test fixture')
  p.story = annotate(p.story, m.personality, next, op)
  m.personality = p.personality = next
  m.idea = null
  w.revision++
}
