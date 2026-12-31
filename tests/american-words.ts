/**
 * Snapyard is written in American English. These are the British spellings that a check looks for, in code, data and documents,
 * with what to write instead, and the few places where one has to stay. `american.test.ts` runs it.
 */
export interface Stay {
  /** Which files, by their path from the top of the project. */
  files: RegExp
  /** What stays. Without it the whole file is left alone. */
  text?: RegExp
  why: string
}
const words = new Map<string, string>()
/** `colour color` and the endings that both take. */
const add = (british: string, american: string, ends = '') => {
  for (const e of ['', ...ends.split(' ').filter(Boolean)]) words.set(british + e, american + e)
}
for (const [b, a, ends] of [
  ['colour', 'color', 's ed ing ful less ist'],
  ['recolour', 'recolor', 's ed ing'],
  ['discolour', 'discolor', 's ed'],
  ['armour', 'armor', 's ed er y'],
  ['harbour', 'harbor', 's ed ing master masters'],
  ['honour', 'honor', 's ed ing able'],
  ['neighbour', 'neighbor', 's ing hood ly'],
  ['favour', 'favor', 's ed ing able ite ites'],
  ['behaviour', 'behavior', 's'],
  ['flavour', 'flavor', 's ed'],
  ['humour', 'humor', 's'],
  ['labour', 'labor', 's ed'],
  ['rumour', 'rumor', 's'],
  ['vapour', 'vapor', 's'],
  ['endeavour', 'endeavor', 's'],
  ['savour', 'savor', 's'],
  ['mould', 'mold', 's ed ing ings er y'],
  ['smoulder', 'smolder', 's ed ing'],
  ['centre', 'center', 's line lines piece pieces'],
  ['metre', 'meter', 's'],
  ['centimetre', 'centimeter', 's'],
  ['millimetre', 'millimeter', 's'],
  ['kilometre', 'kilometer', 's'],
  ['litre', 'liter', 's'],
  ['theatre', 'theater', 's'],
  ['fibre', 'fiber', 's'],
  ['spectre', 'specter', 's'],
  ['sombre', 'somber', ''],
  ['lustre', 'luster', ''],
  ['manoeuvre', 'maneuver', 's'],
  ['defence', 'defense', 's less'],
  ['offence', 'offense', 's'],
  ['pretence', 'pretense', 's'],
  ['licence', 'license', 's'],
  ['grey', 'gray', 's ed ing ish er'],
  ['tyre', 'tire', 's'],
  ['kerb', 'curb', 's side'],
  ['plough', 'plow', 's ed ing'],
  ['draught', 'draft', 's y'],
  ['aeroplane', 'airplane', 's'],
  ['aerofoil', 'airfoil', 's'],
  ['windscreen', 'windshield', 's'],
  ['chequer', 'checker', 's ed ing'],
  ['louvre', 'louver', 's'],
  ['programme', 'program', 's'],
  ['jewel', 'jewel', ''],
  ['enrol', 'enroll', 's'],
  ['enrolment', 'enrollment', 's'],
  ['fulfil', 'fulfill', 's'],
  ['skilful', 'skillful', 'ly'],
  ['artefact', 'artifact', 's'],
  ['judgement', 'judgment', 's'],
  ['anticlockwise', 'counterclockwise', ''],
  ['towards', 'toward', ''],
  ['whilst', 'while', ''],
  ['amongst', 'among', ''],
  ['spelt', 'spelled', ''],
  ['spilt', 'spilled', ''],
  ['spoilt', 'spoiled', ''],
  ['learnt', 'learned', ''],
  ['leant', 'leaned', ''],
  ['jewellery', 'jewelry', ''],
] as const)
  add(b, a, ends)
