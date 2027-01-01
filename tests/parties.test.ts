import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { DEFAULTS } from '../relay/options.ts'
import { CLOSED, type Options } from '../relay/server.ts'
import { joinParty, type PartyLine } from '../src/net/party.ts'
import { call, directory, open } from '../src/net/relay.ts'
import type { Door, Wire } from '../src/net/wire.ts'
import { held, raw, relay, until } from './relays.ts'

const LINK = 'k7m2p9q4r8s3t6v5w2x7y4z9',
  who = (n: number) => `browser-${n}`,
  hello = (more: object) => JSON.stringify({ does: 'party', party: LINK, island: 'island', ...more })

/** Somebody with the link: their line to the party, and what their page does with it. */
interface Friend {
  line: PartyLine
  over: string
  door?: Door
  wire?: Wire
  wires: Wire[]
  lost: string
}
async function party(t: TestContext, some: Partial<Options> = {}) {
  const { r, url } = await relay(t, some)
  const come = async (n: number, link = LINK, island = 'island', key?: string) => {
      const f: Friend = {
        line: await joinParty(url, link, island, who(n), key),
        over: '',
        wires: [],
        lost: '',
      }
      f.line.over = why => {
        f.over = why
      }
      t.after(() => {
        f.line.leave()
        f.door?.close()
        f.wire?.close()
      })
      return f
    },
    /** What a page does once its island has loaded: it opens the world, or goes to the one that is open. */
    enter = async (f: Friend, n = 0) => {
      const { line } = f
      if (line.state.me === line.state.lead) {
        const { door } = await open(url, line.state.island, { party: LINK, seat: line.key })
        f.door = door
        door.answer = w => f.wires.push(w)
      } else {
        await until(() => line.state.code, 'a world')
        f.wire = await call(url, line.state.code!, who(n), line.key)
        f.wire.closed = how => {
          f.lost = how ?? 'closed'
        }
      }
      return f
    },
    /** The first and those after, all in one world. */
    many = async (n: number) => {
      const all = []
      for (let i = 1; i <= n; i++) all.push(await enter(await come(i), i))
      return all
    }
  return { r, url, come, enter, many }
}
const leads = (f: Friend) => f.line.state.lead === f.line.state.me

