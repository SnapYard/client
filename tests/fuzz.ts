// Nonsense to send, the same again for the same seed, and what has to be true of a world whatever it was sent.
import assert from 'node:assert/strict'
import type { Sim } from '../src/core/sim.ts'

export type Dice = () => number
/** Numbers from 0 to 1 that depend on the seed alone. */
export function dice(seed: number): Dice {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}
export const pick = <T>(r: Dice, a: readonly T[]) => a[Math.floor(r() * a.length)]
const own = (text: string) => JSON.parse(text) as unknown
/** Values that are the wrong thing nearly everywhere. Made afresh each time, so that nobody can spoil them for the next. */
export const JUNK: (() => unknown)[] = [
  () => undefined,
  () => null,
  () => NaN,
  () => Infinity,
  () => -Infinity,
  () => -0,
  () => 0,
  () => 1e308,
  () => -1e308,
  () => 1e21,
  () => 9e15,
  () => 2 ** 31,
  () => 1e6,
  () => -1,
  () => 0.5,
  () => '',
  () => '1',
  () => 'length',
  () => 'map',
  () => '__proto__',
  () => 'constructor',
  () => 'toString',
  () => true,
  () => [],
  () => [null],
  () => [[[]]],
  () => [NaN, NaN, NaN],
  () => ['a', {}, []],
  () => [1e308, 1e308, 1e308],
  () => [0, 0, 0, 0],
  () => Array.from({ length: 300 }, (_, i) => i),
  () => ({}),
  () => ({ length: 3 }),
  // Nothing can be made of these: whoever takes one for a word or a number is thrown out.
  () => ({ toString: 1, valueOf: 1 }),
  () => own('{"__proto__":{"spoiled":1},"constructor":{"prototype":{"spoiled":1}}}'),
]
/** And a few that are only too big. */
export const HUGE: (() => unknown)[] = [
  () => 'x'.repeat(1e6),
  () => Array.from({ length: 1e6 }, () => 0),
  () => own(`${'['.repeat(3000)}${']'.repeat(3000)}`),
]

/** How many empty lists sit one inside the other here, and nothing else: 0 for anything but that. */
export function nested(v: unknown) {
  let n = 0
  for (; Array.isArray(v) && v.length < 2; v = (v as unknown[])[0]) {
    n++
    if (!v.length) return n
  }
  return 0
}
type Holder = Record<string, unknown>
const held = (v: unknown): v is Holder => !!v && typeof v === 'object' && Object.keys(v).length > 0
/** Some place inside a value: what holds it, and under which name. */
function somewhere(r: Dice, v: Holder): [Holder, string] {
  for (;;) {
    const key = pick(r, Object.keys(v)),
      next = v[key]
    if (!held(next) || r() < 0.3) return [v, key]
    v = next
  }
}
/** Changes a copy of something sound in one place. */
export function spoil(r: Dice, sound: unknown, junk: readonly (() => unknown)[] = JUNK): unknown {
  if (!held(sound)) return pick(r, junk)()
  const all = structuredClone(sound),
    [at, key] = somewhere(r, all),
    was = at[key],
    way = r()
  if (typeof was === 'number' && way < 0.35)
    at[key] = pick(r, [-was, was + 1, was - 1, was * 1000, was + (r() - 0.5) * 4, was + (r() - 0.5) * 400, was / 3])
  else if (way < 0.45)
    if (Array.isArray(at)) at.splice(Number(key), 1)
    else delete at[key]
  else if (way < 0.52 && !Array.isArray(at))
    at[pick(r, ['__proto__x', 'constructor', 'toString', 'length2', 'by', 'id'])] = pick(r, junk)()
  else if (way < 0.58 && Array.isArray(was)) was.push(pick(r, junk)())
  else if (way < 0.64 && Array.isArray(was) && was.length > 1) was.reverse()
  else at[key] = pick(r, junk)()
  return all
}
/** Every place in a value, as far as so many steps in, with something else put there. */
export function* everywhere(sound: unknown, put: () => unknown, deep = 3): Generator<unknown> {
  yield put()
  if (!held(sound) || !deep) return
  for (const key of Object.keys(sound).slice(0, 12))
    for (const v of everywhere(sound[key], put, deep - 1)) yield Object.assign(structuredClone(sound), { [key]: v })
}

const real = (v: number) => typeof v === 'number' && Number.isFinite(v)
/** Nothing in a world is nowhere, turned by nothing or going without end. */
export function sane(sim: Sim, why: () => string) {
  const at = (o: { x: number; y: number; z: number }) => real(o.x) && real(o.y) && real(o.z)
  for (const g of sim.build.groups) {
    const r = g.body.rotation()
    if (!at(g.body.translation()) || !at(g.body.linvel()) || !at(g.body.angvel()) || !at(r) || !real(r.w))
      assert.fail(`a build is nowhere after ${why()}`)
    if (Math.abs(Math.hypot(r.x, r.y, r.z, r.w) - 1) > 0.01) assert.fail(`a build has no way up after ${why()}`)
  }
  for (const p of sim.build.parts.values())
    for (const l of p.links)
      if (!at(l.pos) || !at(l.quat) || !real(l.quat.w)) assert.fail(`a piece is nowhere after ${why()}`)
  const bodies = [sim.character, ...sim.others.values(), ...(sim.battle?.heroes.map(h => h.body!) ?? [])]
  for (const c of bodies)
    if (!at(c.pos) || !at(c.vel) || !real(c.yaw)) assert.fail(`somebody is nowhere after ${why()}`)
  for (const w of sim.worms.list) if (!at(w.head) || !real(w.yaw)) assert.fail(`a worm is nowhere after ${why()}`)
  for (const e of sim.eagles.list) if (!at(e.pos) || !real(e.yaw)) assert.fail(`an eagle is nowhere after ${why()}`)
  if (!real(sim.time)) assert.fail(`time is gone after ${why()}`)
}
const plain = Object.getOwnPropertyNames(Object.prototype).join(),
  lists = Object.getOwnPropertyNames(Array.prototype).join()
/** What everything in the page is made from is as it was. */
export function untouched(why: () => string) {
  if (Object.getOwnPropertyNames(Object.prototype).join() !== plain) assert.fail(`all objects changed after ${why()}`)
  if (Object.getOwnPropertyNames(Array.prototype).join() !== lists) assert.fail(`all lists changed after ${why()}`)
}
/** Something that was sent, short enough to read. Lists deep inside each other are only counted: writing them needs too much stack. */
export function shown(v: unknown) {
  const text =
    JSON.stringify(v, (_, x: unknown) =>
      typeof x === 'number' && !Number.isFinite(x)
        ? String(x)
        : nested(x) > 40
          ? `${nested(x)} lists inside each other`
          : Array.isArray(x) && x.length > 40
            ? `${x.length} of ${JSON.stringify(x[0])}`
            : typeof x === 'string' && x.length > 60
              ? `${x.slice(0, 20)}… ${x.length} letters`
              : x,
    ) ?? String(v)
  return text.length > 900 ? `${text.slice(0, 900)}…` : text
}
