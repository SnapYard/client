// The game's own store of kept files (src/kept-store.ts), in a real browser: what a visit leaves in it, that the next visit asks
// nobody for those files, that what the build no longer names is deleted, and that the game starts and plays where a browser
// has no such store or the store does not do its part.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { begin, isReady, open, wait } from './help.mjs'

const NAME = 'snapyard-kept-1',
  OLDER = 'snapyard-kept-0'
/** Every kept file that the build published, by its address from the page: `kept/parts/brick-2x4.3f9a1c2b0d.glb`. */
const published = (dir = new URL('../../dist/kept/', import.meta.url), under = 'kept/') =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? published(new URL(`${e.name}/`, dir), `${under}${e.name}/`) : [`${under}${e.name}`],
  )
const tell =
  log =>
  (ok, what, s = '') =>
    log(ok ? 'ok' : 'WRONG', what, typeof s === 'string' ? s : JSON.stringify(s))
/** Whatever a page asks the network for under kept/, from now on. */
function listen(page) {
  const asked = []
  page.on('request', request => {
    const at = new URL(request.url()).pathname
    if (at.startsWith('/kept/')) asked.push({ file: at.slice(1), request })
  })
  return asked
}
/** How many of them were asked for in the way that leaves no copy in the browser's own cache. */
const uncached = async asked =>
  (await Promise.all(asked.map(a => a.request.allHeaders()))).filter(
    h => h.pragma === 'no-cache' && h['cache-control'] === 'no-cache',
  ).length
/** The stores that a page has, and the files in the game's own. */
const stored = page =>
  page.evaluate(async name => {
    const names = await caches.keys(),
      keys = names.includes(name) ? await (await caches.open(name)).keys() : []
    return { names, files: keys.map(k => new URL(k.url).pathname.slice(1)) }
  }, NAME)
/**
 * Waits until every file that was asked for is in the store, and nothing more has been asked for a second. Files go in behind
 * the game's back once they have been read, and a destination's pack is asked for some time after the start.
 */
async function settled(page, asked) {
  for (let quiet = 0, before = -1, n = 0; quiet < 4 && n < 80; n++) {
    await page.waitForTimeout(250)
    const have = (await stored(page)).files
    quiet = asked.length === before && asked.every(a => have.includes(a.file)) ? quiet + 1 : 0
    before = asked.length
  }
}
/** Starts playing and walks a little. */
async function plays(page) {
  await begin(page)
  await wait(400)
  const from = await page.evaluate(() => game.sim.character.pos.toArray())
  await page.keyboard.down('KeyW')
  await wait(900)
  await page.keyboard.up('KeyW')
  return page.evaluate(
    ([x, , z]) => ({
      playing: game.playing,
      walked: +Math.hypot(game.sim.character.pos.x - x, game.sim.character.pos.z - z).toFixed(2),
      pieces: game.arrivals.assets.parts.size,
      sky: game.arrivals.assets.sky.image.width,
    }),
    from,
  )
}
const well = play => play.playing && play.walked > 0.3 && play.pieces > 250 && play.sky > 0

