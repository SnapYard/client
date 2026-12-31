import assert from 'node:assert/strict'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { readFeed } from '../discord/feed.ts'
import { manage } from '../discord/manage.ts'
import { type Hook, readHook, startVideos, type VideoSettings, Videos, writeHook } from '../discord/videos.ts'
import { ADMIN, ADMIN_APP, APP, HOME, ME, pretend, type Request } from './discord/pretend.ts'

const CHANNEL = `UC${'pretend_channel-'.padEnd(22, '0')}`,
  HOUR = 3_600_000,
  START = Date.parse('2027-01-10T12:00:00Z'),
  hook: Hook = { id: '600000000000000001', token: 'pretend_hook-'.padEnd(68, 'z'), role: '700000000000000001' }

interface Entry {
  n: number
  title?: string
  short?: boolean
  /** Hours after the start. The number is taken if there is none. */
  at?: number
}
const idOf = (n: number) => `video-${String(n).padStart(5, '0')}`
const list = (entries: Entry[], channel = CHANNEL) => `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <id>yt:channel:${channel.slice(2)}</id>
 <yt:channelId>${channel.slice(2)}</yt:channelId>
 <title>Pretend</title>
${entries
  .map(
    e => ` <entry>
  <id>yt:video:${idOf(e.n)}</id>
  <yt:videoId>${idOf(e.n)}</yt:videoId>
  <yt:channelId>${channel}</yt:channelId>
  <title>${e.title ?? `Video ${e.n}`}</title>
  <link rel="alternate" href="https://www.youtube.com/${e.short ? 'shorts/' : 'watch?v='}${idOf(e.n)}"/>
  <published>${new Date(START + (e.at ?? e.n) * HOUR).toISOString()}</published>
 </entry>`,
  )
  .join('\n')}
</feed>
`

/** A pretend YouTube and a pretend Discord, and a watcher between them that can be started again. */
async function yard(t: TestContext) {
  const p = await pretend(t),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'videos.json'),
    tube = { status: 200, body: list([]), asked: [] as string[] },
    clock = { now: START },
    said: string[] = [],
    http = createServer((q, r) => {
      tube.asked.push(q.url!)
      r.writeHead(tube.status, { 'content-type': 'text/xml' }).end(tube.body)
    })
  await new Promise<void>(done => http.listen(0, '127.0.0.1', done))
  t.after(async () => {
    rmSync(dir, { recursive: true })
    http.closeAllConnections()
    await new Promise(done => http.close(done))
  })
  const feed = `http://127.0.0.1:${(http.address() as AddressInfo).port}/feed`,
    where = { api: p.api, feed, note: (l: string) => said.push(l), now: () => clock.now },
    fresh = (more: Partial<VideoSettings> = {}) => new Videos({ channel: CHANNEL, hook, file, ...more }, where)
  t.after(() => assert.ok(!said.join().includes(hook.token), 'the address is never said'))
  const posts = () => p.requests.filter(q => q.method === 'POST' && q.path.startsWith(`/webhooks/${hook.id}/`)),
    /** The numbers of the videos that were posted, in order. */
    ids = () => posts().map(q => Number(/v=video-(\d+)$/.exec(String(q.body.content))![1]))
  return { p, dir, file, tube, clock, said, where, fresh, posts, ids, http }
}
const isPost = (q: Request) => q.method === 'POST' && q.path.startsWith('/webhooks/')

