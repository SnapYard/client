// What moves in one step of a world, for whoever runs it and for a guest who copies it, and in which order.
// `Sim.step` and `Sim.copy` are two lists that have to agree. A thing that is only in the first works alone and stands still for every
// guest. So each call of each is counted here, on every island, and what only one side does is written down with the reason.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { ISLANDS } from '../src/core/island.ts'
import { Other } from '../src/core/other.ts'
import { Sim, type Mirror } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STEP } from '../src/core/units.ts'

await RAPIER.init()

/** One step of whoever runs the world, in order. */
const HOST = [
  'terrain.ensure',
  'terrain.trim',
  'fixtures.update',
  'vehicles.update',
  'garage.step',
  'berths.step',
  'battle.step',
  'match.of', // by `match.home`: where our figure comes back to
  'homeward.step',
  'character.update',
  'others.step',
  'terrain.isSoft',
  'worms.step',
  'eagles.step',
  'physics.step',
  'build.impacts',
  'match.step',
  'engineering.step',
  'emotes.step',
  'puzzles.step',
  'courses.step',
]
/** One step of a guest, in order. */
const GUEST = [
  'terrain.ensure',
  'terrain.trim',
  'mirror.step',
  'fixtures.update',
  'puzzles.step',
  'vehicles.follow',
  'garage.step',
  'berths.step',
  'others.step',
  'match.of',
  'homeward.step',
  'character.update',
  'worms.step',
  'eagles.step',
  'courses.step',
  'physics.step',
]
/** What a guest does not do, and how it gets to see the outcome. */
const HOST_ALONE: Record<string, string> = {
  'vehicles.update': 'machines drive in the host’s world. A guest’s only follow: vehicles.follow',
  'battle.step': 'the host fights the battle. BattleGuest does what a copy needs, from mirror.step',
  'terrain.isSoft': 'looks for what lures worms, and only the host’s worms decide where to go',
  'build.impacts': 'only a real collision breaks anything. A guest is sent what broke',
  'match.step': 'the host is the referee. A guest runs its clock and its shots from mirror.step',
  'engineering.step': 'the host runs the tests at the benches. A guest watches them from mirror.step',
  'emotes.step': 'the host says when an emote is over',
  'football.step': 'the host plays the football, and sends the field',
}
/** What only a guest does. */
const GUEST_ALONE: Record<string, string> = {
  'mirror.step': 'takes in what the host has said',
  'vehicles.follow': 'turns wheels and fans as the host says, in place of vehicles.update',
}
/** What an island must have before a call is made there. A call that is not here is made on every island. */
const NEEDS: Record<string, (sim: Sim) => unknown> = {
  'fixtures.update': s => s.engineering,
  'engineering.step': s => s.engineering,
  'battle.step': s => s.battle,
  'match.step': s => s.match,
  'match.of': s => s.match,
  'terrain.isSoft': s => s.worms.list.length,
  'worms.step': s => s.worms.list.length,
  'eagles.step': s => s.eagles.list.length,
}
const FRIENDS = 2

/** A world with two friends in it, run here or copied from a host who says nothing. */
function world(island: string, guest: boolean) {
  const sim = new Sim(RAPIER, new Terrain(island)),
    heard: string[] = [],
    from: Mirror = {
      step: () => {},
      worm: (w, n) => {
        assert.equal(w, sim.worms.list[n])
        heard.push(`worm ${n}`)
        return null
      },
      eagle: (e, n, dt) => {
        assert.deepEqual([e, dt], [sim.eagles.list[n], STEP])
        heard.push(`eagle ${n}`)
      },
    }
  for (let id = 1; id <= FRIENDS; id++) sim.others.set(id, new Other(sim.build, id))
  if (guest) sim.mirror = from
  return { sim, heard }
}
/** Writes down each method that the step itself calls on a part of the world. What those call in their turn is their own business. */
function watch(sim: Sim) {
  const calls: { name: string; args: unknown[] }[] = []
  let inside = 0
  const listen = (part: string, it: object) => {
    const names = new Set<string>()
    for (let o = it; o !== Object.prototype; o = Object.getPrototypeOf(o))
      for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(o)))
        if (k !== 'constructor' && typeof d.value === 'function') names.add(k)
    for (const k of names) {
      const own = Reflect.get(it, k) as (...a: unknown[]) => unknown
      const heard = (...args: unknown[]) => {
        if (!inside) calls.push({ name: `${part}.${k}`, args })
        inside++
        try {
          return own.apply(it, args)
        } finally {
          inside--
        }
      }
      Object.defineProperty(it, k, { value: heard, configurable: true, writable: true })
    }
  }
  for (const [part, it] of Object.entries(sim))
    if (it && typeof it === 'object' && !(it instanceof Map || it instanceof Set)) listen(part, it)
  for (const o of sim.others.values()) listen('others', o)
  return calls
}
/** One step that also does what is done every tenth and every 1200th. */
function step(island: string, guest: boolean) {
  const { sim, heard } = world(island, guest)
  sim.steps = 1200
  const calls = watch(sim)
  sim.step()
  assert.equal(sim.steps, 1201)
  return { sim, heard, calls, names: calls.map(c => c.name) }
}
const once = (names: string[]) => names.filter((n, i) => n !== names[i - 1])
const count = (names: string[], name: string) => names.filter(n => n === name).length