/** A first visit fills the store, a second asks nobody for what is in it, and what the build no longer names is deleted at the next start. */
export async function keptStore({ page, log }) {
  const say = tell(log),
    current = new Set(published()),
    asked = listen(page)
  let from = performance.now()
  await open(page)
  const first = Math.round(performance.now() - from)
  await settled(page, asked)
  const left = (await stored(page)).files,
    files = [...new Set(asked.map(a => a.file))]
  say(
    left.length > 250 && left.length === files.length && files.every(f => left.includes(f)),
    `a first visit asked for ${asked.length} kept files and left ${left.length} in the store`,
    files.filter(f => !left.includes(f)).slice(0, 4),
  )
  say(
    left.every(f => current.has(f)),
    'each under the name that this build published it with',
    left.filter(f => !current.has(f)).slice(0, 4),
  )
  // Models are published squeezed: that is how they travel. The store has them unsqueezed, as they lie in public/assets.
  const MB = bytes => (bytes / 1e6).toFixed(1),
    sizes = await Promise.all(asked.map(async a => (await a.request.sizes()).responseBodySize)),
    pulled = sizes.reduce((sum, n) => sum + n, 0),
    // Each as it lies in public/assets, where its name has no mark.
    lying = file =>
      new URL(`../../public/assets/${file.slice(5).replace(/\.[0-9a-f]{10}(?=\.[^.]+$)/, '')}`, import.meta.url),
    whole = asked.reduce((sum, a) => sum + statSync(lying(a.file)).size, 0),
    models = asked.filter(a => a.file.endsWith('.glb')),
    squeezed = models.filter(a => {
      const [x, y] = readFileSync(new URL(`../../dist/${a.file}`, import.meta.url))
      return x === 0x1f && y === 0x8b
    }),
    holds = await page.evaluate(async name => {
      const store = await caches.open(name)
      let bytes = 0,
        squeezed = 0
      for (const key of await store.keys()) {
        const file = await (await store.match(key)).blob(),
          [x, y] = new Uint8Array(await file.slice(0, 2).arrayBuffer())
        bytes += file.size
        if (x === 0x1f && y === 0x8b) squeezed++
      }
      return { bytes, squeezed }
    }, NAME)
  say(
    models.length > 250 && squeezed.length === models.length,
    `${squeezed.length} of the ${models.length} models that it asked for are published squeezed`,
  )
  say(
    pulled > 10e6 && pulled < whole * 0.75,
    `the first visit pulled ${MB(pulled)} MB for files that are ${MB(whole)} MB`,
    { pulled, whole },
  )
  say(
    holds.bytes === whole && holds.squeezed === 0,
    `and the store holds them unsqueezed, ${MB(holds.bytes)} MB, so that the next visit has nothing to unsqueeze`,
    holds,
  )
  const room = await page.evaluate(() => navigator.storage.estimate())
  log(
    'note',
    `by the browser's count they take ${MB(room.usage)} MB of the ${(room.quota / 1e9).toFixed(1)} GB that it allows`,
  )
  const kept = await uncached(asked)
  say(kept === asked.length, `${kept} of them were asked for so that the browser keeps no second copy of its own`)

  asked.length = 0
  from = performance.now()
  await page.reload()
  await isReady(page)
  const second = Math.round(performance.now() - from)
  await settled(page, asked)
  const timed = await page.evaluate(
      () => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname.startsWith('/kept/')).length,
    ),
    again = asked.filter(a => left.includes(a.file))
  say(
    again.length === 0 && timed === asked.length,
    `a second visit asked the network for ${again.length} of those ${left.length}, and for ${asked.length} kept files in all`,
    asked.slice(0, 4).map(a => a.file),
  )
  log('note', `the menu was ready after ${first} ms the first time and ${second} ms the second`)
  const play = await plays(page)
  say(well(play), 'and the game plays with what the store had', play)

  // What an earlier version of the game left: a piece as it was, a file that is no more, and a store of an older name.
  const stale = ['kept/parts/brick-2x4.0000000000.glb', 'kept/gone.1234567890.light']
  await page.evaluate(
    async ([name, older, stale]) => {
      const store = await caches.open(name)
      for (const file of stale) await store.put(new URL(file, location.href).href, new Response('as it was'))
      await (await caches.open(older)).put(new URL('kept/figure.glb', location.href).href, new Response('older still'))
    },
    [NAME, OLDER, stale],
  )
  const laid = await stored(page)
  say(
    stale.every(f => laid.files.includes(f)) && laid.names.includes(OLDER),
    `by hand, two files that this build does not name and a store of an older name: ${laid.files.length} files`,
  )
  asked.length = 0
  await page.reload()
  await isReady(page)
  await settled(page, asked)
  const cleared = await stored(page)
  say(
    !stale.some(f => cleared.files.includes(f)) && !cleared.names.includes(OLDER),
    'at the next start they are gone',
    cleared.names,
  )
  say(
    cleared.files.every(f => current.has(f)) && laid.files.every(f => stale.includes(f) || cleared.files.includes(f)),
    `and the ${cleared.files.length} that it names are still there`,
  )
  say(!asked.some(a => left.includes(a.file)), 'with none of them fetched again', { asked: asked.length })
}

/** A visit by somebody whose browser was changed before the page started. What the network was asked, and how it played. */
async function visit(page, change, arg) {
  const asked = listen(page),
    wrong = []
  page.on('pageerror', e => wrong.push(e.message))
  page.on('console', m => m.type() === 'error' && wrong.push(m.text().slice(0, 200)))
  await page.addInitScript(change, arg)
  const from = performance.now()
  await open(page)
  const took = Math.round(performance.now() - from),
    play = await plays(page)
  return { asked, wrong, took, play, kept: await uncached(asked) }
}
/** The same in a browser of its own, which is closed again. */
async function stranger(page, change, arg) {
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1440, height: 810 } })
  try {
    const p = await context.newPage(),
      seen = await visit(p, change, arg)
    return { ...seen, left: await stored(p).catch(() => null) }
  } finally {
    await context.close()
  }
}