test('the first look posts nothing, and then each new video is posted once', async t => {
  const { tube, fresh, posts, ids, said, file } = await yard(t),
    v = fresh()
  tube.body = list([{ n: 2 }, { n: 1 }])
  await v.look()
  assert.equal(posts().length, 0)
  assert.match(said[0], /^Videos: 2 are there already/)
  assert.equal(tube.asked[0], `/feed?channel_id=${CHANNEL}`)
  tube.body = list([{ n: 3, title: 'A &quot;boat&quot; &amp; a car' }, { n: 2 }, { n: 1 }])
  await v.look()
  await v.look()
  assert.deepEqual(ids(), [3])
  const [{ body, headers, path }] = posts()
  assert.equal(
    body.content,
    `<@&${hook.role}> New on our YouTube channel: **A "boat" & a car**\nhttps://www.youtube.com/watch?v=video-00003`,
  )
  assert.deepEqual(body.allowed_mentions, { parse: [], roles: [hook.role] })
  assert.ok(path.endsWith('?wait=true') && !headers.authorization)
  // A title that changes later, or a video that goes, says nothing new.
  tube.body = list([{ n: 3, title: 'Another title' }, { n: 1 }])
  await v.look()
  await fresh().look()
  assert.equal(posts().length, 1, 'nor after a restart')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.ok(!readFileSync(file, 'utf8').includes(hook.token))
})
test('several at once come in order and call people once, and a Short calls nobody', async t => {
  const { tube, fresh, posts, ids, said } = await yard(t),
    v = fresh()
  tube.body = list([{ n: 1 }])
  await v.look()
  tube.body = list([{ n: 4 }, { n: 3 }, { n: 2, short: true }, { n: 1 }])
  await v.look()
  assert.deepEqual(ids(), [2, 3, 4])
  assert.deepEqual(
    posts().map(q => String(q.body.content).startsWith('<@&')),
    [false, true, false],
  )
  assert.match(String(posts()[0].body.content), /^A new Short on our YouTube channel: \*\*Video 2/)
  assert.deepEqual(posts()[0].body.allowed_mentions, { parse: [], roles: [] })
  tube.body = list(Array.from({ length: 12 }, (_, i) => ({ n: 12 - i })))
  await v.look()
  assert.deepEqual(ids().slice(3), [8, 9, 10, 11, 12], 'of very many only the newest')
  assert.match(said.at(-6)!, /3 more came at once/)
  await v.look()
  assert.equal(posts().length, 8)
})
test('an old video that comes back into the list, because a newer one went, is not new', async t => {
  const { tube, fresh, posts } = await yard(t),
    v = fresh(),
    all = Array.from({ length: 20 }, (_, i) => ({ n: 20 - i }))
  tube.body = list(all.slice(0, 15))
  await v.look()
  tube.body = list(all.slice(1, 16))
  await v.look()
  tube.body = list(all.slice(3, 18))
  await fresh().look()
  assert.equal(posts().length, 0)
})
test('a title cannot call anybody, or be a link or a format', async t => {
  const { tube, fresh, posts } = await yard(t),
    v = fresh()
  await v.look()
  tube.body = list([{ n: 1, title: '&lt;@&amp;1&gt; **x** [a](https://b.example) @everyone&#10;# y' }])
  await v.look()
  const { content, allowed_mentions } = posts()[0].body as { content: string; allowed_mentions: object }
  assert.match(content, /\*\*\\<@&1\\> \\\*\\\*x\\\*\\\* \\\[a\\\]\\\(https\\:\/\/b\.example\\\) @everyone \\# y\*\*\n/)
  assert.deepEqual(allowed_mentions, { parse: [], roles: [hook.role] })
})
test('a stop between posting and remembering never posts again', async t => {
  const { p, dir, tube, fresh, ids, said, file } = await yard(t),
    v = fresh(),
    then = join(dir, 'then.json')
  tube.body = list([{ n: 1 }])
  await v.look()
  tube.body = list([{ n: 2 }, { n: 1 }])
  p.before = q => {
    if (isPost(q)) copyFileSync(file, then)
    return undefined
  }
  await v.look()
  assert.deepEqual(ids(), [2])
  // What was on the disk while it was being posted is all that the next one knows.
  await fresh({ file: then }).look()
  assert.deepEqual(ids(), [2])
  assert.match(said.at(-1)!, /not certain that video-00002 was posted. It is not posted again/)
  await fresh({ file: then }).look()
  assert.deepEqual(ids(), [2])
})
test('a refused post is tried again, one of which nobody knows is not', async t => {
  const { p, tube, fresh, ids, said, posts, clock } = await yard(t),
    v = fresh()
  await v.look()
  let answer: object | undefined = { status: 503, body: { message: 'Down' } }
  p.before = q => (q.path.startsWith('/webhooks/') ? (answer as never) : undefined)
  tube.body = list([{ n: 1 }])
  // Down altogether: it asks before it posts, so nothing is risked.
  await assert.rejects(v.look(), /503/)
  assert.equal(posts().length, 0)
  p.before = q => (isPost(q) ? (answer as never) : undefined)
  // One that Discord does not like does not hold up the next.
  tube.body = list([{ n: 2 }, { n: 1 }])
  p.before = q =>
    isPost(q) && String(q.body.content).endsWith('1')
      ? { status: 400, body: { message: 'No', code: 50035 } }
      : undefined
  await assert.rejects(v.look(), /400, 50035\): No/)
  assert.deepEqual(ids(), [1, 2])
  await assert.rejects(fresh().look(), /400/)
  assert.deepEqual(ids(), [1, 2, 1], 'only that one, and after a restart too')
  clock.now += 73 * HOUR
  await v.look()
  assert.match(said.at(-1)!, /gave up on 1/)
  assert.equal(posts().length, 3)
  answer = { status: 500, body: { message: 'Oops' } }
  p.before = q => (isPost(q) ? (answer as never) : undefined)
  tube.body = list([{ n: 80 }])
  await v.look()
  assert.match(said.at(-1)!, /did not say whether video-00080 was posted/)
  await v.look()
  assert.equal(posts().length, 4)
})
test('an address that is no more is not called again, and what waited goes to the next one', async t => {
  const { p, tube, fresh, ids, said } = await yard(t),
    v = fresh()
  await v.look()
  tube.body = list([{ n: 1 }])
  p.before = q =>
    q.path.startsWith('/webhooks/') ? { status: 404, body: { message: 'Unknown Webhook', code: 10015 } } : undefined
  await v.look()
  const n = p.requests.length
  await v.look()
  assert.equal(p.requests.length, n)
  assert.match(said.at(-1)!, /Unknown Webhook. Nothing more is posted until there is a new address/)
  p.before = () => undefined
  await fresh().look()
  assert.deepEqual(ids(), [1])
})
test('a list that cannot be had, or is not what it claims, changes nothing', async t => {
  const { tube, fresh, posts, ids, file, said, where } = await yard(t),
    v = fresh()
  for (const [body, why] of [
    ['<html>Before you continue</html>', /not a whole list/],
    [list([{ n: 1 }]).slice(0, -20), /not a whole list/],
    [list([{ n: 1 }], `UC${'x'.repeat(22)}`), /another channel/],
    [list([{ n: 1 }]).replace('video-00001</yt', '&lt;x&gt;</yt'), /not a video of this channel/],
    ['x'.repeat(1_100_000), /far too long/],
  ] as const) {
    tube.body = body
    await assert.rejects(v.look(), why)
  }
  assert.ok(!existsSync(file), 'and is not taken for the first look')
  tube.body = list([{ n: 1 }])
  await v.look()
  tube.status = 404
  await assert.rejects(v.look(), /YouTube answered 404/)
  await assert.rejects(
    new Videos({ channel: CHANNEL, hook, file }, { ...where, feed: 'http://127.0.0.1:1/x' }).look(),
    /could not be reached/,
  )
  // Back after a day, with what came out meanwhile.
  tube.status = 200
  tube.body = list([{ n: 3 }, { n: 2 }, { n: 1 }])
  await v.look()
  assert.deepEqual(ids(), [2, 3])
  // What was remembered is lost: that is a first look again.
  writeFileSync(file, '{')
  tube.body = list([{ n: 4 }, { n: 3 }])
  await fresh().look()
  assert.equal(posts().length, 2)
  assert.match(said.join('\n'), /cannot be read/)
})
test('if nothing can be remembered, nothing is posted', async t => {
  const { tube, fresh, posts, ids, file } = await yard(t),
    v = fresh()
  await v.look()
  tube.body = list([{ n: 1 }])
  // Something is in the way of the file that is written first.
  mkdirSync(`${file}.new`)
  await assert.rejects(v.look(), /nothing can be remembered/)
  await assert.rejects(v.look(), /nothing can be remembered/)
  assert.equal(posts().length, 0)
  rmSync(`${file}.new`, { recursive: true })
  await v.look()
  assert.deepEqual(ids(), [1])
})
test('it is off unless it is asked for, says what is wrong, and never throws', async t => {
  const { dir, where, said, tube } = await yard(t),
    file = join(dir, 'hook'),
    env = { YOUTUBE_CHANNEL: CHANNEL, DISCORD_VIDEOS_FILE: file, STATE_DIRECTORY: dir }
  assert.equal(startVideos({ DISCORD_VIDEOS_FILE: file }, where), null)
  assert.equal(said.length, 0)
  for (const [more, why] of [
    [{ YOUTUBE_CHANNEL: '@somebody' }, /must be the id of a channel/],
    [{}, /could not be read: ENOENT/],
    [{ STATE_DIRECTORY: '' }, /folder to remember in/],
  ] as const) {
    assert.equal(startVideos({ ...env, ...more }, where), null)
    assert.match(said.at(-1)!, why)
  }
  writeFileSync(file, '', { mode: 0o600 })
  assert.equal(startVideos(env, where), null)
  assert.match(said.at(-1)!, /^Videos: off, because what is in the file/)
  writeFileSync(file, writeHook(hook))
  assert.deepEqual(readHook(readFileSync(file, 'utf8')), hook)
  // Running, it goes on after trouble, and says when that is over.
  tube.status = 500
  const v = startVideos(env, { ...where, every: 20 })!
  t.after(() => v.stop())
  while (tube.asked.length < 2) await sleep(5)
  tube.status = 200
  while (!said.some(l => l.includes('works again'))) await sleep(5)
  assert.ok(said.some(l => /YouTube answered 500. Trying again later/.test(l)))
})
test('characters that would hide or turn words are taken out of a title', () => {
  const [v] = readFeed(list([{ n: 1, title: 'a&#x202e;b&#0;c&#9999999;' }]), CHANNEL)
  assert.equal(v.title, 'a b c&#9999999;')
})