test('the first to come leads and hosts, and the others hear where', async t => {
  const { r, many } = await party(t),
    [a, b, c] = await many(3)
  assert.deepEqual([a, b, c].map(leads), [true, false, false])
  await until(() => a.wires.length === 2, 'both to arrive')
  assert.equal(r.worlds.size, 1)
  assert.equal(r.parties.size, 1)
})
test('of any number who come in the same instant four share a party, and a fifth leads the next', async t => {
  const { r, come } = await party(t),
    all = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => come(n)))
  assert.equal(all.filter(leads).length, 3)
  for (const [nth, n] of [
    [0, 4],
    [1, 4],
    [2, 1],
  ])
    assert.equal(all.filter(f => f.line.state.nth === nth).length, n)
  assert.equal(r.parties.size, 3)
})
test('the leader takes everybody along, and whoever comes later learns where they are now', async t => {
  const { r, come, enter, many } = await party(t),
    [a, b] = await many(2),
    [w] = [...r.worlds.keys()]
  a.line.move('four-forts')
  await until(() => b.line.state.island === 'four-forts' && b.lost, 'the other to hear')
  assert.equal(b.line.state.code, null, 'there is no world yet')
  assert.ok(!r.worlds.has(w), 'and the old one has closed')
  const c = await come(3)
  assert.equal(c.line.state.island, 'four-forts')
  await enter(a)
  await enter(b, 2)
  await enter(c, 3)
  assert.equal(r.worlds.size, 1)
  assert.equal([...r.worlds.values()][0].guests.size, 2)
})
test('nobody but the leader can move a party, or open its world', async t => {
  const { r, url, many } = await party(t),
    [, b] = await many(2)
  b.line.move('desert')
  assert.equal(await raw(url, JSON.stringify({ does: 'host', party: LINK, seat: b.line.key })), CLOSED.gone)
  assert.equal(await raw(url, JSON.stringify({ does: 'host', party: LINK })), CLOSED.gone)
  assert.equal(b.line.state.island, 'island')
  assert.equal(r.worlds.size, 1)
})
test('places are kept through a move while pages load, for those who had them', async t => {
  const { url, come, enter, r } = await party(t, { grace: 50, brief: 50, moving: 900 }),
    a = await enter(await come(1)),
    page = new Socket(url),
    said: string[] = []
  page.on('message', d => said.push(String(d)))
  await new Promise(done => page.on('open', done))
  page.send(hello({ who: who(2) }))
  await until(() => said.length > 2, 'a place')
  const { key } = JSON.parse(said[0].slice(1)) as { key: string }
  await come(3)
  await come(4)
  a.line.move('desert')
  await until(() => said.at(-1)!.includes('desert'), 'the move')
  // Their page loads again, which takes longer than somebody cut off would be given.
  page.close()
  await new Promise(done => setTimeout(done, 300))
  assert.equal((await come(5)).line.state.nth, 1, 'all four places are still theirs')
  const again = await come(2, LINK, 'island', key)
  assert.deepEqual([again.line.state.me, again.line.state.nth, again.line.state.island], [2, 0, 'desert'])
  await enter(a)
  await enter(again, 2)
  assert.equal([...r.worlds.values()][0].guests.size, 1)
})
test('a leader who loads the page again still leads', async t => {
  const { r, come, enter, many } = await party(t),
    [a, b] = await many(2),
    { key } = a.line
  a.door!.close()
  a.line.going()
  await until(() => !r.worlds.size, 'the world to close')
  const back = await come(1, LINK, 'island', key)
  assert.ok(leads(back))
  await enter(back)
  await until(() => b.line.state.code === [...r.worlds.keys()][0], 'the other to hear of the new world')
  assert.match(a.over, /another window/, 'the page before it is told')
})
test('when the leader leaves, whoever has been there longest leads, on the same island', async t => {
  const { r, enter, many } = await party(t),
    [a, b, c] = await many(3)
  a.line.move('desert')
  await until(() => c.line.state.island === 'desert', 'the move')
  await enter(a)
  await enter(c, 3)
  await enter(b, 2)
  a.line.leave()
  await until(() => leads(b) && c.lost, 'the next to lead')
  assert.deepEqual([b.line.state.island, b.line.state.code], ['desert', null])
  await enter(b)
  await enter(c, 3)
  assert.equal(r.worlds.size, 1)
  assert.equal(r.parties.size, 1)
})
test('a leader who closes the page is waited for a moment, and one who is cut off for longer', async t => {
  const brief = 20_011,
    grace = 90_017,
    waits = held(t, brief, grace),
    { r, url, come } = await party(t, { brief, grace }),
    /** How long they are waited for, and that nobody else leads until that is over. */
    gone = async (last: string) => {
      const link = last === 'z' ? LINK : LINK.replace('k', 'j'),
        s = new Socket(url)
      await new Promise(done => s.on('open', done))
      s.send(hello({ party: link, who: who(1) }))
      await new Promise(done => s.once('message', done))
      const b = await come(2, link)
      assert.ok(!leads(b))
      waits.length = 0
      if (last) s.send(last)
      s.close()
      await until(() => waits.length, 'the relay to wait for them')
      await directory(url) // the relay has answered since, and would have told them by now
      assert.deepEqual([waits.length, leads(b)], [1, false])
      waits[0].end()
      await until(() => leads(b), 'the next to lead')
      return waits[0].ms
    }
  assert.equal(await gone('z'), brief)
  assert.equal(await gone(''), grace)
  assert.ok(DEFAULTS.brief < DEFAULTS.grace)
  assert.equal(r.parties.size, 2)
})
test('a leader who never opens a world is given up, so that the others are not left waiting', async t => {
  const { come } = await party(t, { moving: 300 }),
    a = await come(1),
    b = await come(2)
  await until(() => leads(b), 'the next to lead')
  // Their line is closed first, but it is another one, so word of that may come later.
  await until(() => a.over, 'the end')
})
test('somebody who leaves makes room, and can come back while there is some', async t => {
  const { r, come, enter, many } = await party(t),
    [, b] = await many(4)
  b.line.leave()
  b.wire!.close()
  await until(() => [...r.worlds.values()][0].guests.size === 2, 'the place')
  const back = await enter(await come(2), 2)
  assert.deepEqual([back.line.state.nth, back.line.state.me], [0, 5])
  assert.equal((await come(6)).line.state.nth, 1)
})
test('whoever the leader sends away stays out, on every island and under every leader', async t => {
  const { url, enter, many } = await party(t),
    [a, b, c] = await many(3)
  await until(() => a.wires.length === 2, 'both')
  a.wires[0].bar!()
  await until(() => b.over && b.lost, 'them to go')
  assert.equal(b.lost, 'removed')
  const again = () => raw(url, hello({ who: who(2) }))
  assert.equal(await again(), CLOSED.away)
  assert.equal(await raw(url, hello({ who: who(2), key: b.line.key })), CLOSED.away)
  a.line.move('desert')
  await until(() => c.line.state.island === 'desert', 'the move')
  assert.equal(await again(), CLOSED.away)
  a.line.leave()
  await until(() => leads(c), 'the next leader')
  await enter(c)
  assert.equal(await again(), CLOSED.away)
  assert.match(String(await raw(url, hello({ who: who(9) }))), /^w/, 'somebody else in their house may come')
})
test('when the last has gone the party is forgotten, and the link begins another', async t => {
  const { r, come, many } = await party(t),
    [a, b] = await many(2)
  b.line.leave()
  a.line.leave()
  a.door!.close()
  await until(() => !r.parties.size && !r.worlds.size, 'nothing to be left')
  const c = await come(3, LINK, 'desert')
  assert.ok(leads(c))
  assert.deepEqual([c.line.state.island, c.line.state.me], ['desert', 1])
})
test('ids that could be guessed are refused, and there is an end to how many parties there are', async t => {
  const { url, r, come } = await party(t, { parties: 3, worldsPerAddress: 2 })
  for (const link of ['', 'short', 'x'.repeat(41), 'UPPER'.repeat(5), `${LINK}\n`, 7, null, {}])
    assert.equal(await raw(url, hello({ party: link })), CLOSED.nonsense)
  for (const island of ['', 'Big Island', 'x'.repeat(41), 7])
    assert.equal(await raw(url, hello({ island })), CLOSED.nonsense)
  assert.equal(r.parties.size, 0)
  await come(1)
  await come(2, LINK.replace('k', 'a'))
  await assert.rejects(come(3, LINK.replace('k', 'b')), /busy/)
  assert.equal((await come(4)).line.state.nth, 0, 'those that it knows go on')
})
test('a world of a party counts like any other, and is on no list by itself', async t => {
  const { url, enter, come } = await party(t, { worldsPerAddress: 1 })
  await enter(await come(1))
  assert.deepEqual((await directory(url)).open, [])
  await assert.rejects(open(url), /busy/)
})
test('somebody who comes by the code of its world takes a place, but does not belong to the party', async t => {
  const { url, come, many } = await party(t),
    [a, b] = await many(2),
    code = a.line.state.code!
  const stranger = await call(url, code, who(7))
  const d = await come(4)
  assert.equal(d.line.state.nth, 0)
  assert.equal((await come(5)).line.state.nth, 1, 'four are there')
  await assert.rejects(call(url, code, who(8)), /full/, 'and the place of whoever is still loading is kept')
  let lost = false
  stranger.closed = () => {
    lost = true
  }
  a.line.move('desert')
  await until(() => lost && b.lost, 'the world to close')
})
test('a member who talks without end is shown out', async t => {
  const { come } = await party(t),
    a = await come(1)
  for (let i = 0; i < 60; i++) a.line.move('desert')
  await until(() => a.over, 'an end')
})
test('the leader hands the party to somebody in it, who leads on the same island, with the old leader next in line', async t => {
  const { r, come, enter, many } = await party(t),
    [a, b, c] = await many(3)
  await until(() => a.wires.length === 2, 'both')
  a.line.move('desert')
  await until(() => c.line.state.island === 'desert', 'the move')
  await enter(a)
  await enter(b, 2)
  await enter(c, 3)
  await until(() => a.wires.length === 4, 'both again')
  // The third to come, and not the next in line.
  a.wires[3].lead!()
  await until(() => leads(c) && b.lost, 'the new leader')
  assert.deepEqual([c.line.state.island, c.line.state.code, a.line.state.lead], ['desert', null, c.line.state.me])
  assert.equal(r.worlds.size, 0, 'the world of the one who led has closed')
  assert.ok(!a.over && !b.over && !c.over, 'and nobody has left the party')
  await enter(c)
  await enter(a, 1)
  await enter(b, 2)
  await until(() => c.wires.length === 2, 'the others')
  assert.equal(r.worlds.size, 1)
  // Whoever comes now hears who leads.
  const d = await come(4)
  assert.equal(d.line.state.lead, c.line.state.me)
  // If the new leader goes, it is the old leader's again.
  c.line.leave()
  await until(() => leads(a), 'the old leader again')
  assert.equal(r.parties.size, 1)
})
test('nobody is made leader who is in the world without being of the party', async t => {
  const { r, url, many } = await party(t),
    [a, b] = await many(2)
  // Somebody comes by the code of the world, and is in it without being of the party.
  const stray = await call(url, a.line.state.code!, who(7))
  t.after(() => stray.close())
  await until(() => a.wires.length === 2, 'both')
  a.wires[1].lead!()
  await new Promise(done => setTimeout(done, 300))
  assert.ok(leads(a) && a.line.state.code && a.line.state.island === 'island')
  assert.equal(r.worlds.size, 1)
  // The one who is of it can be.
  a.wires[0].lead!()
  await until(() => leads(b), 'the member to lead')
})
test('a member whose page loads again has their place in a full world, and the old page gives it up', async t => {
  const { r, url, many } = await party(t),
    [, b] = await many(4),
    [w] = [...r.worlds.values()]
  assert.equal(w.guests.size, 3)
  const again = await call(url, w.code, who(2), b.line.key)
  t.after(() => again.close())
  await until(() => b.lost, 'the old page to hear')
  assert.equal(w.guests.size, 3)
})
