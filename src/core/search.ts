import { CATEGORIES, COLORS, PARTS, SETS, needsStuds, type Category, type PartDef } from './catalog.ts'

export interface Query {
  parts: PartDef[]
  color: number | null
  /** The words that named the color, as they were typed. */
  said: string | null
  /** Whether a word, a size or a number was typed. A color alone asks nothing of the pieces. */
  asked: boolean
}
/** Lower case, sizes with an x, and no apostrophes: "Ship's" is the word "ships" however it is typed. */
const plain = (s: string) => s.toLowerCase().replace(/×/g, 'x').replace(/[°'’]/g, '')
/** Words end at anything that is neither a letter nor a digit, in a name and in what is typed alike. */
const split = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const SIZE = /^\d+(x\d+)+$/

const singular = (w: string) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)
/** Wheels and wheel, curved and curve, steering and steer, braking and brake: one word. */
function same(a: string, b: string) {
  if (a === b) return true
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  if (short.length < 3) return false
  const rest = long.startsWith(short) ? long.slice(short.length) : ''
  return (
    rest === 's' ||
    rest === 'es' ||
    rest === 'ed' ||
    rest === 'ing' ||
    (short.endsWith('e') && (rest === 'd' || long === `${short.slice(0, -1)}ing`))
  )
}
/** Two spellings, or two countries' words, for one thing: either finds what the other does. */
const TWINS = new Map(
  [
    ['tyre', 'tire'],
    ['bonnet', 'hood'],
    ['windscreen', 'windshield'],
    ['aeroplane', 'airplane'],
    ['grey', 'gray'],
    ['mould', 'mold'],
    ['armour', 'armor'],
    ['chequered', 'checkered'],
    ['aerofoil', 'airfoil'],
    ['manoeuvring', 'maneuvering'],
    ['stabiliser', 'stabilizer'],
  ].flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ]) as [string, string][],
)

/** How well a word of a piece answers a typed one: it is that word, it begins with it, or it is a slip of the fingers away. */
const WHOLE = 9,
  START = 6,
  SLIP = 3
/** Added for where the word is: it says what the piece is, it is elsewhere in the name, or it is only the name of the shelf. Search words add nothing. */
const IS = 4.5,
  NAMED = 1.5,
  SHELF = -2
/**
 * Added to a piece that works on a machine, when a word was typed, and taken off one made for a single ship, aircraft
 * or puzzle. So a wheel, which is a tire by its search words, comes before a Tire Stack, a rudder that steers before an
 * oar that is only called Steering, and a thruster for any build before the jet of one aircraft.
 */
const WORKS = 2,
  SET = 5
/** Added to the piece whose whole name was typed, so that every piece is the first answer to its own name. */
const ITSELF = 10

interface Word {
  text: string
  one: string
  /** What its place adds when the whole word is typed, and when only its beginning is. */
  at: number
  begun: number
  /** For two words of the name written as one: how long the first is. */
  joined: number
}
const JOINS = new Set(['on', 'and', 'of', 'with', 'for']),
  HANDS = new Set(['left', 'right'])
function wordsOf(d: PartDef) {
  const name = split(plain(d.name)).filter(w => !/^\d+(x\d+)*$/.test(w)),
    words: Word[] = [],
    add = (text: string, at: number, begun = at, joined = 0) =>
      words.push({ text, one: singular(text), at, begun, joined })
  // What a piece is comes last in its name: before "on Davits", and before which hand it is for.
  let is = name.findIndex((w, i) => i > 0 && JOINS.has(w))
  is = (is < 0 ? name.length : is) - 1
  while (is > 0 && HANDS.has(name[is])) is--
  const place = (i: number) => (i === is ? IS : NAMED)
  name.forEach((w, i) => {
    add(w, place(i))
    // "taillight" finds the Tail Light and "offroad" the Off-road Wheel. Half typed, it is still mostly the first word.
    if (i) add(name[i - 1] + w, place(i), place(i - 1), name[i - 1].length)
  })
  for (const w of split(plain(d.tags))) add(w, 0)
  for (const w of split(plain(d.category))) add(w, SHELF)
  return words
}
const special = new Set(SETS.flat())
const INDEX = PARTS.filter(d => !d.game).map((d, order) => {
  const name = split(plain(d.name))
  return {
    d,
    order,
    sizes: name.filter(w => SIZE.test(w)),
    numbers: name.filter(w => /^\d+(x\d+)*$/.test(w)).flatMap(w => w.split('x')),
    itself: name.map(singular).sort().join(' '),
    words: wordsOf(d),
    phrases: ` ${split(plain(d.tags)).join(' ')} `,
    // What does a job on a machine or on the water, which a hull section does no more than a brick does.
    works: needsStuds(d) || (!!d.marine && d.marine !== 'hull') || d.light === 'head' || d.light === 'tail',
    set: special.has(d),
  }
})
type Entry = (typeof INDEX)[number]

