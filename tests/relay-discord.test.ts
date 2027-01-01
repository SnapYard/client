import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { WebSocket as Socket } from 'ws'
import type { IncomingMessage } from 'node:http'
import { Door } from '../relay/door.ts'
import { DEFAULTS } from '../relay/options.ts'
import { Rooms } from '../relay/rooms.ts'
import { frameOf, isApp, keyOf, playerOf } from '../relay/discord.ts'
import { raw, relay, until } from './relays.ts'
import { framers, siteHeaders } from './site-headers.ts'

const APP = '1234567890123456789',
  { publicKey, privateKey } = generateKeyPairSync('ed25519'),
  HEX = publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('hex'),
  NOW = 1_756_742_400_000
/** What Discord's proxy puts on a call that it signed. */
function signed(some: Record<string, unknown> = {}, by = privateKey) {
  const said = {
      application_id: APP,
      user_id: '9876543210',
      channel_id: '1',
      guild_id: '2',
      is_developer: false,
      created_at: NOW / 1000,
      expires_at: NOW / 1000 + 12 * 3600,
      ...some,
    },
    payload = Buffer.from(JSON.stringify(said))
  return {
    'x-discord-proxy-payload': payload.toString('base64'),
    'x-signature-ed25519': sign(null, payload, by).toString('base64'),
    'x-signature-timestamp': String(said.created_at),
  }
}

test('a player inside Discord is who Discord signed for, and nobody else', () => {
  const key = keyOf(HEX),
    who = (h: Record<string, string>, at = NOW + 1000) => playerOf(h, APP, key, at),
    me = who(signed())
  assert.match(me!, /^discord:[\w-]{16}$/)
  assert.ok(!me!.includes('9876543210'), 'their number at Discord is not kept')
  assert.equal(who(signed({ channel_id: '5' })), me, 'the same wherever they play')
  assert.notEqual(who(signed({ user_id: '1111111111' })), me)
  assert.equal(who(signed(), NOW + 13 * 3600_000), null, 'what has run out')
  assert.equal(who(signed({ application_id: '999' })), null, 'what was signed for another application')
  assert.equal(who({ ...signed(), 'x-signature-timestamp': '1' }), null, 'a time that is not the signed one')
  assert.equal(who(signed({}, generateKeyPairSync('ed25519').privateKey)), null, 'somebody else’s signature')
  const forged = signed()
  forged['x-discord-proxy-payload'] = Buffer.from(JSON.stringify({ application_id: APP, user_id: '1' })).toString(
    'base64',
  )
  assert.equal(who(forged), null, 'words that were changed after signing')
  for (const less of ['x-discord-proxy-payload', 'x-signature-ed25519', 'x-signature-timestamp'])
    assert.equal(who({ ...signed(), [less]: '' }), null, less)
  assert.equal(who({ ...signed(), 'x-signature-ed25519': 'not base64 at all' }), null)
  assert.equal(playerOf(signed(), APP, null, NOW), null, 'without a key nothing is believed')
  for (const bad of ['', 'abc', 'z'.repeat(64), HEX + '00']) assert.equal(keyOf(bad), null, bad)
})

test('the Activity’s page may connect where its application is named, and only that page', async t => {
  const good = { 'x-snapyard-origin': 's' },
    { url } = await relay(t, { origins: ['https://snapyard.org'], secret: 's', discordApp: APP }),
    { url: plain } = await relay(t, { origins: ['https://snapyard.org'], secret: 's' })
  assert.match(String(await raw(url, '{"does":"host"}', { ...good, origin: frameOf(APP) })), /^w/)
  assert.match(String(await raw(url, '{"does":"host"}', { ...good, origin: 'https://snapyard.org' })), /^w/)
  assert.equal(await raw(url, '{"does":"host"}', { ...good, origin: frameOf('1111111111111111111') }), 403)
  assert.equal(await raw(url, '{"does":"host"}', { origin: frameOf(APP) }), 403, 'and still only through our own door')
  assert.equal(await raw(plain, '{"does":"host"}', { ...good, origin: frameOf(APP) }), 403)
  const { url: open } = await relay(t, { origins: ['https://snapyard.org'], discordApp: 'not a number' })
  assert.equal(await raw(open, '{"does":"host"}', { origin: 'https://not a number.discordsays.com' }), 403)
})

test('players inside Discord are counted each by themselves, though they all come from one address', async t => {
  const { url } = await relay(t, { perAddress: 1, discordApp: APP, discordKey: HEX }),
    now = Date.now() / 1000,
    as = (user_id: string) => signed({ user_id, created_at: Math.floor(now), expires_at: Math.floor(now) + 3600 }),
    first = new Socket(url, { headers: as('1111111111') })
  t.after(() => first.terminate())
  let got = ''
  first.on('message', d => (got ||= String(d)))
  first.on('open', () => first.send('{"does":"host"}'))
  await until(() => got, 'the first of them to have a world')
  assert.equal(await raw(url, '{"does":"host"}', as('1111111111')), 429, 'one line each')
  assert.match(String(await raw(url, '{"does":"host"}', as('2222222222'))), /^w/, 'and the next player has their own')
  const stranger = new Socket(url)
  t.after(() => stranger.terminate())
  let theirs = ''
  stranger.on('message', d => (theirs ||= String(d)))
  stranger.on('open', () => stranger.send('{"does":"host"}'))
  await until(() => theirs, 'somebody without a signature to get in by their address')
  assert.equal(await raw(url, '{"does":"host"}'), 429, 'where the next from that address does not')
  assert.equal(await raw(url, '{"does":"host"}', { ...as('3333333333'), 'x-signature-ed25519': 'AAAA' }), 429)
})