words.delete('jewel')
for (const pair of `centring centering
  centred centered
  louvred louvered
  manoeuvred maneuvered
  manoeuvring maneuvering
  manoeuvrable maneuverable
  storey story
  storeys stories
  storeyed storied
  catalogue catalog
  catalogues catalogs
  catalogued cataloged
  spanner wrench
  spanners wrenches
  cosy cozy
  cosier cozier
  practise practice
  practised practiced
  practises practices
  practising practicing
  modelled modeled
  modelling modeling
  modeller modeler
  remodelled remodeled
  travelled traveled
  travelling traveling
  traveller traveler
  travellers travelers
  cancelled canceled
  cancelling canceling
  labelled labeled
  labelling labeling
  relabelled relabeled
  levelled leveled
  levelling leveling
  panelled paneled
  panelling paneling
  signalled signaled
  signalling signaling
  bevelled beveled
  bevelling beveling
  enamelled enameled
  jewelled jeweled
  jeweller jeweler
  jewellers jewelers
  spiralled spiraled
  spiralling spiraling
  channelled channeled
  channelling channeling
  tunnelled tunneled
  tunnelling tunneling
  funnelled funneled
  funnelling funneling
  fuelled fueled
  fuelling fueling
  dialled dialed
  dialling dialing
  swivelled swiveled
  swivelling swiveling
  marshalled marshaled
  chiselled chiseled
  gravelled graveled
  totalled totaled
  totalling totaling
  marvellous marvelous`.split('\n')) {
  const [b, a] = pair.trim().split(' ')
  words.set(b, a)
}
/** Verbs in -ise, and what is made of them. */
for (const w of `organ recogn real final normal custom minim maxim optim synchron stabil quant initial serial random summar emphas
  apolog categor character crystall energ equal general local memor mobil neutral penal personal priorit special standard util visual
  author capital harmon vector token parametr digit item fertil familiar modern polar steril subsid symbol sympath
  immobil destabil reorgan deserial maximal industrial central linear discret raster container pressur vapor magnet synthes hypnot mechan`
  .split(/\s+/)
  .filter(Boolean))
  for (const e of ['ise', 'ises', 'ised', 'iser', 'isers', 'ising', 'isation', 'isations'])
    words.set(w + e, w + e.replace('is', 'iz'))
for (const w of ['anal', 'paral', 'catal'])
  for (const e of ['yse', 'ysed', 'yser', 'ysing']) words.set(w + e, w + e.replace('ys', 'yz'))

/** Each British spelling, in small letters, and the American one. */
export const WORDS: ReadonlyMap<string, string> = words

