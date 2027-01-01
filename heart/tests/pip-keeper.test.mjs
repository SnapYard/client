import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packPet, unpackPet } from '../sim/visitor.mjs'
import { returning, fitIssue } from '../client/yard-keeper.mjs'
import { demoPassport } from '../client/yard-book.mjs'
import { archive, storeArchive } from '../client/archive.mjs'
import { activeSlot, swapRun } from '../client/progress.mjs'
import { starter } from '../sim/trials.mjs'
import { teachExample } from '../sim/examples.mjs'
import { feel } from '../sim/personality.mjs'
import { Moments } from '../sim/yard-lessons.mjs'
import { signature, point } from '../sim/parts.mjs'
import { creature } from './builders.mjs'
import { meadow, gap } from './meadow.mjs'

const call = { mask: 18, site: 'greeting' }

function earnedHeart(progress = 5) {
  const scout = creature({ legs: 4 })
  const hauler = creature({ scale: 1, legs: 4, weight: 1, tail: 1 })
  const active = creature({ scale: 2, legs: 4, wing: 5.8 })
  return {
    progress,
    active,
    forms: { 0: scout, 1: hauler, 3: active },
    inStep: true,
    identity: { name: 'Mochi', seed: 37 },
  }
}
function memory(raw = earnedHeart()) {
  const items = new Map()
  const db = {
    getItem: k => items.get(k) ?? null,
    setItem: (k, v) => {
      items.set(k, v)
    },
    removeItem: k => items.delete(k),
  }
  if (raw) db.setItem(activeSlot(db), JSON.stringify(raw))
  return db
}
const peek = db => JSON.parse(db.getItem(activeSlot(db)))
const current = b => b.forms[b.pick]

