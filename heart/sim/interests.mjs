import { notice } from './brain.mjs'
import { outlook, recent } from './personality.mjs'
export const distill = ({ prize, friend, gear, near, moving, scared }) =>
  notice({ prize, pal: friend, gear, near, moving }) | (scared ? recent : 0)
export const gardenPhrases = {
  pal: 'Greets the keeper',
  ball: 'Goes for the ball',
  stay: 'Keeps you company',
  explore: 'Explores the yard',
}
export function gardenChoice(net, scene) {
  return focus(outlook(net, scene), scene)
}
export function focus(mood, scene) {
  const eligible = scene & 1 ? 'ball' : scene & 16 ? 'pal' : scene & 34 ? 'stay' : 'explore'
  const path =
    mood.attention === 'pal' || mood.visit
      ? 'pal'
      : mood.attention === 'prize'
        ? 'ball'
        : mood.attention === 'owner'
          ? 'stay'
          : eligible
  return { path, mood }
}