const py = /\.py$/
/** Where a British spelling stays, and why. */
export const STAYS: Stay[] = [
  { files: /^(package-lock\.json|LICENSE|LICENSE-ASSETS)$/, why: 'not ours to write' },
  { files: /^public\/assets\//, why: 'built files' },
  { files: /^tests\/american(-words)?(\.test)?\.ts$/, why: 'the list itself' },
  { files: /^tests\/zz-/, why: 'scratch files' },
  { files: /^tests\/fixtures\/saves\//, why: 'what older versions stored. Never edited' },
  { files: /^tests\/fixtures\/version\.json$/, why: 'only `npm run raise` writes it' },
  { files: /^src\/game\/stored\.ts$/, why: 'the names that saves have in the browser' },
  { files: /^src\/places\/spelling\.ts$/, why: 'the British spellings that a data file may use' },
  { files: /^tests\/(spelling|saves-worlds)\.test\.ts$/, why: 'tests of those two' },
  {
    files: /./,
    text: /\bmould-bed-4x4\b|\bwindscreen-2x4\b/,
    why: 'ids of pieces, which are in saves, and the names of their models',
  },
  {
    files: /^(src\/core\/catalog|blender)\//,
    text: /(['"])(mould_bed|tyrestack|chequers|windscreen)\1|\b(mould_bed|tyrestack|chequers|windscreen)(?=[(=,])|(?<=[=,] ?)(mould_bed|tyrestack|chequers|windscreen)\b/,
    why: 'the scripts that make the models are called by these names, which decide where each draws its shades',
  },
  {
    files: /^src\/core\/search\.ts$/,
    text: /const TWINS = new Map\([\s\S]*?\n\)/,
    why: 'whoever types the British word finds the piece too',
  },
  {
    files: /^src\/core\/catalog\/colors\.ts$/,
    text: /tags: '[^']*'/,
    why: 'whoever types the British word finds the color too',
  },
  {
    files: /^tests\/search[\w-]*\.test\.ts$/,
    text: /'(tyre|bonnet|windscreen|aeroplane|mould|armour|chequered|propellor|manoeuvring|aerofoil|stabiliser|(light |dark )?grey)( [a-z]+)?'/,
    why: 'whoever types the British word finds the piece too',
  },
  {
    files: /^docs\/features\/picking-pieces\.md$/,
    text: /find the same pieces: [^.]*\./,
    why: 'says which British words are found',
  },
  { files: /^(licenses|tests\/kept\.test)\.ts$/, text: /'licences\.txt'/, why: 'pages of an older build link to it' },
  { files: /^licenses\.ts$/, text: /licen\[cs\]e/, why: 'packages call the file either' },
  {
    files: /^(src\/net|tests)\//,
    text: /\/?[\w|/-]*cancelled-popup[\w|/-]*|auth\/[\w-]*cancelled[\w-]*/,
    why: "Firebase's words",
  },
  {
    files: /^tests\/scenes\/motors\.mjs$/,
    text: /\['colour'\]/,
    why: 'reads the save as the browser has it',
  },
  { files: /^src\/render\//, text: /\.rotateTowards\(/, why: 'a name of three.js' },
  { files: /^tests\/scenes\/kept-store\.mjs$/, text: /\bcancelled:/, why: 'a name of the browser' },
]

const cased = (like: string, w: string) =>
  like === like.toUpperCase()
    ? w.toUpperCase()
    : like[0] === like[0].toUpperCase()
      ? w[0].toUpperCase() + w.slice(1)
      : w
const all = [...words.keys()].sort((a, b) => b.length - a.length),
  title = all.map(w => w[0].toUpperCase() + w.slice(1))
/** Whole words, and the words that a name in code is made of: `uColour`, `COLOUR_NAMES`, `harbour-face`. */
const FIND = new RegExp(
  `(?<![A-Za-z])(?:${all.join('|')})(?![a-z])|(?:${title.join('|')})(?![a-z])|(?<![A-Za-z])(?:${all.join('|').toUpperCase()})(?![A-Za-z])`,
  'g',
)

/** Data that Python code asks for by name, which is spelled as in the files. */
const KEYS = /^(colour|centre|color|center|moulds|molds)s?$/
/**
 * The plain strings of a Python file. They are names inside built models and what recordings were asked for with, so they stay.
 * Comments, the notes under a `def`, names in code and `f` strings are read like anything else.
 */
export function strings(text: string): [number, number][] {
  const out: [number, number][] = [],
    // What people say in the game is written here too, letter for letter.
    from = text.indexOf('\nLINES = {'),
    to = from < 0 ? -1 : text.indexOf('\n}', from),
    find = /#[^\n]*|([rbfRBF]{0,2})('''|"""|'|")/g
  for (let m = find.exec(text); m; m = find.exec(text)) {
    if (m[0][0] === '#') continue
    const start = m.index + m[0].length
    let end = start
    while (end < text.length && !text.startsWith(m[2], end)) end += text[end] === '\\' ? 2 : 1
    find.lastIndex = end + m[2].length
    const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index),
      note = m[2].length === 3 && !line.trim()
    if (start > from && start < to) continue
    if (!note && !/f/i.test(m[1]) && !KEYS.test(text.slice(start, end))) out.push([start, end])
  }
  return out
}

/** Parts of a file where a British spelling stays. Null when that is all of it. */
export function kept(file: string, text: string): [number, number][] | null {
  const out: [number, number][] = py.test(file) ? strings(text) : []
  for (const s of STAYS) {
    if (!s.files.test(file)) continue
    if (!s.text) return null
    for (const m of text.matchAll(new RegExp(s.text, 'g'))) out.push([m.index, m.index + m[0].length])
  }
  return out
}
export interface Found {
  at: number
  word: string
  use: string
}
/** The British spellings of a text that have no reason to be there. */
export function british(file: string, text: string): Found[] {
  const found = [...text.matchAll(FIND)]
  if (!found.length) return []
  const stay = kept(file, text)
  if (!stay) return []
  return found
    .filter(m => !stay.some(([from, to]) => m.index >= from && m.index < to))
    .map(m => ({ at: m.index, word: m[0], use: cased(m[0], words.get(m[0].toLowerCase())!) }))
}
/** Files that are text and ours. */
export const READ = /\.(ts|mjs|js|css|json|md|html|py|yml|yaml|txt|sh|toml|svg)$|(^|\/)[A-Z][\w-]*$|(^|\/)\.[\w-]+$/