test('The Heart unlocks on graduation. The practice shelf, lessons and put-away switch are separate.', () => {
  for (let progress = 0; progress <= 4; progress++) {
    const data = earnedHeart(progress),
      db = memory(data)
    assert.equal(returning(db), null)
    const sample = returning(db, true)
    assert.equal(sample.rename(current(sample).id, 'Mango'), '')
    assert.equal(sample.learn(call, 0).goal, 0)
    assert.equal(sample.log.putAway(true), '')
    assert.deepEqual(peek(db), data)
    const fresh = returning(db, true)
    assert.equal(current(fresh).name, 'Mango')
    assert.ok(fresh.log.away)
    assert.equal(fresh.who.story.lessons.at(-1).site, 'greeting')
    assert.equal(current(returning(db, true, 'side')).name, 'Pup')
  }
})
test('A saved draft can be finished later. Rebuilds retain the source, voice and memories. Switching and putting away are separate.', () => {
  const db = memory(),
    b = returning(db)
  const original = peek(db)
  assert.equal(current(b).name, 'Flyer')
  const bird = current(b).id
  assert.equal(b.store(starter(), 'Egg'), '')
  const draft = b.shelf.find(r => r.name === 'Egg')
  assert.match(draft.issue, /leg/)
  assert.ok(b.select(draft.id))
  assert.equal(b.store(creature({ legs: 1 }), 'egg').length > 0, true)
  assert.equal(current(b).id, bird)
  assert.equal(b.remove(draft.id), '')
  assert.ok(b.store({ ...starter(), cells: [...starter().cells, point(0, 0, 0)] }, 'Bad'))
  const one = creature({ legs: 1 }),
    id = signature(one)
  assert.equal(b.store(one, 'Juno'), '')
  assert.equal(b.select(id), '')
  assert.ok(b.remove(id))
  assert.equal(b.rename(id, 'Sunny'), '')
  const learned = b.learn(call, 0)
  assert.ok(learned.expected)
  assert.equal(b.log.putAway(true), '')
  assert.equal(typeof b.learn(call, 1), 'string')
  const next = returning(db)
  assert.equal(current(next).name, 'Sunny')
  assert.equal(next.who.name, 'Mochi')
  assert.equal(next.who.seed, 37)
  assert.deepEqual(next.who.personality, learned.expected)
  assert.deepEqual(peek(db).active, original.active)
  assert.deepEqual(peek(db).forms, original.forms)
  assert.ok(next.log.away)
  assert.ok(!returning(db, false, 'other').log.away)
  assert.equal(next.select(bird), '')
  assert.ok(next.log.away)
  assert.equal(next.log.putAway(false), '')
  assert.equal(current(returning(db)).id, bird)
  assert.equal(returning(db).forms.length, 4)
})
test('Deleting a gate-winning body never rewrites its achievement, nor does an old temple tab resurrect it.', () => {
  const db = memory()
  const b = returning(db)
  const scout = b.forms.find(r => r.name === 'Scout')
  assert.equal(b.rename(scout.id, 'Wren'), '')
  const before = archive(db)
  assert.equal(b.remove(scout.id), '')
  assert.ok(storeArchive(db, before))
  const after = archive(db)
  assert.equal(after.progress, 5)
  assert.equal(signature(after.identity.forms[0]), scout.id)
  assert.ok(!returning(db).shelf.some(r => r.id === scout.id))
  assert.ok(storeArchive(db, after))
  const fresh = returning(db)
  assert.ok(!fresh.forms.some(r => r.id === scout.id))
  assert.equal(fresh.store(scout.design, 'Rebuilt'), '')
  assert.equal(returning(db).forms.filter(r => r.id === scout.id).length, 1)
})
test('Stale windows and failed writes never overwrite the owner’s other progress.', () => {
  const db = memory(),
    a = returning(db),
    b = returning(db)
  const saved = a.learn(call, 0)
  const old = peek(db)
  assert.match(b.rename(current(b).id, 'Oops'), /another tab/)
  assert.match(b.learn(call, 1), /another tab/)
  assert.match(b.select(b.forms.at(-1).id), /another tab/)
  assert.deepEqual(peek(db), old)
  assert.equal(swapRun(db, archive(db)), '')
  assert.equal(returning(db), null)
  assert.match(a.learn(call, 1), /another tab/)
  assert.equal(swapRun(db, archive(db), true), '')
  const restored = returning(db)
  assert.deepEqual(restored.who.personality, saved.expected)
  db.setItem = () => {
    throw new Error('full')
  }
  assert.match(restored.rename(current(restored).id, 'Lost'), /storage/)
  assert.match(restored.log.putAway(true), /storage/)
  assert.equal(restored.log.away, false)
  assert.match(restored.learn(call, 1), /storage/)
  assert.deepEqual(restored.who.personality, saved.expected)
  assert.equal(current(restored).name, 'Flyer')
})
test('Old advice remains in the book after training at home. Replacing a temple example cannot erase or double-learn the home lesson.', () => {
  const db = memory()
  function lesson(level, choice) {
    const book = archive(db),
      who = book.identity
    Object.assign(who, teachExample({ ...who, who }, level, choice))
    assert.ok(storeArchive(db, book))
    return archive(db).identity
  }
  lesson(0, 'bold')
  lesson(2, 'friendly')
  const b = returning(db),
    net = b.learn(call, 0).expected
  assert.equal(net.count, 3)
  const after = archive(db).identity
  assert.equal(after.examples.settled, 2)
  assert.equal(after.story.lessons.at(-1).site, 'greeting')
  assert.deepEqual(after.examples.base, net)
  const one = lesson(3, 'bold')
  assert.equal(one.personality.count, 4)
  const two = lesson(3, 'curious')
  assert.equal(two.personality.count, 4)
  assert.equal(two.examples.settled, 2)
  assert.equal(two.examples.rows.length, 3)
  assert.ok(two.story.lessons.some(q => q.site === 'greeting'))
  assert.equal(lesson(0, 'curious').personality.count, 5)
  assert.equal(lesson(0, 'cautious').personality.count, 5)
  assert.equal(returning(db).who.story.lessons.filter(q => q.site === 'greeting').length, 1)
})
test('One example changes a real greeting on the same body, and a correction changes it back.', () => {
  const b = returning(memory(), true)
  for (const goal of [0, 1]) {
    const taught = b.learn(call, goal)
    assert.ok(goal ? feel(taught.expected, 18).values[3] > 0.69 : feel(taught.expected, 18).values[3] < 0.31)
    const m = meadow(current(b).design, taught.expected)
    try {
      m.start(0, -2.8)
      m.run(0.29)
      assert.equal(m.pet.life.activity, goal ? 'follow' : 'peek')
      assert.equal(m.pet.life.moments.recent[0].site, 'greeting')
      m.run(1.2)
      assert.equal(m.pet.life.activity, 'follow')
      assert.ok(gap(m.you, m.position()) < 2.65)
    } finally {
      m.world.free()
    }
  }
})
for (const { design, name } of demoPassport().forms)
  test(name + ' explores, pauses to look, and responds to the whistle', t => {
    const { pet, you, run, start, world, position } = meadow(design, demoPassport().who.personality)
    t.after(() => world.free())
    start(0, -1)
    run(0.6)
    pet.life.roam.start()
    let far = 0,
      flew = false
    const steps = new Set()
    run(20, p => {
      const d = gap(p, you)
      assert.ok(Number.isFinite(d) && d < 13)
      far = Math.max(far, d)
      steps.add(pet.life.activity)
      flew ||= pet.fly
    })
    assert.ok(steps.has('roam') && steps.has('look'))
    assert.ok(pet.life.moments.recent.some(o => o.site === 'outings'))
    assert.ok(far > 4)
    assert.equal(flew, name === 'Dragon')
    pet.whistle()
    assert.ok(!pet.life.roam.active)
    run(5)
    assert.ok(gap(you, position()) < 2.1)
    pet.life.roam.start()
    pet.life.stay()
    assert.ok(!pet.life.roam.active && pet.wait)
  })
