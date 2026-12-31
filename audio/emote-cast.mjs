// Source takes and small playback-rate adjustments, in cheer / laugh / shrug order.
// The cast has separate ElevenLabs takes for each gesture.
const directions = {
  builder: ['brick-cheer', 1, 'shrug'],
  knight: ['champ-warcry', 1, 0.9],
  samurai: [0.89, 1, 0.94],
  viking: ['viking-roar', 0.93, 1],
  'space-captain': [1, 1, 1],
  wizard: [0.94, 0.95, 1],
  hero: [1, 1.06, 1.07],
  pirate: [0.97, 0.95, 0.91],
  ninja: [0.96, 1, 1],
  racer: ['cheer', 1, 1.07],
  champion: [0.89, 1, 0.89],
  'dragon-rider': [0.91, 0.9, 0.92],
  robot: ['robot-beam', 1.04, 'robot-shrug'],
  'powered-suit': [0.88, 1, 1],
  monarch: [0.94, 1, 0.95],
  fairy: [0.93, 'laugh', 0.94],
  skeleton: ['bones-celebrate', 'bones-cackle', 'bones-hum'],
  'pumpkin-king': ['king-whoop', 0.97, 'king-unsure'],
  chef: [0.89, 0.93, 1.05],
  cowhand: [0.98, 0.95, 1.03],
  'sand-runner': [1, 1, 1.1],
  'sand-scout': [1, 1, 1.02],
  'worm-watcher': [1.02, 1.06, 1.06],
  'sun-guard': [0.92, 0.96, 1],
  'dew-farmer': [0.94, 0.94, 0.92],
  'caravan-trader': [1, 0.95, 1],
  'scrap-raider': [0.89, 1, 1.09],
  'amber-regent': [0.9, 0.92, 0.94],
  rogue: [0.96, 1, 1.04],
  berserker: [0.91, 1, 1],
  ranger: ['ranger-whoop', 0.89, 0.95],
  blue: [0.89, 0.98, 0.98],
  red: [0.92, 1, 'red-unsure'],
  green: [1.04, 1.06, 1.11],
  yellow: [1.02, 1.05, 0.98],
}

/** Everybody with takes of their own. Any other outfit sounds like the Builder. */
export const recorded = Object.keys(directions)

export const gestures = ['cheer', 'laugh', 'shrug']
export function performance(voice, move) {
  const pick = directions[voice][gestures.indexOf(move)]
  if (typeof pick === 'number') return [voice + '-' + move, pick]
  return [pick, pick === 'cheer' ? 0.95 : 1]
}

// Fit the gesture sounds to the materials the character is wearing.
export function outfit(voice) {
  const mechanical = ['robot', 'powered-suit'].includes(voice)
  const armor =
    mechanical ||
    ['knight', 'samurai', 'champion', 'sun-guard', 'blue', 'red', 'green', 'yellow', 'space-captain'].includes(voice)
  const bones = voice === 'skeleton'
  const cape = [
    'hero',
    'wizard',
    'knight',
    'viking',
    'monarch',
    'dragon-rider',
    'fairy',
    'skeleton',
    'pumpkin-king',
    'rogue',
    'ranger',
    'caravan-trader',
  ].includes(voice)
  const quick = ['fairy', 'green', 'racer', 'worm-watcher', 'ninja', 'rogue'].includes(voice)
  const heavy = armor || ['viking', 'berserker', 'pumpkin-king', 'wizard', 'dew-farmer'].includes(voice)
  return { mechanical, armor, bones, cape, speed: quick ? 1.11 : heavy ? 0.89 : 1 }
}
