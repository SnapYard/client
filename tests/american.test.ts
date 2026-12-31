import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { british, READ, strings } from './american-words.ts'

const root = new URL('../', import.meta.url)

test('code, data and documents are in American English', () => {
  // What git has or would take, so that a build or a picture folder is not read.
  const { stdout, status } = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(status, 0, 'this check needs the files that git knows')
  const wrong: string[] = []
  for (const file of new Set(stdout.split('\n').filter(Boolean))) {
    if (!existsSync(new URL(file, root))) continue
    for (const { word, use } of british(file, file)) wrong.push(`${file}: the name says ${word}: write ${use}`)
    if (!READ.test(file)) continue
    const text = readFileSync(new URL(file, root), 'utf8')
    for (const { at, word, use } of british(file, text))
      wrong.push(`${file}:${text.slice(0, at).split('\n').length}: ${word}: write ${use}`)
  }
  assert.deepEqual(
    wrong,
    [],
    'Snapyard is written in American English. If one of these has to stay, say why in tests/american-words.ts',
  )
})

test('the check sees a word inside a name, and leaves what only looks like one', () => {
  const words = (text: string, file = 'src/a.ts') => british(file, text).map(f => `${f.word} ${f.use}`)
  assert.deepEqual(words('uColour COLOURS isColour harbour-face Centre'), [
    'uColour'.slice(1) + ' Color',
    'COLOURS COLORS',
    'Colour Color',
    'harbour harbor',
    'Centre Center',
  ])
  assert.deepEqual(words('greyhound parameter promise exercise queue disc color mould-bed-4x4'), [])
  assert.deepEqual(words("a = 'Large grey stone'  # a grey one", 'audio/a.py'), ['grey gray'])
  assert.equal(strings(`x = 'a' # 'b'\ny = "c"`).length, 2)
})