function orchard() {
  const a = { cells: [point(0, 0, 0, 'heart')], unit: 0.28 }
  for (let z = -4; z <= 4; z++) for (let x = -5; x <= 5; x++) if (x || z) a.cells.push(point(x, 0, z))
  for (const x of [-4, 4])
    for (let z = -3; z <= 3; z++) a.cells.push(point(x, -1, z, 'leg', Math.abs(z) === 3 || z === 0 ? 1.45 : 1.5))
  for (let x = -2; x <= 2; x++) for (let z = -1; z <= 1; z++) a.cells.push(point(x, 1, z))
  return a
}
test('A visitor sees all 128 bricks and all 14 legs on a body with mixed joints', t => {
  const body = orchard()
  assert.equal(fitIssue(body), '')
  const m = meadow(body)
  t.after(() => m.world.free())
  m.start(0, -3)
  m.run(1)
  const frame = packPet(m.pet, 31, true)
  assert.ok(frame.length <= 900)
  const loaded = unpackPet(frame)
  assert.equal(loaded.pet.feet.length, 14)
  assert.equal(signature(loaded.info.design), signature(body))
  const compact = packPet(m.pet, 31, false)
  assert.equal(unpackPet(compact).pet.feet.length, 14)
  assert.equal(unpackPet(frame.with(6, 15)), undefined)
})

test('Advice follows shared experiences, including actual detours. Standing still is not a walk.', () => {
  const m = new Moments()
  const l = { elapsed: 0, h: { called: 0 }, roam: {}, fetch: {}, company: {} }
  m.sense(l, 2, false, false)
  assert.equal(m.recent.length, 0)
  const went = (site, mask) => {
    l.elapsed += 0.5
    m.sense(l, mask, !!(mask & 32), !!(mask & 16) && !l.h.called)
    assert.equal(m.recent[0].site, site)
    assert.equal(m.recent[0].mask, mask)
  }
  went('walks', 34)
  went('obstacle', 38)
  went('neighbors', 18)
  l.h.called = 1
  went('greeting', 18)
  l.h.called = 0
  l.roam.active = true
  went('outings', 2)
  l.company.investigation = true
  went('building', 3)
  l.fetch.active = true
  went('wheels', 3)
  l.fetch.held = true
  m.sense(l, 34, true, false)
  assert.equal(new Set(m.recent.map(r => r.site)).size, 7)
  assert.equal(m.recent[0].mask, 3)
})

// Same seed, body, direction and terrain. Replay both branches from disk
// rather than comparing scores on the neural-network graphic.
function repeat(site, mask, check) {
  return [0, 1].map(goal => {
    const db = memory()
    const learned = returning(db, true).learn({ site, mask }, goal)
    const { who, forms } = returning(db, true)
    assert.deepEqual(who.personality, learned.expected)
    const yard = meadow(forms[0].design, who.personality)
    try {
      yard.pet.identity.seed = who.seed
      yard.start(0, -2.4)
      yard.run(0.45)
      yard.pet.called = 0
      return check(yard)
    } finally {
      yard.world.free()
    }
  })
}
test('The same Pup changes following distance, detour speed and outings after everyday lessons', () => {
  const [solo, near] = repeat(
    'walks',
    34,
    ({ pet, position, you }) => pet.life.intend(position(), you, 0, true, []).stop,
  )
  assert.ok(solo > near + 0.2)
  const [slow, quick] = repeat('obstacle', 6, ({ pet, position, you }) => {
    pet.route.state = 'detour'
    return pet.life.intend(position(), you, 0, false, []).cap
  })
  assert.ok(quick > slow + 0.08)
  const [short, long] = repeat('outings', 2, ({ pet, run, you }) => {
    pet.life.roam.start()
    let far = 0
    run(8, p => {
      far = Math.max(far, gap(you, p))
    })
    return far
  })
  assert.ok(long > short + 1)
})
test('Both fetch lessons return a real wheel. Cheering the chase brings it home sooner.', () => {
  const [slow, fast] = repeat('wheels', 3, ({ pet, run, you }) => {
    pet.life.throw(you, 0.15, -0.15)
    let pickup, home
    assert.ok(
      run(17, (_, t) => {
        if (pet.life.fetch.held) pickup ??= t
        if (pet.life.fetch.returns) {
          home = t
          return true
        }
      }),
    )
    return { pickup, home }
  })
  assert.ok(fast.pickup < slow.pickup && fast.home < slow.home)
})
test('Changing social advice affects actual visits. Build advice applies after leaving build mode.', () => {
  const neighbors = repeat('neighbors', 18, ({ pet, run }) => {
    run(8, null, [{ id: 17, x: 0, y: 0.01, z: -5.8 }])
    return pet.life.activity
  })
  assert.deepEqual(neighbors, ['hide', 'greet'])
  const builds = repeat('building', 3, ({ pet, box, run }) => {
    const { company } = pet.life
    box(0, -5, 1, 0.33)
    company.seenBlock({ x: 0, y: 0.33, z: -5 }, () => true)
    company.see(null, 0, 0.5, true)
    const visited = () => pet.life.activity === 'inspect'
    assert.ok(!run(4.5, visited))
    company.see(null, 4.5, 0.5, false)
    return run(7, visited)
  })
  assert.deepEqual(builds, [false, true])
})
