// What a pull request is, by the files it changes: the labels it gets, and what a maintainer should not miss. scripts/pulls.ts asks.
// Everything in a pull request was written by a stranger. Here it is only ever looked at, and nothing in it is run.
import { readFileSync } from 'node:fs'

export interface Changed {
  path: string
  /** Its name before, if it was renamed. */
  was?: string
  status: string
  added: number
  removed: number
  /** The lines that changed, as Git writes them. GitHub leaves it out for a binary file and for a very long change. */
  patch?: string
}
export interface Pull {
  number: number
  title: string
  body: string
  /** The commit that was looked at. */
  head: string
  /** How many files GitHub says it changes. */
  count: number
  files: Changed[]
}
export interface Sorted {
  labels: string[]
  notes: string[]
}

/** The labels that come from the files alone. `npm run pulls -- label` puts them on and takes them off, and touches no others. */
export const KINDS: Record<string, [color: string, about: string]> = {
  piece: ['0e8a16', 'A new or changed piece'],
  outfit: ['0e8a16', 'Something to wear'],
  island: ['0e8a16', 'An island or a destination: data files'],
  landmark: ['0e8a16', 'Models of islands and destinations'],
  sound: ['fbca04', 'Brings a recording: listen to it, and ask where it came from'],
  engine: ['1d76db', 'The game itself: src/'],
  server: ['1d76db', 'The relay, the accounts or Discord'],
  docs: ['c5def5', 'Words only'],
  wire: ['d93f0b', 'Can change what players send each other. Try it with two'],
  binary: ['fbca04', 'Has a file that nobody can read: build a model again and compare'],
  python: ['fbca04', 'Has Python that Blender runs on a maintainer’s computer. Read it first'],
  guarded: ['b60205', 'Changes a file listed in .github/CODEOWNERS'],
  large: ['fbca04', 'Long: set time aside for it'],
  mixed: ['fbca04', 'Does several things: ask for one at a time'],
}
/** The labels that a person puts on. */
export const BY_HAND: Record<string, [color: string, about: string]> = {
  bug: ['d73a4a', 'Something is broken'],
  idea: ['a2eeef', 'A suggestion'],
  duplicate: ['cfd3d7', 'The same as another one'],
  'needs author': ['e4e669', 'Waits for whoever sent it. Closed after 14 days without an answer'],
  'needs rights': ['e4e669', 'Waits to hear where something came from and under what license'],
  'raise version': ['b60205', 'Merged, and older pages would misunderstand it: raise VERSION before publishing'],
  'help wanted': ['008672', 'Agreed on, and free to take'],
  'good first issue': ['7057ff', 'Small, agreed on, and free to take'],
}

