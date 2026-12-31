// Files that a browser may keep: each is published under a name that says what is in it. Here: the names, the marks, which
// of them a build squeezes, that the game asks for every such file through `asset()`, and that publishing labels the very
// folder they are in.
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { marks, publish, squeezed } from '../keeping.ts'
import { KEPT as GUARD, labels } from '../relay/aws/guard.ts'
import { isSqueezed, KEPT, keptName, plain, SQUEEZED, squeezes } from '../src/kept.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
/** Every .ts file under a folder of the project. */
function sources(dir: string): string[] {
  return readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? sources(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : [],
  )
}

test('a kept file has its mark before its ending, wherever it lies', () => {
  assert.equal(keptName('parts/brick-2x4.glb', '3f9a1c2b0d'), 'parts/brick-2x4.3f9a1c2b0d.glb')
  assert.equal(keptName('forge-map-half.light', 'aaaaaaaaaa'), 'forge-map-half.aaaaaaaaaa.light')
  assert.equal(keptName('sounds/a.b.m4a', '0123456789'), 'sounds/a.b.0123456789.m4a')
  assert.equal(keptName('sounds/noending', '0123456789'), 'sounds/noending.0123456789')
  assert.equal(keptName('a.dir/file.glb', '0123456789'), 'a.dir/file.0123456789.glb')
})

test('a mark says what is in a file and nothing else, and what pages name outright has none', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kept-'))
  try {
    mkdirSync(join(dir, 'parts'))
    mkdirSync(join(dir, 'ui'))
    writeFileSync(join(dir, 'parts/a.glb'), 'one')
    writeFileSync(join(dir, 'parts/b.glb'), 'one')
    writeFileSync(join(dir, 'c.light'), 'two')
    writeFileSync(join(dir, 'title.webp'), 'three')
    writeFileSync(join(dir, 'ui/brick.webp'), 'four')
    writeFileSync(join(dir, '.DS_Store'), 'five')
    const first = marks(dir)
    assert.deepEqual(Object.keys(first), ['c.light', 'parts/a.glb', 'parts/b.glb'])
    for (const m of Object.values(first)) assert.match(m, /^[0-9a-f]{10}$/)
    assert.equal(first['parts/a.glb'], first['parts/b.glb'], 'the same contents, the same mark')
    assert.notEqual(first['parts/a.glb'], first['c.light'])
    assert.deepEqual(marks(dir), first, 'and the same again when nothing has changed')
    writeFileSync(join(dir, 'parts/a.glb'), 'one more')
    const second = marks(dir)
    assert.notEqual(second['parts/a.glb'], first['parts/a.glb'], 'a changed file is a new file')
    assert.equal(second['parts/b.glb'], first['parts/b.glb'])
    assert.ok(plain('title.webp') && plain('ui/brick.webp') && !plain('parts/a.glb') && !plain('sounds/ui.mp3'))
  } finally {
    rmSync(dir, { recursive: true })
  }
  assert.deepEqual(marks(join(tmpdir(), 'no-such-folder-of-snapyard')), {})
})

