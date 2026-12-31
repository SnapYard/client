// The relay's status page, opened in a browser with just enough in it: what it draws from the relay's numbers, and how it asks for them.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { ENDED } from '../relay/counts.ts'
import { joined } from '../relay/dashboard/joined.ts'
import { DAY, MINUTE } from '../relay/history.ts'
import { DEFAULTS } from '../relay/options.ts'
import { REFUSED } from '../relay/refusals.ts'
import { Rooms } from '../relay/rooms.ts'
import { Status } from '../relay/status.ts'
import { type Thing, watching } from './watching.ts'

const AT = Date.UTC(2027, 0, 12, 15, 37, 12),
  NOW = Math.floor(AT / 60_000)
/** What a relay says of itself, with everything that differs from one computer to another made the same. */
function numbers(some: object = {}, minutes: [at: number, players: number][] = [[NOW, 3]]) {
  const s = new Status({ rooms: new Rooms(DEFAULTS), callers: () => 0, connections: 100, reports: null, history: '' }),
    said = s.read()
  void s.stop()
  const row = (names: readonly string[], of: Record<string, number>) => names.map(n => of[n] ?? 0)
  return {
    ...said,
    at: AT,
    history: {
      ...said.history,
      minutes: minutes.map(([at, players]) => row(MINUTE, { at, players, worlds: 1, out: 6000 })),
      days: [row(DAY, { at: Math.floor(NOW / 1440), players: 9, out: 5e9, peak: 6e6 })],
    },
    ...some,
  }
}
const limit = (name: string, used: number, most: number, each = false) => ({ name, used, most, each })
const texts = (t: Thing, tag: string) => t.all(k => k.tag === tag).map(k => k.textContent)

