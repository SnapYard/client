import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { VERSION } from '../src/net/messages.ts'
import { type Known, known, LIST, MESSAGES, raise, read, type Recorded, versionIn, wrong } from './version-list.ts'

test('VERSION can be read from the source', () => {
  assert.equal(versionIn(readFileSync(MESSAGES, 'utf8')), VERSION)
})
// Whether it has been raised is not asked here: that is for whoever publishes, and a pull request may leave it as it is.
test('--check says what is wrong, if anything is, and writes nothing', () => {
  const files = () => [MESSAGES, LIST].map(f => readFileSync(f, 'utf8')),
    before = files(),
    why = wrong(known(), VERSION, read(before[1])),
    script = fileURLToPath(new URL('../scripts/raise-version.ts', import.meta.url)),
    { status, stderr } = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' })
  assert.equal(status, why ? 1 : 0, stderr)
  assert.ok(stderr.includes(why))
  assert.deepEqual(files(), before)
})
test('publishing asks --check after the packages are there and before anything is built', () => {
  const site = readFileSync(new URL('../relay/aws/site.ts', import.meta.url), 'utf8'),
    at = [
      "run('npm', ['ci'",
      "run(process.execPath, ['scripts/raise-version.ts', '--check'])",
      "['tsc'",
      "['vite', 'build'",
    ].map(s => site.indexOf(s))
  assert.ok(!at.includes(-1), 'each step is there')
  assert.deepEqual(
    at,
    at.toSorted((a, b) => a - b),
  )
})

const source = (v: number) => `/** Told. */\nexport const VERSION = ${v}\nexport const WORKS_RULES = 2\n`,
  base: Known = { pieces: ['a', 'c'], colors: ['000 Red'], emotes: ['wave'], foes: ['000 grunt'], fields: ['id'] },
  at = (k: Known, v: number) => read(raise(k, source(v), { ...k, version: v, mark: '' } as Recorded).list)!,
  more = (id: string, k = base): Known => ({ ...k, pieces: [...k.pieces, id].sort() })

test('a piece without a raise is refused, and one command puts it right, once', () => {
  const old = at(base, 19),
    now = more('b')
  assert.equal(wrong(base, old.version, old), '')
  assert.match(wrong(now, old.version, old), /npm run raise[^]*pieces: b is new/)
  const to = raise(now, source(old.version), old)
  assert.equal(to.version, old.version + 1)
  assert.equal(versionIn(to.source), to.version)
  assert.ok(to.source.includes('WORKS_RULES = 2'), 'and nothing else in the file changes')
  assert.equal(wrong(now, to.version, read(to.list)), '')
  assert.deepEqual(raise(now, to.source, read(to.list)), to, 'a second run changes nothing')
  assert.match(wrong(base, to.version, read(to.list)), /pieces: b is gone/)
})
test('a VERSION raised by hand is kept, and the list must follow it', () => {
  const old = at(base, 19),
    v = old.version + 1
  assert.match(wrong(base, v, old), /belongs to/)
  for (const now of [base, more('b')]) assert.equal(raise(now, source(v), old).version, v)
})
test('two branches that each raised it do not pass as one', () => {
  const old = at(base, 19),
    [one, two] = ['b', 'd'].map(id => read(raise(more(id), source(old.version), old).list)!),
    both = more('d', more('b')),
    v = one.version
  assert.equal(two.version, v)
  assert.notEqual(one.mark, two.mark, 'Git stops at this line')
  // Whichever side is kept there, with the pieces of both.
  for (const mark of [one.mark, two.mark]) {
    const merged = { ...both, version: v, mark }
    assert.match(wrong(both, v, merged), /merged into one/)
    assert.equal(raise(both, source(v), merged).version, v + 1)
  }
  assert.equal(raise(both, source(v), read('<<<<<<< HEAD')).version, v + 1, 'nor with the conflict still in the file')
})
