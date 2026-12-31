import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FRAMED, framedAddress, isFramed, outside, pageWith, partyOf, throughDiscord } from '../src/discord/frame.ts'
import { gently } from '../src/discord/gentle.ts'
import { connect } from '../src/discord/link.ts'
import { push } from '../src/discord/mouse.ts'
import { minded } from '../src/discord/safe.ts'

test('only an address with all that Discord puts in it means that we are in its frame', () => {
  assert.equal(FRAMED, false, 'nor is Node')
  assert.ok(isFramed('?frame_id=a&instance_id=i-1-gc-2-3&platform=desktop&channel_id=3'))
  assert.ok(isFramed('?instance_id=i&platform=mobile&frame_id=a'))
  for (const s of ['', '?join=abcdefghjk', '?frame_id=a&platform=desktop', '?frame_id=a&instance_id=i&platform=tv'])
    assert.equal(isFramed(s), false, s)
})
test('everybody with the game open in one place is one party, by a name that fits the relay', () => {
  const a = partyOf('i-1276580072400224306-gc-912952092627435520-912954213460484116'),
    b = partyOf('i-1276580072400224307-gc-912952092627435520-912954213460484116')
  assert.match(a, /^[a-z0-9]{20,40}$/)
  assert.equal(a, partyOf('i-1276580072400224306-gc-912952092627435520-912954213460484116'))
  assert.notEqual(a, b, 'another launch is another party')
  const seen = new Set(Array.from({ length: 5000 }, (_, i) => partyOf(`i-${i}-gc-1-2`)))
  assert.equal(seen.size, 5000)
  assert.ok([...seen].every(id => /^d[0-9a-f]{32}$/.test(id)))
})
test('a page inside the frame finds its party, and keeps what Discord put in the address', () => {
  const first = '?instance_id=i-1-gc-2-3&frame_id=f&platform=desktop&channel_id=3&guild_id=2',
    party = partyOf('i-1-gc-2-3'),
    at = framedAddress(first, null)!
  assert.equal(new URLSearchParams(at.search).get('party'), party)
  assert.equal(at.keep, first.slice(1), 'Discord’s own words, and none of ours')
  // The leader takes everybody to another island: the page loads again with only our words in its address.
  const moved = framedAddress(`?party=${party}&island=desert`, at.keep)!,
    q = new URLSearchParams(moved.search)
  assert.deepEqual(
    ['frame_id', 'instance_id', 'platform', 'channel_id', 'party', 'island'].map(k => q.get(k)),
    ['f', 'i-1-gc-2-3', 'desktop', '3', party, 'desert'],
  )
  assert.equal(moved.keep, at.keep)
  // The way home has nothing in it at all, and leads back to the party.
  assert.equal(new URLSearchParams(framedAddress('', at.keep)!.search).get('party'), party)
  assert.equal(new URLSearchParams(framedAddress('?island=desert', at.keep)!.search).get('party'), party)
  // Playing alone, or joining somebody by their own link, is said in the address and left as it is.
  for (const own of ['alone=yes', 'join=abcdefghjk', 'party=aaaaaaaaaaaaaaaaaaaaaaaa']) {
    const kept = new URLSearchParams(framedAddress(`${first}&${own}`, null)!.search)
    assert.equal(kept.get('party'), own.startsWith('party=') ? 'aaaaaaaaaaaaaaaaaaaaaaaa' : null, own)
  }
  // A newer launch wins over what was kept from the one before.
  const again = framedAddress(first.replace('i-1-', 'i-9-'), at.keep)!
  assert.equal(new URLSearchParams(again.search).get('party'), partyOf('i-9-gc-2-3'))
  for (const [s, kept] of [
    ['', null],
    ['?party=aaaaaaaaaaaaaaaaaaaaaaaa', null],
    ['?island=desert', 'frame_id=f&platform=desktop'],
  ] as const)
    assert.equal(framedAddress(s, kept), null, `${s} with ${kept}`)
})
test('addresses of our own page carry Discord’s words only inside Discord', () => {
  const g = globalThis as { location?: unknown },
    was = g.location
  g.location = { pathname: '/' }
  try {
    assert.equal(pageWith(), '/')
    assert.equal(pageWith({ party: 'p', island: 'desert' }), '/?party=p&island=desert')
    const kept = 'instance_id=i&frame_id=f&platform=mobile'
    assert.equal(pageWith({}, kept), `/?${kept}`)
    assert.equal(pageWith({ alone: 'yes' }, kept), `/?${kept}&alone=yes`)
  } finally {
    g.location = was
  }
})
test('the relay is reached through our own host in the frame', () => {
  const host = '1.discordsays.com'
  assert.equal(throughDiscord('wss://relay.snapyard.org', { protocol: 'https:', host }), `wss://${host}/relay`)
  assert.equal(throughDiscord('ws://localhost:5190', { protocol: 'http:', host: 'a:1' }), 'ws://a:1/relay')
  assert.equal(throughDiscord('', { protocol: 'https:', host }), '', 'a build without a relay still has none')
})
test('links to our own pages lead to the site, and others stay as they are', () => {
  const here = 'https://1.discordsays.com/?frame_id=secret&instance_id=i'
  assert.equal(outside('./contribute.html', here), 'https://snapyard.org/contribute.html')
  assert.equal(outside('/privacy.html?frame_id=x#top', here), 'https://snapyard.org/privacy.html#top')
  assert.equal(outside('https://github.com/a/b?c=d', here), 'https://github.com/a/b?c=d')
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://']) assert.equal(outside(bad, here), '', bad)
})
test('the stand-in mouse goes on turning only at the edges', () => {
  assert.equal(push(500, 1000), 0)
  assert.equal(push(100, 1000), 0)
  assert.equal(push(0, 1000), -1)
  assert.equal(push(1000, 1000), 1)
  assert.equal(push(50, 1000), -0.5)
})
test('style sheets ask for Discord’s edges first, once', () => {
  const once = minded('top: max(1px, env(safe-area-inset-top)) !important')
  assert.equal(once, 'top: max(1px, var(--discord-safe-area-inset-top, env(safe-area-inset-top))) !important')
  assert.equal(minded(once), once)
})
test('files are asked for a few at a time, and again when they were refused', async () => {
  const here = 'https://1.discordsays.com/?frame_id=a',
    asked = new Map<string, number>(),
    waits: number[] = []
  let now = 0,
    most = 0
  const plain = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input),
        n = (asked.get(url) ?? 0) + 1
      asked.set(url, n)
      most = Math.max(most, ++now)
      await new Promise(r => setTimeout(r, 2))
      now--
      if (init?.method === 'POST') return new Response('posted')
      if (url.endsWith('gone.glb')) return new Response('', { status: 404 })
      if (url.endsWith('never.glb')) return new Response('', { status: 429 })
      if (url.endsWith('cut.glb') && n < 2) throw new TypeError('the line was cut')
      // Every third file is refused twice before it is given.
      return /[0369]\.glb$/.test(url) && n < 3 ? new Response('', { status: 429 }) : new Response(`file ${url}`)
    }) as typeof fetch,
    get = gently(plain, here, async ms => void waits.push(ms)),
    files = Array.from({ length: 250 }, (_, i) => `./assets/parts/p${i}.glb`),
    got = await Promise.all(files.map((f, i) => get(i % 2 ? f : new Request(new URL(f, here)))))
  assert.ok(got.every(r => r.status === 200))
  assert.equal(await got[3].text(), 'file ./assets/parts/p3.glb')
  assert.equal(await got[250 - 2].text(), `file ${new URL(files[248], here).href}`)
  assert.equal(most, 32, 'never more at once')
  assert.ok(waits.length === 200 && waits.every(ms => ms >= 125 && ms <= 6000), `${waits.length} waits`)
  assert.equal((await get('./gone.glb')).status, 404)
  assert.equal(asked.get('./gone.glb'), 1, 'what is not there is not asked for again')
  assert.equal((await get('./never.glb')).status, 429)
  assert.equal(asked.get('./never.glb'), 7, 'and it gives up in the end')
  assert.equal(await (await get('./cut.glb')).text(), 'file ./cut.glb')
  now = most = 0
  await Promise.all(Array.from({ length: 40 }, () => get('https://discord.com/api/x')))
  assert.equal(most, 40, 'other hosts go as they were')
  assert.equal(await (await get('./relay/report', { method: 'POST' })).text(), 'posted')
  assert.equal(asked.get('./relay/report'), 1)
})
test('Discord is spoken to as the application that the page was built with, and not at all without one', async t => {
  const sent: unknown[][] = [],
    parent = { postMessage: (what: unknown[]) => sent.push(what) },
    search = '?frame_id=f&instance_id=i&platform=desktop',
    page = {
      window: { parent, location: { search }, addEventListener: () => {} },
      document: { referrer: 'https://discord.com/' },
      location: { origin: 'https://1.discordsays.com', search },
      sessionStorage: { getItem: () => null, setItem: () => {} },
    }
  for (const [name, value] of Object.entries(page)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => (was ? Object.defineProperty(globalThis, name, was) : Reflect.deleteProperty(globalThis, name)))
  }
  for (const none of ['', 'x', '12345']) {
    const link = connect(false, none)
    assert.equal(link.state, 'off')
    assert.equal(await link.open('https://snapyard.org/'), false, 'so the page shows the address instead')
  }
  assert.equal(sent.length, 0)
  assert.equal(connect(false, '100000000000000001').state, 'waiting')
  assert.equal((sent[0][1] as { client_id: string }).client_id, '100000000000000001')
})