test('the server is told which application may play inside Discord, and takes nothing that is not one', () => {
  const read = (name: string) => readFileSync(new URL(`../relay/${name}`, import.meta.url), 'utf8'),
    install = read('aws/server/install.sh'),
    service = read('aws/server/relay.service'),
    file = /> "\$top(\/etc\/snapyard\/\w+)"$/m.exec(
      install.split('\n').find(l => l.includes('DISCORD_APP=')) ?? '',
    )?.[1]
  // What is written, what the service reads and what the relay looks for are the same two names in the same file.
  assert.equal(file, '/etc/snapyard/activity')
  assert.ok(service.includes(`EnvironmentFile=-${file}\n`), 'the service reads it, and starts without it')
  for (const name of ['DISCORD_APP', 'DISCORD_KEY']) {
    assert.ok(install.includes(`${name}=%s`), name)
    assert.ok(read('server.ts').includes(`e.${name}`), name)
  }
  assert.ok(read('aws/deploy.mjs').includes("install.sh ${DOMAIN}${app ? ` ${app} ${key}` : ''}"))
  assert.ok(isApp(APP) && !isApp('12345') && !isApp(`${APP}; rm -rf /`) && keyOf(HEX) && !keyOf(`${HEX}0`))
  // It says no before it has touched anything. With what is right it would go on to install: that is not tried here.
  const path = fileURLToPath(new URL('../relay/aws/server/install.sh', import.meta.url))
  for (const args of [
    ['example.org', APP],
    ['example.org', APP, 'not-a-key'],
    ['example.org', 'someone', HEX],
    ['example.org', `${APP};id`, HEX],
    ['example.org', APP, HEX.toUpperCase()],
  ]) {
    const done = spawnSync('bash', [path, ...args], { encoding: 'utf8' })
    assert.deepEqual(
      [done.status, done.stdout.trim()],
      [1, 'Not a Discord application and its public key'],
      args.join(' '),
    )
  }
})

test('the game’s pages forbid other sites’ frames in the way that Discord’s proxy leaves out', () => {
  const stack = readFileSync(new URL('../relay/aws/stack.yaml', import.meta.url), 'utf8')
  // The proxy passes X-Frame-Options on, and the page would stay blank in Discord's frame.
  assert.ok(!/^\s*FrameOptions:/m.test(stack), 'no X-Frame-Options')
  assert.ok(
    stack.includes(
      `ContentSecurityPolicy: { ContentSecurityPolicy: "frame-ancestors 'self'; object-src 'none'; base-uri 'none'", Override: true }`,
    ),
  )
})

test('the site lets the game show its own page in a frame, as the way into the mountain does, and lets no other site', () => {
  const src = new URL('../src/', import.meta.url),
    root = new URL('../', import.meta.url),
    /** Our own pages that a file which makes a frame leads to. */
    framed = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter(f => f.endsWith('.ts'))
      .map(f => readFileSync(new URL(f, src), 'utf8'))
      .filter(code => /\b(?:el|createElement)\(\s*['"`]iframe['"`]/.test(code))
      .flatMap(code => [...code.matchAll(/new URL\(\s*['"`](?:\.?\/)?([\w-]+\.html)['"`]/g)].map(m => m[1]))
  for (const page of framed) assert.ok(existsSync(new URL(page, root)), `${page} is a page of ours`)
  assert.ok(framed.length, 'the way into the mountain was not found: is this test still about anything?')
  assert.deepEqual(framers(), ["'self'"], `${framed.join(', ')} is shown in a frame by our own pages, and by no others`)
  assert.equal(siteHeaders()['x-frame-options'], undefined)
})

test('a signature is checked once for each request, however often it is asked who sent it', () => {
  const door = new Door(new Rooms({ ...DEFAULTS, discordApp: APP, discordKey: HEX })),
    now = Date.now() / 1000
  let looks = 0
  const ask = (user_id: string) => {
    const headers = signed({ user_id, expires_at: now + 3600 })
    return {
      socket: { remoteAddress: '1.1.1.1' },
      get headers() {
        looks++
        return headers
      },
    } as unknown as IncomingMessage
  }
  const one = ask('1'),
    me = door.addressOf(one)
  assert.match(me, /^discord:/)
  looks = 0
  assert.deepEqual([door.addressOf(one), looks], [me, 0])
  assert.notEqual(door.addressOf(ask('2')), me)
})