test('it shows what the relay says, and says in words when a limit is near', async () => {
  const quiet = [limit('traffic', 6e9, 60e9), limit('worlds', 2, 200)],
    now = { ...numbers().now, hosts: 2, guests: 3, away: 1, worlds: 2, listed: 1, spread: [0, 1, 0, 1, 0] },
    w = await watching(numbers({ limits: quiet, now }), AT)
  assert.equal(w.$('main').hidden, false)
  assert.equal(w.$('fresh').textContent, 'Up to date at 3:37:12 PM')
  assert.equal(w.$('alarm').textContent, 'All is well. Closest to its limit is “Traffic sent today”, at 10%.')
  assert.match(w.$('glance').textContent, /Players online52 hosts, 3 guests, 1 cut off and expected back/)
  assert.match(w.$('glance').textContent, /Sent today6 GB10% of 60 GB/)
  assert.deepEqual(texts(w.$('details'), 'h3'), [
    'Limits',
    'The relay and its server',
    'Calls refused',
    'Connections ended by the relay',
    'Players in each world',
  ])
  await w.later(
    5000,
    numbers({ limits: [limit('traffic', 50e9, 60e9), limit('worlds', 200, 200), limit('lines', 24, 24, true)] }),
  )
  assert.deepEqual(texts(w.$('alarm'), 'p'), [
    'Near a limit. Traffic sent today: 50 GB of 60 GB, which is 83%.',
    'At the limit. Worlds open: 200 of 200. Nobody can open another world.',
    'At the limit for one address, not for the relay. Most connections from one address: 24 of 24.',
  ])
})
test('every limit, and every reason that the relay counts, has a name on the page', async () => {
  const all = (names: readonly string[]) => names.map(why => ({ why, hour: 1, all: 1 })),
    s = numbers({ refused: all(REFUSED), ended: all(ENDED) }),
    w = await watching(s, AT),
    said = new Set(texts(w.$('details'), 'th'))
  for (const name of [...REFUSED, ...ENDED, ...s.limits.map(l => l.name)])
    assert.ok(!said.has(name), `${name}: give it a name in relay/refusals.ts or relay/dashboard/names.mjs`)
  assert.ok(said.has('Not from the game’s own pages') && said.has('Traffic of the busiest address today'))
})
test('a chart reads out the value that somebody points at or steps to, and shows where the relay was not running', async () => {
  const w = await watching(
      numbers({}, [
        [NOW - 30, 7],
        [NOW, 3],
      ]),
      AT,
    ),
    players = w.chart('Players online'),
    tip = w.$('tip')
  assert.match(
    players.attributes.get('aria-label')!,
    /^Players online\. Highest: 7\. The arrow keys read out each value\.$/,
  )
  players.happen('keydown', { key: 'ArrowLeft' })
  assert.equal(tip.textContent, '3 playersTue 03:30 PM to 03:40 PM')
  players.happen('keydown', { key: 'ArrowLeft' })
  assert.equal(players.attributes.get('aria-label'), 'Players online. Tue 03:20 PM to 03:30 PM: Not running')
  players.happen('blur')
  assert.ok(tip.hidden)
  // Two pieces, with nothing drawn in between.
  assert.equal(players.all(k => k.attributes.get('class') === 'line').length, 2)
  const day = w.chart('Traffic sent in the day')
  day.happen('pointermove', { clientX: 100 + 700, clientY: 300 })
  assert.equal(tip.textContent, '5 GBBusiest minute: 100 kB/sJan 12')
  assert.equal(day.all(k => k.className === '' && k.attributes.get('class') === 'bar').length, 0, 'its one bar is lit')
  w.$('table').open = true
  w.$('table').happen('toggle')
  assert.equal(texts(w.$('tables'), 'tr').length, 1 + 48 + 1 + 1)
  assert.equal(texts(w.$('tables'), 'tr')[1], 'Tue 03:00 PM to 04:00 PM71100 bytes/s0 bytes/s0')
})
test('it asks only for what is new, not while nobody looks, and says when there is no answer', async () => {
  const w = await watching(
    numbers({}, [
      [NOW - 2, 1],
      [NOW - 1, 1],
      [NOW, 1],
    ]),
    AT,
  )
  assert.deepEqual([w.asked, w.timers.map(t => t.every)], [['/status.json'], [5000]])
  await w.later(5000, new Error('no line'))
  // The last minute again, because it grows if the relay started afresh in it.
  assert.equal(w.asked[1], `/status.json?since=${NOW - 1}`)
  assert.equal(w.$('fresh').textContent, 'No answer from the relay. The last was at 3:37:12 PM. Trying again.')
  assert.equal(w.document.body.className, 'stale')
  await w.later(5000, 404)
  assert.match(w.$('fresh').textContent, /no longer shows this to your address/)
  w.document.hidden = true
  await w.later(60_000, numbers({ at: AT + 70_000 }, [[NOW + 1, 8]]))
  assert.equal(w.asked.length, 3)
  w.document.hidden = false
  await w.back()
  assert.deepEqual([w.asked.length, w.document.body.className], [4, ''])
  assert.match(w.chart('Players online').attributes.get('aria-label')!, /Highest: 8\./)
})
test('its files become one script, each with names of its own', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'page-'))
  t.after(() => rm(dir, { recursive: true }))
  const make = async (files: Record<string, string>) => {
    for (const [name, text] of Object.entries(files)) await writeFile(join(dir, name), text)
    return joined(pathToFileURL(join(dir, 'first.mjs')))
  }
  const script = await make({
    'first.mjs': `import {\n  twice,\n} from './a.mjs'\nimport { said, tell } from './b.mjs'\nconst own = 'first'\ntell(own + twice(2))\nout.push(...said)\n`,
    'a.mjs': `import { tell } from './b.mjs'\nconst own = 2\ntell('a')\nexport const twice = n => n * own\n`,
    'b.mjs': `const own = []\nexport const said = own\nexport function tell(x) {\n  own.push(x)\n}\n`,
  })
  const out: string[] = []
  new Function('out', script)(out)
  assert.deepEqual(out, ['a', 'first4'], 'a file that two others import is there once')
  await assert.rejects(make({ 'b.mjs': `import { twice } from './a.mjs'\n` }), /imports itself/)
  for (const odd of [
    `import x from './a.mjs'\n`,
    `import * as x from './a.mjs'\n`,
    'export default 1\n',
    'export { x }\n',
  ])
    await assert.rejects(make({ 'b.mjs': odd }), /b\.mjs has an import or export/, odd)
})
