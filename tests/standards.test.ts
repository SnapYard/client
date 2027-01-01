import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import { test } from 'node:test'

// What the linter cannot see. The rest of the rules are in .oxlintrc.json.
const root = new URL('../', import.meta.url),
  read = (f: string) => readFileSync(new URL(f, root), 'utf8'),
  files = (pattern: string) => globSync(pattern, { cwd: root })

test('nothing is put on the page as HTML, where a name or a message could become code', () => {
  const bad = files('src/**/*.ts').filter(
    f =>
      !f.replaceAll('\\', '/').endsWith('src/ui/dom.ts') &&
      /\b(innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|document\.write)\b/.test(read(f)),
  )
  assert.deepEqual(bad, [], 'use el() for text and svg() for drawings, both in src/ui/dom.ts')
})

test('the linter lets only src/core ask for the files of islands', () => {
  const { overrides } = JSON.parse(read('.oxlintrc.json')) as {
      overrides: { files: string[]; rules: Record<string, unknown> }[]
    },
    /** The last rule for a file is the one that counts, and takes the place of those before it. */
    refused = (file: string) => {
      const rule = overrides
        .filter(o => 'no-restricted-imports' in o.rules && o.files.some(f => matchesGlob(file, f)))
        .at(-1)?.rules['no-restricted-imports'] as [string, { patterns: { regex: string }[] }] | undefined
      return !!rule?.[1].patterns.some(p => new RegExp(p.regex).test('#places'))
    },
    folders = [...new Set(files('src/**/*.ts').map(f => f.replaceAll('\\', '/').split('/').slice(0, -1).join('/')))]
  assert.deepEqual(
    folders.filter(f => !refused(`${f}/x.ts`)),
    folders.filter(f => /^src\/core(\/|$)/.test(f)),
  )
})

test('no style sheet grows past 600 lines', () => {
  const long = files('src/**/*.css').filter(f => read(f).split('\n').length > 600)
  assert.deepEqual(long, [], 'split it by topic, and list the new file in src/ui/style.css')
})

test('no module or style sheet of The Lost Heart grows past 600 lines', () => {
  const all = ['mjs', 'css'].flatMap(end => files(`heart/**/*.${end}`))
  assert.ok(all.length)
  assert.deepEqual(
    all.filter(f => read(f).split('\n').length > 600),
    [],
    'split it by topic, and list a new style sheet in heart/lab.css',
  )
})

test('a module takes the part of the game that it needs, never all of it', () => {
  // These put the game together. Everybody else declares a slice: type Needs = Readonly<Pick<Game, 'sim' | 'stage'>>
  const joins = ['src/main.ts', 'src/game/game.ts', 'src/game/page.ts'],
    bad = files('src/**/*.ts')
      .map(f => f.replaceAll('\\', '/'))
      .filter(f => !joins.includes(f))
      .filter(f => {
        const code = read(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''),
          rest = code.replace(/^import type \{ Game \} from '[./]+game\.ts'$/m, '').replace(/\bPick<\s*Game,/g, '')
        return (
          /['"/]game\.ts['"]/.test(rest) ||
          (rest !== code && /\bGame\b/.test(rest)) ||
          (/^import \{[^}]*\bpage\b[^}]*\} from '[./]+page\.ts'$/m.test(code) && /\bpage\.game\b/.test(code))
        )
      })
  assert.deepEqual(bad, [], 'name what it needs with Pick<Game, ...>: see docs/changing-the-engine.md')
})