/** One edit away, or the same letters in order: forgiving of typos without matching everything. */
function close(word: string, q: string) {
  if (q.length < 4 || Math.abs(word.length - q.length) > 1) return false
  let i = 0,
    j = 0,
    edits = 0
  while (i < word.length && j < q.length) {
    if (word[i] === q[j]) {
      i++
      j++
      continue
    }
    if (++edits > 1) return false
    if (word[i] === q[j + 1] && word[i + 1] === q[j]) {
      i += 2
      j += 2
    } else if (word.length > q.length) i++
    else if (word.length < q.length) j++
    else {
      i++
      j++
    }
  }
  return edits + (word.length - i) + (q.length - j) <= 1
}

/** The best that any word of a piece does for a typed one. Nothing matches in the middle of a word, and a slip must begin with the right letter. */
function answers(e: Entry, t: string, slips: boolean) {
  const one = singular(t)
  let best = 0
  for (const w of e.words) {
    const how =
      // A name's compound word is its last part too: a Headlight is a light, a Windshield a shield.
      same(w.text, t) || (w.at > 0 && !w.joined && one.length > 4 && w.one.endsWith(one))
        ? WHOLE
        : t.length > w.joined && w.text.startsWith(t)
          ? START + t.length / w.text.length
          : !slips || w.text[0] !== t[0]
            ? 0
            : close(w.text, t)
              ? SLIP
              : t.length > 3 && w.text.length > t.length && close(w.text.slice(0, t.length), t)
                ? SLIP - 0.5
                : 0
    if (how) best = Math.max(best, how + (how === WHOLE ? w.at : w.begun))
  }
  return best
}

/** What one typed word, size or number gives each piece: nothing, if the piece does not answer it. */
function scorer(t: string): (e: Entry) => number {
  const size = SIZE.test(t) ? t.split('x').map(Number) : null
  if (size) {
    // A size in the name counts for most, then the footprint either way around. A third number is the height in bricks.
    const [a, b, c] = size,
      [lo, hi] = [Math.min(a, b), Math.max(a, b)]
    return e =>
      e.sizes.includes(t)
        ? 12
        : e.sizes.some(z => z.startsWith(`${t}x`))
          ? 11
          : Math.min(e.d.w, e.d.d) === lo && Math.max(e.d.w, e.d.d) === hi && !e.d.wheel && (!c || e.d.h === c * 3)
            ? 10
            : 0
  }
  if (/^\d+$/.test(t)) return e => (e.numbers.includes(t) ? 3 : 0)
  // A word that the catalog knows is taken at its word. Only one that it does not know may be a slip of the fingers.
  const twin = TWINS.get(t) ?? TWINS.get(singular(t)),
    either = (e: Entry, slips: boolean) => Math.max(answers(e, t, slips), twin ? answers(e, twin, slips) : 0),
    slips = !INDEX.some(e => either(e, false))
  return e => either(e, slips)
}

/**
 * What names a color: its name, and the other names its search words give it. The longest is tried first, so "light
 * gray" beats "gray", and a name before a search word. One search word alone is left to the pieces when they know it:
 * "glass" finds windows.
 */
