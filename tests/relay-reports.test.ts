// Bug reports: how the relay keeps them, and how they are read.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { clearCopies, listScript } from '../relay/aws/list-reports.ts'
import { Reports } from '../relay/reports.ts'
import { hideCodes, type Report, sendReport } from '../src/net/report.ts'
import { relay } from './relays.ts'

test('a bug report is kept as it was sent, and only so many, so big and so old', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const { url, r } = await relay(t, {
      reports: dir,
      reportsPerAddress: 3,
      origins: ['https://snapyard.org'],
      secret: 's',
    }),
    at = `http://127.0.0.1:${r.port}/report`,
    send = async (body: string, headers: Record<string, string> = {}) =>
      (
        await fetch(at, {
          method: 'POST',
          body,
          headers: { origin: 'https://snapyard.org', 'x-snapyard-origin': 's', ...headers },
        }).catch(() => ({ status: 413 }))
      ).status
  assert.equal(await send('{"text":"The wheel fell off"}'), 204)
  assert.equal(await send('no', { origin: 'https://elsewhere.example' }), 403)
  assert.equal(await send('no', { 'x-snapyard-origin': 'x' }), 403)
  assert.equal(await send('x'.repeat(400_000)), 413)
  assert.equal(await send(''), 400)
  assert.equal(await send('one too many'), 429)
  const files = await readdir(dir)
  assert.equal(files.length, 1)
  assert.match(files[0], /^\d{14}-[0-9a-f]{8}$/)
  assert.equal(await readFile(join(dir, files[0]), 'utf8'), '{"text":"The wheel fell off"}')
  await utimes(join(dir, files[0]), new Date(0), new Date(0))
  await new Reports(dir).tidy()
  assert.deepEqual(await readdir(dir), [])
  // The page says why when it cannot be sent, as with a relay that keeps none.
  await assert.rejects(sendReport(url, { text: 'x' } as Report), /could not be sent/)
})
test('the newest reports push out the oldest, and one address sends only so many a day', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const kept = new Reports(dir, 3)
  for (let i = 0; i < 3; i++) await writeFile(join(dir, `2026010100000${i}-0000000${i}`), 'old')
  await kept.tidy()
  assert.equal(await kept.take(Readable.from([Buffer.from('new')]) as IncomingMessage), 204)
  const files = (await readdir(dir)).sort()
  assert.deepEqual(files.slice(0, 2), ['20260101000001-00000001', '20260101000002-00000002'])
  assert.equal(await readFile(join(dir, files[2]), 'utf8'), 'new')
  const { r } = await relay(t, { reports: dir, reportsPerDay: 2 }),
    send = async () => (await fetch(`http://127.0.0.1:${r.port}/report`, { method: 'POST', body: 'x' })).status
  assert.deepEqual([await send(), await send(), await send()], [204, 204, 429])
})
test('a report that breaks off on its way does not count toward the day', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const kept = new Reports(dir, 2000, 1),
    broken = new Readable({ read() {} })
  broken.push('half of')
  const taking = kept.take(broken as IncomingMessage)
  broken.destroy(new Error('gone'))
  await assert.rejects(taking)
  assert.equal(await kept.take(Readable.from([Buffer.from('whole')]) as IncomingMessage), 204)
  assert.equal(await kept.take(Readable.from([Buffer.from('more')]) as IncomingMessage), 429)
})
test('only so many reports come in on one day from everybody together, so that a crowd cannot push out all there is', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const kept = new Reports(dir, 2000, 2),
    noon = Date.UTC(2027, 0, 1, 12),
    send = (body: string, now: number) =>
      kept.take(Readable.from(body ? [Buffer.from(body)] : []) as IncomingMessage, now)
  await kept.tidy()
  // One that is refused for what it is does not count.
  assert.deepEqual([await send('', noon), await send('x'.repeat(400_000), noon)], [400, 413])
  assert.deepEqual([await send('a', noon), await send('b', noon), await send('c', noon)], [204, 204, 429])
  assert.equal((await readdir(dir)).length, 2)
  assert.equal(await send('d', noon + 864e5), 204)
  assert.equal(kept.held, 3)
})
test('one long report does not hide the others', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const noise = () => randomBytes(100_000).toString('base64')
  const put = (n: number, r: unknown) =>
    writeFile(join(dir, `202601010000${n}-00000000`), typeof r === 'string' ? r : JSON.stringify(r))
  await put(10, { text: 'The wheel fell off', at: [1, 2, 3], errors: ['oops'], picture: 'data:', secret: 'x' })
  for (let n = 11; n < 20; n++) await put(n, { text: noise(), errors: [noise(), noise()], more: noise() })
  await put(20, 'not a report')
  await put(21, 'null')
  const out = execFileSync(process.execPath, ['-e', listScript(dir)], { encoding: 'utf8' }),
    [n, some] = JSON.parse(gunzipSync(Buffer.from(out, 'base64')).toString()) as [number, [string, object][]]
  assert.ok(out.length < 24_000, `${out.length}`)
  assert.equal(n, 12)
  assert.equal(some.length, 12)
  assert.deepEqual(some.at(-1)![1], { text: 'The wheel fell off', at: [1, 2, 3], errors: ['oops'], picture: true })
})
test('a report never gives away the link to somebody’s game', () => {
  assert.equal(
    hideCodes('at https://snapyard.org/?join=abcdefghjk&x=1 (https://a/?a=2&join=qwerty)'),
    'at https://snapyard.org/?join=…&x=1 (https://a/?a=2&join=…)',
  )
  assert.equal(
    hideCodes('at https://snapyard.org/?party=abcdefghij0123456789&island=desert (https://a/?a=2&party=x:3:4)'),
    'at https://snapyard.org/?party=…&island=desert (https://a/?a=2&party=…)',
    'nor to a party',
  )
})
test('copies of pictures go when the reports themselves would have, and nothing else in the folder does', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const all = [
    '20270101115959-00000001.jpg',
    '20270101120001-00000002.jpg',
    '20270331000000-00000003.jpg',
    '20200101000000.jpg',
    'mine.jpg',
  ]
  for (const f of all) await writeFile(join(dir, f), 'x')
  assert.equal(clearCopies(dir, Date.UTC(2027, 3, 1, 12)), 1)
  assert.deepEqual((await readdir(dir)).sort(), all.filter(f => !f.endsWith('1.jpg')).sort())
  assert.equal(clearCopies(join(dir, 'nowhere')), 0)
})