test('the tool makes the address, keeps it in a file, and takes it away', async t => {
  const p = await pretend(t),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'videos-hook'),
    hooks: Record<string, unknown>[] = [
      { id: '600000000000000009', name: 'Snapyard videos', application_id: APP, token: 'q'.repeat(68) },
    ],
    said: string[] = []
  t.after(() => rmSync(dir, { recursive: true }))
  p.roles.push({
    id: p.id(),
    name: 'SnapYard Admin',
    position: 1,
    permissions: '8',
    managed: true,
    tags: { bot_id: ME },
  })
  p.mine = [p.roles[1].id]
  let answer: { status: number; body: unknown } | undefined
  p.before = q => {
    if (q.path === `/guilds/${HOME}/webhooks`) return { status: 200, body: hooks }
    if (q.method === 'POST' && q.path.endsWith('/webhooks')) {
      if (answer) return answer
      const { id, token } = hook,
        made = {
          id,
          token,
          name: q.body.name,
          application_id: ADMIN_APP,
          url: `https://discord.com/api/webhooks/${id}/${token}`,
        }
      hooks.push(made)
      return { status: 200, body: made }
    }
    if (q.method === 'DELETE')
      hooks.splice(
        hooks.findIndex(h => q.path === `/webhooks/${h.id as string}`),
        1,
      )
    return undefined
  }
  const run = (...a: string[]) =>
    manage(
      a,
      { token: () => ADMIN, has: () => true, apps: { play: APP, admin: ADMIN_APP }, home: HOME },
      l => said.push(l),
      p.api,
    )
  await assert.rejects(run('videos', 'make', file), /needs the channel #videos and the role Video alerts/)
  p.make({ name: 'videos', type: 0 })
  p.roles.push({ id: hook.role, name: 'Video alerts', position: 1, permissions: '0', managed: false })
  await assert.rejects(
    run('videos', 'make', fileURLToPath(new URL('../address', import.meta.url))),
    /outside this repository/,
  )
  await assert.rejects(run('videos', 'make'), /name of a new file/)
  await assert.rejects(run('videos'), /takes make/)
  answer = { status: 403, body: { message: 'Missing Permissions', code: 50013 } }
  await assert.rejects(run('videos', 'make', file), /Missing Permissions/)
  assert.ok(!existsSync(file), 'nothing is left of one that was refused')
  answer = undefined
  await run('videos', 'make', file)
  assert.deepEqual(readHook(readFileSync(file, 'utf8')), hook)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.match(p.changes.at(-1)!.path, new RegExp(`^/channels/${p.channels[0].id}/webhooks$`))
  await assert.rejects(run('videos', 'make', `${file}2`), /There is one already/)
  await run('api', 'GET', `/guilds/${HOME}/webhooks`)
  assert.match(said.at(-1)!, /webhooks\/600000000000000001\/\(hidden\)/)
  await run('videos', 'remove')
  assert.deepEqual(
    hooks.map(h => h.application_id),
    [APP],
    'somebody else’s stays',
  )
  await run('videos', 'remove')
  assert.match(said.at(-1)!, /There is none/)
  await assert.rejects(run('videos', 'make', file), /is there already/)
  assert.ok(!said.join().includes(hook.token) && !said.join().includes('qqqq'))
})
