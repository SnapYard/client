import { COLOR, flag, list, NOISE, num, one, RANGE, row, shape, text, type Check } from '../check.ts'
import { DEFENSE_KINDS } from '../defenses.ts'
import { siteKinds } from '../models.ts'
import { BUILDINGS, SCENERY } from '../scenery.ts'
import { GROUNDS } from './spec.ts'

const REACH = 268,
  place = num(-REACH, REACH),
  size = num(1, 600),
  seed = num(0, 1e6),
  share = num(0, 1),
  color = text(7, COLOR)
const range = RANGE,
  noise = NOISE
const where = {
  'height?': shape(range),
  'slope?': shape(range),
  'road?': shape(range),
  'mesa?': shape(range),
  'loose?': shape(range),
  'edge?': shape(range),
  'luck?': shape(range),
  'near?': shape({ ...range, x: place, z: place, 'stretch?': num(0.1, 10) }),
  'noise?': list(shape({ ...noise, ...range }), 1, 4),
  'wobble?': shape(noise),
  'on?': list(one(GROUNDS), 1, GROUNDS.length),
}
const shares: Check = (v, at, say) =>
  shape(Object.fromEntries(Object.keys(SCENERY).map(k => [`${k}?`, share])))(v, at, say)
const hill = { x: place, z: place, rx: size, rz: size, height: num(0, 120) }
/** What each field of an island file may hold. How they go together is in `sense.ts`. */
export const ISLAND = shape({
  id: text(40, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: text(40),
  about: text(80),
  'search?': text(160),
  'order?': num(0, 1000),
  'sanctuary?': shape({ at: row(num(-2400, 2400), num(-2400, 2400)), name: text(30) }),
  'pier?': shape({ at: row(place, place), out: one1, name: text(30), deck: num(4, 20) }),
  heights: shape({
    base: num(0.8, 20),
    'noise?': list(shape({ ...noise, height: num(-60, 60) }), 0, 8),
    'mountains?': shape({ seed, list: list(shape({ ...hill, ridge: num(0, 80) }), 1, 24) }),
    'dunes?': shape({
      seed,
      height: num(0, 40),
      vary: num(0, 40),
      length: num(10, 400),
      bend: num(0, 400),
      wind: row(num(-1, 1), num(-1, 1)),
      calm: share,
    }),
    'loose?': shape({ x: place, z: place, rx: size, rz: size, from: num(0, 10), to: num(0, 10), lift: num(-5, 20) }),
    'mesas?': shape({ seed, list: list(shape(hill), 1, 24) }),
    'basins?': list(shape({ x: place, z: place, rx: size, rz: size, depth: num(0, 40) }), 0, 24),
    'coast?': shape({ radius: num(80, 240), vary: num(0, 120), seed }),
    'moat?': shape({ r: num(5, 200), width: num(2, 60), bank: num(0.5, 40), depth: num(0.5, 12) }),
    'isles?': list(shape({ x: place, z: place, r: num(6, 60), height: num(1, 20) }), 1, 24),
  }),
  road: (v, at, say) => {
    if (!Array.isArray(v) || v.length) list(row(place, place), 4, 64)(v, at, say)
  },
  ground: list(shape({ ground: one(['grass', 'sand', 'rock', 'snow', 'dirt']), ...where }), 1, 24),
  'stepped?': shape(where),
  'soft?': shape(where),
  plants: list(
    shape({ plant: shares, 'from?': share, 'patches?': shape({ ...noise, over: num(-1, 1) }), ...where }),
    0,
    40,
  ),
  'waterside?': shares,
  'buildings?': list(
    shape({ kind: one(Object.keys(BUILDINGS)), x: place, z: place, 'turn?': one4, 'y?': num(-10, 120) }),
    0,
    60,
  ),
  'gates?': list(share, 0, 8),
  colors: shape({
    ...Object.fromEntries(GROUNDS.map(g => [g, list(color, 1, 8)])),
    floor: color,
    'beyond?': color,
    'tarmac?': color,
  }),
  sky: shape({
    map: one(['sky', 'sky-desert', 'sky-dusk']),
    light: color,
    haze: num(0, 0.02),
    'horizon?': row(num(0, 4), num(0, 4), num(0, 4)),
  }),
  sound: shape({
    'songs?': list(text(40, /^[a-z0-9-]+$/), 1, 20),
    'wind?': flag,
    'shore?': flag,
    'water?': shape({ x: place, z: place }),
  }),
  labels: list(shape({ text: text(30), x: place, z: place }), 0, 12),
  vehicles: shape({
    car: one(['roadster', 'buggy']),
    flyer: one(['plane', 'skiff']),
    'pit?': one(['rally', 'outpost']),
  }),
  'outfits?': one(['desert']),
  'worms?': list(row(place, place, num(-7, 7), num(0, 600)), 1, 3),
  'match?': shape({
    game: one(['siege']),
    plots: list(row(place, place), 2, 4),
    half: num(6, 40),
    tall: num(3, 40),
    money: num(50, 1e5),
    build: num(20, 3600),
    play: num(20, 3600),
  }),
  'landmarks?': list(
    shape({
      // Asked for when a file is checked, and not before: a broken pack of models is then named, and stops nothing else.
      kind: (v, at, say) => one(siteKinds())(v, at, say),
      x: place,
      y: num(-100, 100),
      z: place,
      'turn?': num(-6.29, 6.29),
      'scale?': num(0.2, 6),
    }),
    0,
    16,
  ),
  'engineering?': shape({ yard: one(['proving-ground']) }),
  'football?': shape({ drives: num(1, 4), huddle: num(10, 60), 'quarter?': num(0, 300) }),
  'battle?': shape({
    start: row(place, place),
    'gates?': list(row(place, place), 1, 12),
    'gatehouses?': flag,
    'waves?': num(1, 50),
    'first?': num(1, 20),
    'climb?': num(0, 10),
    'more?': list(num(0, 10), 0, 20),
    'rest?': num(3, 300),
    'contest?': shape({
      flag: row(place, place),
      homes: list(row(place, place), 2, 4),
      camps: list(row(place, place), 2, 4),
      time: num(30, 3600),
    }),
    'beacon?': row(place, place),
    'gate?': row(place, place),
    'ladders?': list(row(place, place, place, place), 1, 8),
    'sites?': list(shape({ kind: one(DEFENSE_KINDS), x: place, z: place }), 1, 24),
    'field?': row(place, place, place, place),
  }),
  'courses?': list(
    shape({
      name: text(30),
      ride: one(['eagle', 'worm']),
      gates: list(row(place, num(0, 130), place), 3, 40),
      board: shape({ x: place, z: place, 'turn?': one4 }),
    }),
    1,
    4,
  ),
  'eagles?': list(shape({ path: list(row(place, num(5, 130), place), 3, 32) }), 1, 2),
})
function one1(v: unknown, at: string, say: (problem: string) => void) {
  if (v !== 1 && v !== -1) say(`${at} should be 1, for a pier that points east, or -1, for west`)
}
function one4(v: unknown, at: string, say: (problem: string) => void) {
  if (![0, 1, 2, 3].includes(v as number)) say(`${at} should be 0, 1, 2 or 3 quarter turns`)
}