/** Where a browser has no store for the game, or will not open it, the game starts and plays, and the browser's own cache keeps the files. */
export async function keptStoreGone({ page, log }) {
  const say = tell(log)
  // A page that did not come safely has no stores at all.
  const none = await visit(page, () => Object.defineProperty(window, 'caches', { value: undefined }))
  say(await page.evaluate(() => typeof caches === 'undefined'), 'a page without stores')
  say(well(none.play) && !none.wrong.length, `starts in ${none.took} ms and plays`, [none.play, none.wrong])
  say(
    none.asked.length > 250 && none.kept === 0,
    `its ${none.asked.length} kept files came the ordinary way, for the browser's own cache to keep`,
    { kept: none.kept },
  )
  await page.close()
  // Some private windows have them and refuse to open one.
  const shut = await stranger(page, () => {
    CacheStorage.prototype.open = () => Promise.reject(new DOMException('The operation is insecure.', 'SecurityError'))
  })
  say(well(shut.play) && !shut.wrong.length, `a page whose store will not open starts in ${shut.took} ms and plays`, [
    shut.play,
    shut.wrong,
  ])
  say(
    shut.asked.length > 250 && shut.kept === 0 && shut.left?.names.length === 0,
    `its ${shut.asked.length} kept files came the ordinary way as well`,
    { kept: shut.kept, left: shut.left?.names },
  )
}

/** A store that opens and then does not do its part: the game starts and plays all the same. */
export async function keptStoreFails({ page, log }) {
  const say = tell(log)
  await page.close()
  // It never opens. The game waits two seconds for it, once.
  const never = await stranger(page, () => {
    CacheStorage.prototype.open = () => new Promise(() => {})
  })
  say(
    well(never.play) && !never.wrong.length,
    `a store that never opens: the game starts in ${never.took} ms and plays`,
    [never.play, never.wrong],
  )
  say(never.asked.length > 250 && never.kept === 0, 'and every file came the ordinary way', { kept: never.kept })
  // There is no room in it, though the browser says that there is.
  const cramped = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1440, height: 810 } })
  try {
    const p = await cramped.newPage(),
      full = await visit(p, () => {
        Cache.prototype.put = () => Promise.reject(new DOMException('No room', 'QuotaExceededError'))
      }),
      left = await stored(p)
    say(well(full.play) && !full.wrong.length, `a store without room: the game starts in ${full.took} ms and plays`, [
      full.play,
      full.wrong,
    ])
    say(
      left.files.length === 0 && full.asked.length > 250,
      `nothing is in it, and all ${full.asked.length} files came, ${full.kept} of them before the first was refused`,
    )
    // The page remembers it, so that the visits after do not fetch every file with nobody keeping it.
    const noted = Number(await p.evaluate(() => localStorage.getItem('snapyard-kept-full')))
    say(Math.abs(Date.now() - noted) < 60_000, 'the page has noted when that was', { noted })
    full.asked.length = 0
    await p.reload()
    await isReady(p)
    const play = await plays(p),
      vain = await uncached(full.asked)
    say(
      well(play) && !full.wrong.length && full.asked.length > 250 && vain === 0,
      `at the next visit the game plays, and all ${full.asked.length} files come the ordinary way, for the browser's own cache to keep`,
      { play, vain, wrong: full.wrong },
    )
  } finally {
    await cramped.close()
  }
  // What is in it cannot be read: after a first visit every entry is spoiled where it lies, and claims the right length.
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1440, height: 810 } })
  try {
    const p = await context.newPage(),
      asked = listen(p),
      wrong = []
    p.on('pageerror', e => wrong.push(e.message))
    await open(p)
    await settled(p, asked)
    const spoiled = await p.evaluate(async name => {
      const store = await caches.open(name),
        keys = await store.keys()
      for (const k of keys) await store.put(k, new Response('rubbish', { headers: { 'X-Bytes': '7' } }))
      return keys.map(k => new URL(k.url).pathname.slice(1))
    }, NAME)
    asked.length = 0
    const from = performance.now()
    await p.reload()
    await isReady(p)
    const took = Math.round(performance.now() - from),
      play = await plays(p)
    await settled(p, asked)
    say(well(play) && !wrong.length, `a store full of rubbish: the game starts in ${took} ms and plays`, [play, wrong])
    // A destination's pack may be asked for only on this visit, some seconds in: that is not one of the spoiled files.
    const again = asked.filter(a => spoiled.includes(a.file)),
      files = new Set(again.map(a => a.file)),
      whole = await p.evaluate(
        async ([name, spoiled]) => {
          const store = await caches.open(name)
          let n = 0
          for (const k of await store.keys())
            if (spoiled.includes(new URL(k.url).pathname.slice(1)))
              if ((await (await store.match(k)).arrayBuffer()).byteLength > 7) n++
          return n
        },
        [NAME, spoiled],
      )
    say(
      again.length === spoiled.length && files.size === spoiled.length && whole === spoiled.length,
      `each of its ${spoiled.length} files was fetched once in its place, and ${whole} are whole in the store again`,
      { asked: asked.length },
    )
  } finally {
    await context.close()
  }
}

export const SCENES = { keptStore, keptStoreFails, keptStoreGone }
for (const scene of Object.values(SCENES)) scene.startsItself = true