const COLOR_NAMES = COLORS.flatMap((c, i) => [
  { i, said: c.name.toLowerCase(), named: true },
  ...(c.tags ?? '')
    .split(',')
    .map(t => t.trim())
    .filter(t => t && (t.includes(' ') || !INDEX.some(e => answers(e, t, false))))
    .map(said => ({ i, said, named: false })),
])
  .sort((a, b) => b.said.length - a.said.length || Number(b.named) - Number(a.named) || a.i - b.i)
  .map(c => ({ ...c, find: new RegExp(`(^|\\s)${c.said}(\\s|$)`) }))

/**
 * "red 2x4", "4 2 plate", "stearing axel", "big wheel": color words pick the color, sizes match either way around.
 * Best first: by how well each typed word is answered, then pieces for building anything before those of a set, then the
 * order of the catalog. With no word typed, the whole shelf by the last two of those.
 */
export function search(text: string, category: Category | null = null, recent: string[] = []): Query {
  let q = plain(text).trim()
  let color: number | null = null,
    said: string | null = null
  for (const c of COLOR_NAMES) {
    const m = q.match(c.find)
    if (m) {
      color = c.i
      said = c.said
      q = (q.slice(0, m.index) + ' ' + q.slice(m.index! + m[0].length)).trim()
      break
    }
  }
  q = q.replace(/(\d+)\s*(?:x|\*|by)\s*(\d+)(?:\s*(?:x|\*|by)\s*(\d+))?/g, (_m, a, b, c) =>
    [a, b, c].filter(Boolean).join('x'),
  )
  // Bare "2 4" is a size too, but "33 3x4" is an angle and a size.
  q = q.replace(/(?<![\dx])(\d+)\s+(\d+)(?![\dx])/g, (m, a, b) =>
    Number(a) <= 16 && Number(b) <= 16 ? `${a}x${b}` : m,
  )
  const terms = split(q)
  const pool = category ? INDEX.filter(e => e.d.category === category) : INDEX
  // With nothing asked for, the shelf as it stands: what builds anything, then what was made for one ship, aircraft or puzzle.
  if (!terms.length) {
    const shelf = [...pool.filter(e => !e.set), ...pool.filter(e => e.set)]
    return { parts: shelf.map(e => e.d), color, said, asked: false }
  }
  const each = terms.map(scorer),
    // A size asks for a shape, not for a job.
    wordy = terms.some(t => !/^\d+(x\d+)*$/.test(t)),
    // Words that belong together, such as a steering wheel, count for more than each on its own.
    phrase = terms.length > 1 ? ` ${terms.join(' ')}` : null,
    itself = terms.map(singular).sort().join(' ')
  const scored: { e: Entry; score: number }[] = []
  for (const e of pool) {
    let score = phrase && e.phrases.includes(phrase) ? 6 : 0
    for (const of of each) {
      const s = of(e)
      if (!s) {
        score = NaN
        break
      }
      score += s
    }
    if (Number.isNaN(score)) continue
    if (wordy) score += (e.works ? WORKS : 0) - (e.set ? SET : 0)
    if (recent.includes(e.d.id)) score += 0.8
    if (e.itself === itself) score += ITSELF
    scored.push({ e, score })
  }
  scored.sort((a, b) => b.score - a.score || Number(a.e.set) - Number(b.e.set) || a.e.order - b.e.order)
  return { parts: scored.map(s => s.e.d), color, said, asked: true }
}
/** Saved builds by name, best first. */
export function named<T extends { name: string }>(text: string, list: T[]): T[] {
  const terms = split(plain(text))
  if (!terms.length) return list
  return list
    .map(k => {
      const words = split(plain(k.name))
      const each = terms.map(t =>
        Math.max(
          0,
          ...words.map(w =>
            w === t ? 9 : w.startsWith(t) ? 6 : t.length > 2 && w.includes(t) ? 3 : close(w, t) ? 2 : 0,
          ),
        ),
      )
      return { k, score: each.every(Boolean) ? each.reduce((a, b) => a + b, 0) : 0 }
    })
    .filter(x => x.score)
    .sort((a, b) => b.score - a.score)
    .map(x => x.k)
}
export { CATEGORIES }
