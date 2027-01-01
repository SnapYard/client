// A whole crew in one process: the Green Isle host, the owner's page and the pages of up to three friends, with a clock that
// goes only when the test says so. Everything between them crosses the wire as text.
import { hosting } from '../../tests/ends.ts'
import { Temple, TEMPLE_RULES } from '../../src/net/temple.ts'
import { preset } from '../sim/parts.mjs'

// Both games bring the same physics. The hosts have to stand before the adventure starts it again for itself.
const spare = Array.from({ length: 16 }, () => hosting())
const { Link } = await import('../client/link.mjs')

let clock = 1000
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true })
globalThis.addEventListener ??= () => {}
globalThis.window ??= {}

export const HZ = 120
export const saved = (progress, more = {}) => ({
  seed: 5,
  name: 'Pip',
  design: preset(progress < 3 ? (progress ? 'dino' : 'mouse') : 'dragon'),
  progress,
  charged: false,
  forms: { 0: preset('mouse'), 1: preset('dino'), 3: preset('dragon') },
  scout: preset('mouse'),
  ...more,
})
function page(port) {
  const seen = { infos: [], events: [], errors: [], closed: [], drawn: [], own: [] }
  window.frameElement = { snapyardPassage: port }
  const link = new Link({
    info: i => seen.infos.push(i),
    event: e => seen.events.push(e),
    error: e => seen.errors.push(e),
    closed: code => seen.closed.push(code),
  })
  return { link, seen }
}
export async function crew(progress, friends = 3, more) {
  const h = spare.pop(),
    gate = (h.host.side.temple = new Temple({ host: h.host, guest: null })),
    callers = []
  for (let i = 0; i < friends; i++) {
    const c = h.call()
    h.greet(c, 'V' + i, { heart: TEMPLE_RULES })
    c.say({ k: 'ready' })
    callers.push(c)
  }
  gate.cross(true)
  const open = async record => {
    const owner = page(gate.port())
    await owner.link.start(record)
    return owner
  }
  const it = { h, gate, callers, friends: [], bytes: 0, count: {}, owner: await open(saved(progress, more)) }
  it.say = (i, data) => callers[i].say({ k: 'temple', turn: gate.turn, data })
  for (const [i] of callers.entries()) {
    let hear
    const friend = page({
      id: i + 1,
      attach: f => (hear = f),
      detach() {},
      send: d => it.say(i, d),
      name: () => 'V' + i,
    })
    friend.hear = m => hear(m)
    await friend.link.start()
    it.friends.push(friend)
    it.say(i, { kind: 'hello' })
  }
  /** What has been sent since the last time, counted and brought to whoever it was for. */
  it.post = () => {
    for (const { to, m } of h.sent.splice(0)) {
      const text = JSON.stringify(m),
        kind = m.k === 'temple' ? m.data.kind : m.k,
        tally = (it.count[kind] ??= { n: 0, bytes: 0 })
      it.bytes += text.length * to.length
      tally.n++
      tally.bytes += text.length * to.length
      if (m.k === 'temple') for (const n of to) it.friends[n - 1]?.hear(JSON.parse(text).data)
    }
  }
  it.post()
  it.here = i => h.host.guests.has(i + 1)
  it.reload = async record => (it.owner = await open(record))
  /** Seconds go by. `each` is told how many ticks have gone. */
  it.run = (seconds, each = () => {}, walk = { x: 0, z: 0, yaw: 0 }) => {
    for (let n = 0; n < seconds * HZ; n++) {
      clock += 1000 / HZ
      if (n % 4 === 0) h.beat(1)
      each(n)
      it.owner.link.tick(1 / HZ, walk)
      it.post()
      for (const f of it.friends) f.seen.drawn[0] = f.link.tick(1 / HZ, f.walk ?? walk)
    }
  }
  it.clear = () => {
    it.bytes = 0
    it.count = {}
  }
  it.act = (type, args) => it.owner.link.act(type, args)
  it.bench = () => it.owner.link.sim.bench
  return it
}
