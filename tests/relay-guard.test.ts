// A fault of the relay's own, brought out by one line or one request, ends that one and nothing else. The faults are put in here.
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { Guard } from '../relay/guard.ts'
import { Rooms } from '../relay/rooms.ts'
import { Lines } from '../relay/rooms/lines.ts'
import { CLOSED, serve } from '../relay/server.ts'
import { Status } from '../relay/status.ts'
import { raw, until, visitor, yard } from './relays.ts'
import { cell, eventually, router } from './routers.ts'

const broken = () => {
  throw new TypeError('what a player said')
}
const LINK = 'abcdefghjkmnpqrstuvwx'
/** A relay with two people in a world of their own, and what its log says of faults. `calm` plays a little there. */
async function peopled(t: TestContext, how: object = {}) {
  const notes: string[] = [],
    r = await serve({ port: 0, host: '127.0.0.1', calls: 1000, ...how }, n => notes.push(n))
  t.after(() => r.stop())
  const url = `ws://127.0.0.1:${r.port}`,
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  let said = 0
  const calm = async () => {
    const word = `word ${said++}`
    a.wire.send(word)
    y.wires[0].send(word)
    await until(() => y.heard.includes(`0:${word}`) && a.heard.includes(word), 'the quiet two to hear each other')
    assert.deepEqual([a.was, y.left, y.gaps], [{ gaps: 0, closed: 0 }, [], []])
  }
  return { r, url, y, calm, faults: () => notes.filter(n => n.startsWith('A fault')) }
}
/** A line that says this first, with what it hears and the code that it is closed with. */
function line(url: string, first: object, headers: Record<string, string> = {}) {
  const s = new Socket(url, { headers }),
    l = { s, got: [] as string[], code: 0 }
  s.on('open', () => s.send(JSON.stringify(first)))
  s.on('message', d => l.got.push(String(d)))
  s.on('close', n => (l.code = n))
  s.on('error', () => {})
  return l
}

test('a fault at somebody’s first words closes their line, and is written down once', async t => {
  const { r, url, calm, faults } = await peopled(t)
  r.parties.come = broken
  for (let i = 0; i < 20; i++)
    assert.equal(await raw(url, JSON.stringify({ does: 'party', party: LINK, island: 'island' })), CLOSED.nonsense)
  await calm()
  assert.equal(faults().length, 1)
  assert.match(faults()[0], /TypeError\n\s+at /, 'with the place in the code')
  assert.ok(!faults()[0].includes('what a player said'), 'and without what was said')
})
test('a fault at a later message closes that line, whoever it is', async t => {
  const { r, url, calm, faults } = await peopled(t),
    host = line(url, { does: 'host' })
  await until(() => host.got.length, 'a world')
  const { code } = JSON.parse(host.got[0].slice(1)) as { code: string },
    guest = line(url, { does: 'join', code })
  await until(() => host.got.includes('+1'), 'a guest')
  // From the guest, and then from the host.
  Object.defineProperty(r.worlds.get(code)!.guests.get(1)!, 'address', { get: broken })
  guest.s.send('mhello')
  await until(() => guest.code, 'the guest’s line to be closed')
  assert.equal(guest.code, CLOSED.nonsense)
  assert.equal(host.code, 0, 'the host stays')
  r.worlds.get(code)!.guests.has = broken
  for (let i = 0; i < 200; i++) host.s.send('m1 hello')
  await until(() => host.code, 'the host’s line to be closed')
  assert.equal(host.code, CLOSED.nonsense)
  const member = line(url, { does: 'party', party: LINK, island: 'island' })
  await until(() => member.got.length, 'a party')
  Object.assign(r.parties, { move: broken })
  member.s.send('tdesert')
  await until(() => member.code, 'the member’s line to be closed')
  assert.equal(member.code, CLOSED.nonsense)
  await calm()
  assert.equal(faults().length, 3)
})
test('a fault as a line closes, or as it is looked at every second, stays with that line', async t => {
  const { url, calm, faults } = await peopled(t),
    tally = Lines.prototype.tally,
    // The quiet two, and then everybody who comes later brings out a fault.
    fine = new Set<unknown>()
  let faulty = 0
  t.mock.method(Lines.prototype, 'tally', function (this: Lines, c: Parameters<typeof tally>[0]) {
    if (fine.size < 2) fine.add(c)
    if (fine.has(c)) return tally.call(this, c)
    faulty++
    broken()
  })
  await until(() => fine.size === 2, 'the first look')
  const gone = line(url, { does: 'host' })
  await until(() => gone.got.length, 'a world')
  gone.s.terminate()
  await until(() => faulty, 'the fault as it closes')
  const stays = line(url, { does: 'host' })
  await until(() => stays.code, 'the look to close the line')
  assert.equal(stays.code, CLOSED.nonsense)
  await calm()
  assert.ok(faults().length >= 2)
})
test('a fault at a request is answered as one', async t => {
  const { r, url, calm, faults } = await peopled(t),
    ask = (what: string) => fetch(`http://127.0.0.1:${r.port}${what}`).then(a => a.status)
  t.mock.method(Rooms.prototype, 'listed', broken)
  t.mock.method(Status.prototype, 'read', broken)
  for (let i = 0; i < 5; i++) assert.deepEqual([await ask('/list'), await ask('/status.json')], [500, 500])
  assert.equal(faults().length, 2)
  t.mock.method(Rooms.prototype, 'greet', broken)
  const lost = line(url, { does: 'host' })
  await until(() => lost.code, 'the call to end')
  assert.equal(await ask('/healthz'), 200)
  await calm()
})
test('behind a router too, a fault stays with the caller who brought it out', async t => {
  const c = await cell(t),
    { r, url, web, notes } = await router(t, [c]),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  const { where } = r.cells,
    call = r.cells.call
  r.cells.where = () => Promise.reject(new TypeError('late'))
  const one = line(url, { does: 'join', code: 'nowhere' })
  await until(() => one.code, 'the line to be dropped')
  r.cells.where = broken
  const two = line(url, { does: 'join', code: 'nowhere' })
  await until(() => two.code, 'the line to be dropped')
  r.cells.where = where
  r.cells.first = broken
  const three = line(url, { does: 'host' })
  await until(() => three.code, 'the line to be dropped')
  r.cells.call = broken
  assert.equal((await fetch(`${web}/status.json`)).status, 503)
  r.cells.call = call
  await eventually(async () => (await fetch(`${web}/healthz`)).status === 200, 'the router to be well')
  a.wire.send('still here')
  await until(() => y.heard.includes('0:still here'), 'the quiet two')
  assert.deepEqual(a.was, { gaps: 0, closed: 0 })
  assert.ok(notes.some(n => n.startsWith('A fault')))
})
test('however many kinds of fault there are, only so many are written down', async () => {
  const notes: string[] = [],
    guard = new Guard(n => notes.push(n))
  let closed = 0
  for (let i = 0; i < 500; i++) guard.run(`kind ${i}`, broken, () => closed++)
  guard.run('its end', broken, broken)
  guard.run(
    'later',
    () => Promise.reject(new Error('x')),
    () => closed++,
  )
  await until(() => closed === 501, 'each of them to be seen to')
  assert.equal(notes.length, 50)
})