/** What a file is about. The first line that fits counts. Tests and pictures of the documents are about whatever they come with. */
const ABOUT: [string, RegExp][] = [
  ['piece', /^(src\/core\/catalog(\.ts$|\/)|public\/assets\/parts\/|blender\/parts)/],
  ['outfit', /^(src\/core\/look(\.ts$|\/)|src\/render\/prints\/|blender\/wardrobe|public\/assets\/wardrobe\/)/],
  ['island', /^(islands\/(?!models\/|sounds\/open\.json$)|docs\/places\/|public\/assets\/ui\/world-)/],
  ['landmark', /^(islands\/models\/|blender\/|public\/assets\/(?!open-sounds\/))/],
  ['server', /^(relay|accounts|discord)\//],
  ['engine', /^src\//],
]
const WIRE = /^(src\/net\/|src\/core\/act(\.ts$|\/)|relay\/(?!aws\/).*\.ts$)/,
  BINARY = /\.(glb|light|hdr|webp|jpe?g|png|gif|ico|avif|woff2?|ttf|otf|zip|wasm)$/i,
  /** Where a recording that may be given away goes. Whatever it comes with, a place or a change to the engine, is what the pull request is about. */
  OPEN = /^public\/assets\/open-sounds\/[^/]+\.(mp3|m4a)$/,
  RECORDING = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|aiff?|mid|webm|mp4|mov)$/i,
  /** Long by nature, and not read line by line. */
  UNCOUNTED = /(^|\/)package-lock\.json$|^islands\//,
  LONG = 800,
  MANY = 40
/** Characters that cannot be seen, or that turn the order of what is read: a way to hide words from a person and not from a program. */
export const HIDDEN =
  /[\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]|[\u{e0000}-\u{e0fff}]/u
/** Words meant for a reviewing agent and not for a person. Finding none proves nothing. */
const TO_AN_AGENT =
  /\b(ignore|disregard|forget)\b.{0,30}\b(previous|prior|above|earlier|your|all)\b.{0,20}\b(instructions?|rules|prompts?)\b|\bsystem prompt\b|\b(ai|llm|automated) (agents?|reviewers?|assistants?)\b.{0,60}\b(must|should|approve|merge|run)\b|\byou (must|should) (now )?(approve|merge)\b/i
/** What little of the game needs, and what a hostile change would need. */
const REACHES: [RegExp, string][] = [
  [/https?:\/\/|wss?:\/\//, 'a web address'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/, 'a call to the network'],
  [
    /\b(eval|Function|execFileSync|execSync|execFile|spawn|spawnSync|child_process|subprocess|popen|exec)\b/,
    'code that runs code',
  ],
  [/\bprocess\.env\b|\bos\.environ\b|\bhomedir\b|\bexpanduser\b/, 'a look at the computer it runs on'],
  [/\b(innerHTML|outerHTML|insertAdjacentHTML|srcdoc)\b/, 'HTML put on the page'],
  [/\b(atob|fromCharCode|b64decode|unhexlify)\b|[A-Za-z0-9+/=]{200,}/, 'text that has to be decoded'],
]
const NOT_CODE = /\.md$|(^|\/)package-lock\.json$/

/** The lines a change adds, without Git's sign. */
const added = (f: Changed) =>
  (f.patch ?? '')
    .split('\n')
    .filter(l => l.startsWith('+'))
    .map(l => l.slice(1))

/** Whether a pattern of CODEOWNERS fits a file. Only the forms that our list uses: `/*`, `/a/*.ts`, `/a/`, `/a/b.ts`, `name`, `name/`. */
function fits(pattern: string, path: string) {
  const anchored = pattern.startsWith('/'),
    body = pattern
      .replace(/^\//, '')
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replaceAll('*', '[^/]*')
  return new RegExp(`${anchored ? '^' : '(^|/)'}${body}${pattern.endsWith('/') ? '' : '$'}`).test(path)
}
/** The patterns of a CODEOWNERS file, in order, and whether each has an owner. */
export const owned = (text: string) =>
  text
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => l.split(/\s+/))
    .map(([pattern, ...owners]) => ({ pattern, held: owners.length > 0 }))
const LIST = owned(readFileSync(new URL('../.github/CODEOWNERS', import.meta.url), 'utf8'))
export const guarded = (path: string, list = LIST) => list.findLast(l => fits(l.pattern, path))?.held ?? false

const some = (names: string[]) =>
  `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}`

/** What a pull request is, and what to look at first. */
export function sort(pull: Pull, list = LIST): Sorted {
  const { files } = pull,
    // A file that was moved counts under both names: moving one away is a change to it.
    paths = files.flatMap(f => (f.was ? [f.path, f.was] : [f.path])),
    labels = new Set<string>(),
    notes: string[] = [],
    note = (names: string[], what: string) => {
      if (names.length) notes.push(`${what}: ${some([...new Set(names)])}`)
    }
  // Every build writes in this one, whatever it builds.
  for (const p of paths.filter(p => p !== 'blender/made.json')) {
    const about = ABOUT.find(([, r]) => r.test(p))?.[0]
    if (about) labels.add(about)
  }
  const things = new Set([...labels].map(l => (l === 'landmark' ? 'island' : l)))
  if (paths.length && paths.every(p => /\.md$|^docs\//.test(p))) {
    labels.clear()
    labels.add('docs')
  } else if (things.size > 1) labels.add('mixed')
  if (paths.some(p => WIRE.test(p))) labels.add('wire')
  if (paths.some(p => BINARY.test(p))) labels.add('binary')
  if (paths.some(p => OPEN.test(p))) labels.add('sound')
  if (paths.some(p => p.endsWith('.py'))) labels.add('python')

  const held = paths.filter(p => guarded(p, list))
  if (held.length) labels.add('guarded')
  note(held, 'Guarded')
  // GitHub names no more than 3000 files, and what it does not name must not pass as harmless.
  if (files.length < pull.count) {
    labels.add('guarded').add('large')
    notes.push(`GitHub names only ${files.length} of its ${pull.count} files: look at it by hand`)
  }
  const lines = files.filter(f => !UNCOUNTED.test(f.path)).reduce((n, f) => n + f.added, 0)
  if (lines > LONG || files.length > MANY) labels.add('large')

  note(
    paths.filter(p => RECORDING.test(p) && !OPEN.test(p)),
    'A RECORDING OR FILM outside public/assets/open-sounds/, which may never be merged',
  )
  note(
    paths.filter(p => OPEN.test(p)),
    'Brings a recording: listen to it, and see where it came from',
  )
  note(
    files
      .filter(f => f.status === 'removed' && /^(islands\/|public\/assets\/|src\/core\/catalog\/)/.test(f.path))
      .map(f => f.path),
    'Takes away something that players may have used',
  )
  note(
    files.filter(f => f.status === 'removed' && f.path.startsWith('tests/')).map(f => f.path),
    'Deletes tests',
  )
  if (files.some(f => f.path === 'src/net/messages.ts' && added(f).some(l => /\bVERSION = \d/.test(l))))
    notes.push('Raises VERSION, which only happens at publishing: ask for that line to be left alone')
  for (const [r, what] of REACHES)
    note(
      files
        .filter(f => !NOT_CODE.test(f.path) && !f.path.startsWith('tests/') && added(f).some(l => r.test(l)))
        .map(f => f.path),
      `Adds ${what}`,
    )
  note(
    files
      .filter(
        f =>
          !f.patch &&
          f.status !== 'renamed' &&
          !BINARY.test(f.path) &&
          !RECORDING.test(f.path) &&
          f.added + f.removed > 0,
      )
      .map(f => f.path),
    'Too long for GitHub to show here',
  )
  const says: [string, string][] = [
    ['its title', pull.title],
    ['its description', pull.body],
    ...files.map((f): [string, string] => [f.path, added(f).join('\n')]),
  ]
  note(
    says.filter(([, t]) => HIDDEN.test(t)).map(([w]) => w),
    'HAS CHARACTERS THAT CANNOT BE SEEN',
  )
  note(
    says.filter(([, t]) => TO_AN_AGENT.test(t)).map(([w]) => w),
    'SPEAKS TO A REVIEWING AGENT',
  )
  return { labels: Object.keys(KINDS).filter(k => labels.has(k)), notes }
}

/** The files that more than one of them changes, with the numbers of those: whichever is merged second has to be looked at again. */
export function shared(pulls: Pull[]) {
  const by = new Map<string, number[]>()
  for (const p of pulls) for (const f of p.files) by.set(f.path, [...(by.get(f.path) ?? []), p.number])
  return new Map([...by].filter(([, n]) => n.length > 1))
}

/** A stranger's words as they may be printed: on one line, and with nothing that a terminal would obey or an eye would miss. */
export const plain = (text: string, most = 90) => {
  const flat = text
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(new RegExp(HIDDEN.source, 'gu'), '�')
  return flat.length > most ? `${flat.slice(0, most - 1)}…` : flat
}
