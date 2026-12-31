// The built site carries the terms of every library in it, also of those that three.js brings along inside itself.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { licenses } from '../licenses.ts'

const root = fileURLToPath(new URL('..', import.meta.url)),
  inside = (file: string) => join(root, 'node_modules/three/examples/jsm/libs', file)
/** What the build writes in the list when these modules are in it, and this code comes of them. */
function written(ids: string[], code = '') {
  let source = ''
  const context = { getModuleIds: () => ids, emitFile: (f: { source: string }) => (source = f.source) }
  ;(licenses().generateBundle as unknown as (this: typeof context, _: null, bundle: object) => void).call(
    context,
    null,
    { 'game.js': { type: 'chunk', code } },
  )
  return source
}

test('every library that the game takes from inside three.js is in the list, with its copyright and its terms', () => {
  const files = (readdirSync(join(root, 'src'), { recursive: true }) as string[]).filter(f => f.endsWith('.ts')),
    used = files.flatMap(f =>
      [
        ...readFileSync(join(root, 'src', f), 'utf8').matchAll(/three\/(?:addons|examples\/jsm)\/libs\/([\w./-]+)/g),
      ].map(m => m[1]),
    )
  assert.ok(used.includes('fflate.module.js') && used.includes('meshopt_decoder.module.js'))
  const said = written(used.map(inside))
  for (const name of ['fflate', 'meshoptimizer', 'three']) {
    const at = join(root, 'node_modules', name),
      terms = readFileSync(
        join(
          at,
          readdirSync(at).find(f => /^licen[cs]e/i.test(f))!,
        ),
        'utf8',
      )
    assert.ok(said.includes(`\n${name} `), name)
    assert.ok(said.includes(terms.replaceAll('\r\n', '\n').trim()), `the terms of ${name}`)
  }
  assert.match(said, /Copyright \(c\) [\d-]+ Arseny Kapoulkine/)
  assert.match(said, /Copyright \(c\) [\d-]+ Arjun Barrett/)
})
test('the build stops at one whose terms are not here', () => {
  assert.throws(() => written([inside('somebodys.module.js')]), /somebodys is inside three\.js, and its own terms/)
})
/** Builds a page that does no more than this with three.js, as the game is built. */
const page = (code: string) =>
  build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    build: { write: false, target: 'es2022', rolldownOptions: { input: 'a page' } },
    plugins: [
      licenses(),
      {
        name: 'a page',
        resolveId: id => (id === 'a page' ? join(root, 'src/a-page.js') : null),
        load: id => (id.endsWith('/src/a-page.js') ? code : null),
      },
    ],
  })
test('the build stops at the earcut in the main file of three.js, which no path tells of, and only when it is used', async () => {
  await page("import { BoxGeometry } from 'three'\nconsole.log(new BoxGeometry())")
  for (const shape of ['ShapeGeometry', 'ExtrudeGeometry'])
    await assert.rejects(
      page(`import { ${shape} } from 'three'\nconsole.log(new ${shape}())`),
      /earcut is inside three\.js .*, and its own terms are not installed/,
      shape,
    )
})
test('with the terms of earcut installed, the list carries them, and only when its code is in the build', () => {
  const home = mkdtempSync(join(tmpdir(), 'snapyard-licenses-'))
  try {
    for (const name of ['three', 'earcut']) {
      mkdirSync(join(home, 'node_modules', name), { recursive: true })
      writeFileSync(join(home, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '1.0.0' }))
      writeFileSync(join(home, 'node_modules', name, 'LICENSE'), `The terms of ${name}`)
    }
    const main = [join(home, 'node_modules/three/build/three.core.js')]
    assert.match(written(main, 'a&16711935,a&252645135,a&858993459,a&1431655765'), /The terms of earcut/)
    assert.match(written(main, 'a&0x00FF00FF,a&0x0F0F0F0F,a&0x33333333,a&0x55555555'), /The terms of earcut/)
    assert.doesNotMatch(written(main, 'a&16711935'), /The terms of earcut/)
  } finally {
    rmSync(home, { recursive: true })
  }
})
