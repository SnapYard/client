// Every link in a document leads somewhere: the file is there, and so is the heading that the link names.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { test } from 'node:test'

const root = new URL('../', import.meta.url),
  read = (f: string) => readFileSync(new URL(f, root), 'utf8'),
  // Not ours, or made by a build. Agents keep whole copies of the repository in `.claude/worktrees`.
  LEFT_OUT = new Set(['node_modules', '.git', 'dist', 'shots', 'test-results', 'worktrees', '.firebase', '.light'])

/** Every file and folder of the repository, spelled as it is: GitHub tells capitals from small letters, and a Mac does not. */
const there = new Set<string>()
const walk = (folder: string) => {
  for (const f of readdirSync(new URL(folder || '.', root), { withFileTypes: true })) {
    if (LEFT_OUT.has(f.name)) continue
    there.add(folder + f.name)
    if (f.isDirectory()) walk(`${folder}${f.name}/`)
  }
}
walk('')
const documents = [...there].filter(f => f.endsWith('.md')).sort()

/** The text with its examples blanked out, since a link or a heading in one is only an example. Lines stay where they are. */
const withoutCode = (text: string) =>
  text
    .replace(/^( {0,3})(```+|~~~+)[^\n]*\n[\s\S]*?^ {0,3}\2[^\n]*$/gm, all => all.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, all => all.replace(/[^\n]/g, ' '))
const withoutSpans = (text: string) => text.replace(/(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g, all => ' '.repeat(all.length))

/** The name that GitHub gives to each heading, for the end of a link. A heading that comes twice is `name` and then `name-1`. */
const sectionsOf = (text: string) => {
  const found = new Set<string>(),
    times = new Map<string, number>()
  for (const [, words] of withoutCode(text).matchAll(/^#{1,6} +(.+?)(?: +#+)? *$/gm)) {
    const name = words
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, '')
        .replaceAll(' ', '-'),
      n = times.get(name) ?? 0
    times.set(name, n + 1)
    found.add(n ? `${name}-${n}` : name)
  }
  for (const [, name] of withoutCode(text).matchAll(/<a (?:id|name)="([^"]+)"/g)) found.add(name)
  return found
}

/** What each link of a document points at, with the line it is on. */
const linksOf = (text: string) => {
  const plain = withoutSpans(withoutCode(text)),
    lineAt = (i: number) => plain.slice(0, i).split('\n').length,
    found: { to: string; line: number }[] = []
  for (const how of [
    /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, // [words](file.md#section "title")
    /^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/gm, // [words]: file.md
    /\b(?:href|src)="([^"]+)"/g,
  ])
    for (const m of plain.matchAll(how)) found.push({ to: m[1], line: lineAt(m.index) })
  return found
}

/** What is wrong with the links of a document that lies at `from`. */
const broken = (from: string, text: string) =>
  linksOf(text).flatMap(({ to, line }) => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(to)) return [] // elsewhere on the web
    const [path, section] = to.split('#').map(decodeURIComponent),
      file = path
        ? posix.normalize(path[0] === '/' ? path.slice(1) : posix.join(posix.dirname(from), path)).replace(/\/$/, '')
        : from,
      say = (why: string) => [`${from}:${line} links to ${to}: ${why}`]
    if (file !== from && file !== '.' && !there.has(file)) return say(`there is no ${file}`)
    if (!section || (file !== from && !file.endsWith('.md'))) return []
    return sectionsOf(file === from ? text : read(file)).has(section) ? [] : say(`${file} has no such heading`)
  })

test('every link between the documents leads to a file and a heading that are there', () => {
  assert.ok(documents.includes('docs/how-it-works.md') && documents.includes('.github/pull_request_template.md'))
  assert.deepEqual(
    documents.flatMap(f => broken(f, read(f))),
    [],
  )
})

test('a document that is named without a link is there too', () => {
  const lost = [...there]
    .filter(f => /\.md$|^(src|scripts|blender|relay|discord|audio|accounts)\/.*\.(ts|mjs|py)$/.test(f))
    .flatMap(f =>
      [...read(f).matchAll(/(?<![\w/.-])docs\/[\w./-]+\.md\b/g)]
        .map(m => m[0])
        // The file that the reader is about to write.
        .filter(name => !name.includes('/your-') && !there.has(name))
        .map(name => `${f} names ${name}`),
    )
  assert.deepEqual(lost, [])
})

test('the list of features names every file in docs/features', () => {
  const listed = new Set(linksOf(read('docs/how-it-works.md')).map(l => l.to))
  assert.deepEqual(
    documents.filter(f => f.startsWith('docs/features/') && !listed.has(f.slice('docs/'.length))),
    [],
    'Give each a line in docs/how-it-works.md, or nobody finds it',
  )
})

test('a link that leads nowhere is found, and an example of one is not', () => {
  const text = [
    '# One [two](AGENTS.md) & `three`',
    '## Same',
    '## Same',
    '[a](#one-two--three) [b](#same-1) [c](../README.md) [d](https://example.org/x.md#y) [e](places/)',
    '`[f](gone.md)`',
    '```',
    '[g](gone.md)',
    '## Shown',
    '```',
  ].join('\n')
  assert.deepEqual(broken('docs/test.md', text.replace('AGENTS', '../AGENTS')), [])
  const wrong = (link: string) => broken('docs/test.md', `${text.replace('AGENTS', '../AGENTS')}\n${link}`).join()
  assert.match(wrong('[h](gone.md)'), /^docs\/test\.md:10 links to gone\.md: there is no docs\/gone\.md$/)
  assert.match(wrong('[h](../readme.md)'), /there is no readme\.md/, 'capitals count')
  assert.match(wrong('[h](#same-2)'), /no such heading/)
  assert.match(wrong('[h](#shown)'), /no such heading/)
  assert.match(wrong('[h](../AGENTS.md#nothing-like-this)'), /AGENTS\.md has no such heading/)
  assert.match(wrong('[h]: gone.md'), /there is no docs\/gone\.md/)
  assert.match(wrong('<img src="gone.jpg">'), /there is no docs\/gone\.jpg/)
})