test('what moves for whoever runs the world moves for a guest too, or it is written here why not', () => {
  for (const { id } of ISLANDS) {
    const host = step(id, false).names,
      guest = step(id, true).names
    for (const n of new Set(host))
      assert.ok(
        guest.includes(n) || HOST_ALONE[n],
        `On ${id}, ${n} is called in a step of the host and not in a guest’s: there it stands still. If it moves figures or carries them, ` +
          `call it in Sim.figures (src/core/sim.ts), which both run. Otherwise call it in Sim.copy too. If a guest gets to see it in ` +
          `another way, add it to HOST_ALONE in this test, and say how`,
      )
    for (const n of new Set(guest))
      assert.ok(
        host.includes(n) || GUEST_ALONE[n],
        `On ${id}, ${n} is called in a guest’s step and not in the host’s. Call it in Sim.step too, or add it to GUEST_ALONE in this test ` +
          `with the reason`,
      )
    for (const n of Object.keys(HOST_ALONE))
      assert.ok(!guest.includes(n), `${n} is not the host’s alone: a guest does it`)
    for (const n of Object.keys(GUEST_ALONE))
      assert.ok(!host.includes(n), `${n} is not a guest’s alone: the host does it`)
  }
})
test('a step does everything once, in the order written here', () => {
  const seen = new Set<string>()
  for (const { id, football } of ISLANDS) {
    if (football) continue
    for (const guest of [false, true]) {
      const { sim, names } = step(id, guest),
        side = guest ? 'guest' : 'host',
        all = guest ? GUEST : HOST
      assert.deepEqual(
        once(names),
        all.filter(n => !(n in NEEDS) || NEEDS[n](sim)),
        `the step of a ${side} on ${id}. A new call goes in the lists HOST and GUEST above, where it is made`,
      )
      for (const n of new Set(names)) {
        seen.add(n)
        // Ground is laid and looked at for each figure, and for whatever is loose.
        if (n !== 'terrain.ensure' && n !== 'terrain.isSoft')
          assert.equal(count(names, n), n === 'others.step' ? FRIENDS : 1, `${n} in the step of a ${side} on ${id}`)
      }
      assert.ok(guest ? count(names, 'terrain.ensure') === 1 : count(names, 'terrain.ensure') >= 1 + FRIENDS)
    }
  }
  assert.deepEqual(
    [...new Set([...HOST, ...GUEST])].filter(n => !seen.has(n)),
    [],
    'no island makes these calls',
  )
})
test('ground is laid at every tenth step, and cleared away at every 1200th', () => {
  for (const guest of [false, true]) {
    const { sim } = world('island', guest),
      calls = watch(sim),
      at = (n: number) => {
        calls.length = 0
        sim.steps = n
        sim.step()
        return ['terrain.ensure', 'terrain.trim'].map(name => calls.some(c => c.name === name))
      }
    assert.deepEqual(
      [at(7), at(10), at(1200)],
      [
        [false, false],
        [true, false],
        [true, true],
      ],
    )
  }
})
test('a field of football is played by its host, and a guest’s only keeps time', () => {
  const { id } = ISLANDS.find(i => i.football)!
  assert.deepEqual(step(id, false).names, ['football.step'])
  assert.deepEqual(step(id, true).names, [])
})
test('only a host’s worms are lured, and a guest asks where each worm and eagle is', () => {
  const lures = (guest: boolean) => {
    const { sim, heard } = world('desert', guest),
      calls = watch(sim),
      c = sim.character
    // Running over loose sand, for as long as it takes to come to speed.
    sim.terrain.ensure(140, 140, 30)
    c.teleport(c.pos.clone().set(140, sim.terrain.heightAt(140, 140) + 0.05, 140))
    assert.ok(sim.terrain.isSoft(140, 140))
    sim.input.z = -1
    sim.input.run = true
    for (let i = 0; i < 20; i++) sim.step()
    const last = calls.findLast(x => x.name === 'worms.step')!
    return { sim, heard, lures: last.args[1] as unknown[] }
  }
  const host = lures(false),
    guest = lures(true)
  assert.deepEqual([host.lures.length, host.heard], [1, []])
  assert.equal(host.lures[0], host.sim.character.pos)
  assert.deepEqual(guest.lures, [])
  assert.equal(guest.heard.length, 20 * guest.sim.worms.list.length)
  const bird = step('island', true)
  assert.deepEqual(
    bird.heard,
    bird.sim.eagles.list.map((_, n) => `eagle ${n}`),
  )
})