test('a build squeezes a model that gets a tenth smaller by it, under the name of what it was, and nothing else', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kept-')),
    assets = join(dir, 'public'),
    out = join(dir, 'out'),
    /** So much that squeezing does nothing for, and the rest that it makes nearly nothing of. */
    mixed = (random: number, bytes = 20_000) =>
      Buffer.concat([randomBytes(bytes * random), Buffer.alloc(bytes * (1 - random))]),
    files: Record<string, Buffer> = {
      'parts/model.glb': Buffer.from(`glTF${'a model, and much the same again. '.repeat(500)}`),
      'parts/dense.glb': mixed(1),
      'parts/nearly.glb': mixed(0.95),
      'parts/enough.glb': mixed(0.85),
      'sounds/song.m4a': Buffer.from('a song, and the same again. '.repeat(500)),
      'forge-map.light': Buffer.from('light, and the same again. '.repeat(500)),
      'sky.hdr': Buffer.from('sky, and the same again. '.repeat(500)),
      'title.webp': Buffer.from('a picture, and the same again. '.repeat(500)),
      'ui/brick.webp': Buffer.from('a picture, and the same again. '.repeat(500)),
    }
  try {
    for (const [path, bytes] of Object.entries(files)) {
      mkdirSync(join(assets, path, '..'), { recursive: true })
      writeFileSync(join(assets, path), bytes)
    }
    const found = marks(assets),
      published = (path: string) => readFileSync(join(out, KEPT, keptName(path, found[path])))
    cpSync(assets, join(out, 'assets'), { recursive: true })
    await publish(found, out)
    // Models that it pays for are squeezed, and unsqueeze to what they were.
    for (const path of ['parts/model.glb', 'parts/enough.glb']) {
      const small = published(path)
      assert.ok(isSqueezed(small) && small.length <= files[path].length * 0.9, path)
      assert.deepEqual(gunzipSync(small), files[path], path)
    }
    assert.ok(published('parts/model.glb').length < files['parts/model.glb'].length / 20)
    // Everything else is published as it is: a model that gets less than a tenth smaller, and whatever is no model.
    for (const path of ['parts/dense.glb', 'parts/nearly.glb', 'sounds/song.m4a', 'forge-map.light', 'sky.hdr'])
      assert.deepEqual(published(path), files[path], path)
    // A mark is of the file as it lay there, whatever squeezing makes of it: it is the same with another tool, or none.
    assert.equal(
      found['parts/model.glb'],
      createHash('sha256').update('squeezed:').update(files['parts/model.glb']).digest('hex').slice(0, 10),
    )
    assert.equal(
      found['sounds/song.m4a'],
      createHash('sha256').update(files['sounds/song.m4a']).digest('hex').slice(0, 10),
    )
    assert.deepEqual(marks(assets), found)
    // They have left `assets`, and what keeps its name is still there, as it was.
    assert.deepEqual(readdirSync(join(out, 'assets')).sort(), ['parts', 'sounds', 'title.webp', 'ui'])
    assert.deepEqual([readdirSync(join(out, 'assets/parts')), readdirSync(join(out, 'assets/sounds'))], [[], []])
    assert.deepEqual(readFileSync(join(out, 'assets/ui/brick.webp')), files['ui/brick.webp'])
    assert.ok(!existsSync(join(out, KEPT, 'ui')) && !existsSync(join(out, KEPT, 'title.webp')))
    // A file that the build did not copy stops it.
    await assert.rejects(
      publish({ 'parts/none.glb': '0123456789' }, out),
      /parts\/none\.glb was not copied into the build/,
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
  // The rule by itself. A song is never squeezed, however much it would save: an <audio> element plays it from its address.
  const much = Buffer.alloc(10_000)
  assert.equal(await squeezed('sounds/song.m4a', much), null)
  assert.equal(await squeezed('forge-map.light', much), null)
  assert.ok(isSqueezed((await squeezed('forge.glb', much))!))
  assert.equal(await squeezed('forge.glb', randomBytes(10_000)), null)
  // A model that itself begins as a squeezed file does is squeezed whatever that saves: the page goes by the beginning.
  const odd = Buffer.concat([Buffer.from([0x1f, 0x8b]), randomBytes(10_000)]),
    small = await squeezed('forge.glb', odd)
  assert.ok(small && small.length > odd.length)
  assert.deepEqual(gunzipSync(small), odd)
})

test('only a type that every reader gets through fetchKept is squeezed', () => {
  assert.deepEqual(SQUEEZED, ['.glb'])
  assert.ok(squeezes('parts/brick-2x4.glb') && squeezes('forge.glb') && !squeezes('glb/forge.light'))
  // What is asked for by its address arrives as it was published. These are the places that do so: the songs, which an
  // <audio> element plays, and the two pictures when a page is refused an address for their bytes. Whoever adds another
  // must see that its type is not squeezed, and never will be.
  const byAddress = sources('src')
    .filter(file => !['src/asset.ts', 'src/kept-store.ts'].includes(file) && /\basset\(/.test(read(file)))
    .sort()
  assert.deepEqual(byAddress, ['src/audio/music.ts', 'src/render/assets.ts'])
  for (const path of ['sounds/menu.m4a', 'plastic.webp', 'water.webp', 'title.webp', 'ui/brick-red.webp'])
    assert.ok(!squeezes(path), path)
})

test('the game asks for a file of public/assets through asset(), and by its address only where the file keeps its name', () => {
  const outright: string[] = []
  for (const file of sources('src')) {
    if (file === 'src/asset.ts' || file === 'src/kept.ts') continue
    for (const [, path] of read(file).matchAll(/BASE_URL\}assets\/([^`'"]*)/g)) {
      if (!plain(path)) outright.push(`${file}: assets/${path}`)
    }
  }
  assert.deepEqual(outright, [], 'these would be asked for under a name that is not published')
  // And what style sheets name is in the folder that keeps its names.
  for (const file of readdirSync(new URL('../src/ui/style', import.meta.url)))
    for (const [, path] of read(`src/ui/style/${file}`).matchAll(/url\(\/assets\/([^)]*)\)/g))
      assert.ok(plain(path), `${file} names assets/${path}`)
})

/** Whether `aws s3 sync` takes a file with these words: everything unless excluded, and the last word that fits decides. */
function taken(path: string, which: string[]) {
  let yes = true
  for (let i = 0; i < which.length; i += 2) {
    const fits = new RegExp(`^${which[i + 1].replace(/[.+^$()|[\]{}]/g, '\\$&').replaceAll('*', '.*')}$`).test(path)
    if (fits) yes = which[i] === '--include'
  }
  return yes
}

test('publishing labels each file once: what is named by its contents for a month, the rest to be asked about', () => {
  assert.equal(GUARD, KEPT, 'the folder that is labeled is the folder that the build fills')
  const MONTH = 'public,max-age=2592000,immutable',
    HOUR = 'public,max-age=3600',
    ASK = 'no-cache',
    wanted: Record<string, string> = {
      'index.html': ASK,
      'contribute.html': ASK,
      'privacy.html': ASK,
      'favicon.ico': ASK,
      'manifest.json': ASK,
      'licenses.txt': ASK,
      'licences.txt': ASK,
      'icon-192.png': ASK,
      'assets/title.webp': ASK,
      'assets/ui/brick-red.webp': ASK,
      'assets/ui/world-island.jpg': ASK,
      'assets/game-CQ36wFgU.js': HOUR,
      'assets/game-CQ36wFgU.css': HOUR,
      'assets/worker-Dk3_x9aa.js': HOUR,
      'assets/hero-island-6hwuV3oo.webp': MONTH,
      'assets/barlow-semi-condensed-latin-500-normal-G0uxJNrM.woff2': MONTH,
      'kept/forge.68cada30fc.glb': MONTH,
      'kept/parts/brick-2x4.3f9a1c2b0d.glb': MONTH,
      'kept/sounds/place.0123456789.wav': MONTH,
      'kept/sky.0123456789.json': MONTH,
    }
  const passes = labels()
  for (const [path, label] of Object.entries(wanted)) {
    const got = passes.filter(([, which]) => taken(path, which)).map(([control]) => control)
    assert.deepEqual(got, [label], path)
  }
  // The pages go up last, when everything that they ask for is there.
  assert.ok(taken('index.html', passes.at(-1)![1]) && !passes.slice(0, -1).some(([, w]) => taken('index.html', w)))
  for (const [, which] of passes) assert.equal(which.length % 2, 0)
  assert.ok(read('relay/aws/deploy.mjs').includes('for (const [control, which] of labels())'))
})
