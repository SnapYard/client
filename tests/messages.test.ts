// What each kind of message has in it, both ways. Players may have pages of different ages, so whoever changes what is said here changes
// it for a page that does not know: change the list below, and say in the pull request whether an older page would misunderstand it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { startLook } from '../src/core/look.ts'
import { Temple, TEMPLE_RULES } from '../src/net/temple.ts'
import { brick, hosting, kindOf, startOf, still, visiting } from './ends.ts'

/** What is in a message, in the order it is written. */
const shape = (m: object) => Object.keys(m).join(' ')
/** Every kind among these, with what each has in it. */
function shapes(all: { m: object }[]) {
  const out: Record<string, string> = {}
  for (const { m } of all) if (!Array.isArray(m)) out[kindOf(m as never)] = shape(m)
  return out
}
/** Somebody comes, is refused something, and something is built. */
function visited(island: string, more?: (w: ReturnType<typeof hosting>) => void) {
  const w = hosting(island),
    bo = w.join('Bo')
  w.beat(3)
  bo.say({ k: 'act', n: 1, a: { do: 'undo' } })
  brick(w.sim)
  w.sim.emotes.start(0, 'wave', 0, 0)
  more?.(w)
  w.beat(12)
  w.host.close()
  return { w, bo, said: shapes(w.sent) }
}
const COMMON = {
  start: 'k t patch worms at clips',
  people: 'k list',
  done: 'k n why',
  world: 'k t patch seen',
  emotes: 'k list',
}

test('what a host says', () => {
  const { w, said } = visited('island', v => {
    v.greet(v.call(), 'Old', { version: -1 })
    const cy = v.join('Cy')
    cy.say([1e4, 128, 77_777])
  })
  // Green Isle has the mountain, and says which rules hold inside it.
  assert.deepEqual(said, { ...COMMON, welcome: 'k heart id name island', no: 'k why', out: 'k' })
  assert.equal(shape(w.last('people')!.list[0]), 'id name look')
  assert.equal(shape(w.last('start')!.patch), 'gone parts edges groups opened solved ajar berthed')
})

test('what a host says of the mountain and of the companion', () => {
  const w = hosting(),
    gate = (w.host.side.temple = new Temple({ host: w.host, guest: null })),
    bo = w.call(),
    row = [1, 16, 3]
  w.greet(bo, 'Bo', { heart: TEMPLE_RULES })
  bo.say({ k: 'ready' })
  w.sim.companionPose = () => row
  w.beat(3)
  assert.deepEqual(w.nows().at(-1)!.m[6], row, 'after the eagles')
  gate.cross(true)
  const door = gate.port()
  door.attach(() => {})
  bo.say({ k: 'temple', turn: 1, data: { kind: 'hello' } })
  door.send({ kind: 'frame' })
  const said = shapes(w.sent)
  assert.equal(said.start, 'k turn t patch worms at clips')
  assert.equal(said.gate, 'k turn')
  assert.equal(said.temple, 'k turn data')
  w.host.close()
})

test('what a host says where there is a game', () => {
  assert.deepEqual(
    visited('training-ground', v => v.sim.battle!.news.push({ type: 'boom', at: new Vector3(), r: 1 })).said,
    {
      ...COMMON,
      welcome: 'k id name island',
      start: 'k t patch worms at clips fight place',
      fight: 'k s',
      tales: 'k t list',
    },
  )
  assert.deepEqual(visited('siege-isles', v => v.sim.match!.news.push({ type: 'phase' })).said, {
    ...COMMON,
    welcome: 'k id name island',
    start: 'k t patch worms at clips match',
    match: 'k s',
  })
  assert.deepEqual(visited('blitz-bay', v => v.sim.football!.ask(0, { do: 'kickoff' })).said, {
    welcome: 'k id name island',
    start: 'k t patch worms at clips football',
    people: 'k list',
    done: 'k n why',
    football: 'k s',
  })
  assert.deepEqual(visited('rivet-works', v => v.sim.engineering!.freight.version++).said, {
    ...COMMON,
    welcome: 'k works id name island',
    start: 'k t patch worms at clips engineering freight carried',
    dispatch: 'k freight',
    workshop: 'k s',
  })
})

test('where everything is: the time, builds, machines, worms, people and eagles, without what is empty at the end', () => {
  const w = hosting()
  w.join('Bo')
  w.beat()
  const [now] = w.nows()
  assert.equal(now.m[0], Math.round(w.sim.time * 1e4))
  assert.deepEqual(now.m.slice(1, 4), [0, 0, 0])
  assert.deepEqual(now.m[4], [
    [0, 1, 0, 5000, 0, 0, 0, 0, 0],
    // Of the guest nothing has been heard yet.
    (now.m[4] as number[][])[1],
  ])
  assert.deepEqual((now.m[5] as number[][])[0].length, 8)
  w.host.close()
  const desert = hosting('desert')
  desert.join('Bo')
  desert.beat()
  const [there] = desert.nows()
  assert.equal(there.m.length, 5, 'no eagles there, so nothing is said of them')
  assert.ok((there.m[3] as number[][]).every((r, i) => r.length === 8 && r[0] === i))
  desert.host.close()
})

test('what a guest says', async () => {
  const g = visiting()
  void g.net.enter()
  g.tell(startOf())
  g.net.wear(startLook())
  void g.net.ask({ do: 'undo' })
  g.me.stance = { ...still(), seat: 7 }
  g.net.tick(1)
  const battle = visiting('training-ground')
  await battle.enter(startOf('training-ground'))
  battle.run(0.1)
  battle.net.tick(1)
  assert.deepEqual(shapes([...g.said, ...battle.said]), { ready: 'k', look: 'k look', act: 'k n a', hands: 'k v' })
  assert.deepEqual(g.said.at(-1)!.m, [0, 128, 7], 'and where they are: their own time, and the stance')
})
