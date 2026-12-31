import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Engineering, type Book } from '../src/core/engineering.ts'
import { blank, cost } from '../src/core/engineering/contracts.ts'
import { jobs, kitJobs } from '../src/core/engineering/sites.ts'
import { STEP } from '../src/core/units.ts'
import { world } from './worlds.ts'
import { startLook } from '../src/core/look.ts'
import { knock } from '../src/net/guest.ts'
import { WORKS_MISMATCH, WORKS_RULES, VERSION } from '../src/net/messages.ts'
import { pair, type Door } from '../src/net/wire.ts'
await R.init()

const rescue = [2, 2, 2, 2, 0, 0]
const gold = { design: rescue, stars: 3, best: cost('rescue', rescue), record: rescue }
test('kit edits or a corrupt field preserve unrelated plans, medals and valid records', () => {
  const lab = new Engineering(R)
  for (const broken of [[99], [1, 1, 3, 2, 0, 0], null as unknown as number[]]) {
    lab.restore({ rescue: { ...gold, design: broken, best: 1000 } })
    assert.deepEqual(lab.book().rescue, { ...gold, design: blank('rescue') })
    lab.restore({ rescue: { ...gold, record: broken } })
    assert.deepEqual(lab.book().rescue, { design: rescue, stars: 3, best: 0 })
    lab.restore({ rescue: { ...gold, record: broken, design: broken } })
    assert.deepEqual(lab.book().rescue, { design: blank('rescue'), stars: 3, best: 0 })
  }
  lab.restore({ rescue: { ...gold, stars: 5 } })
  assert.deepEqual(lab.book().rescue, { design: rescue, stars: 0, best: 0 })
})

test('a cheaper two-star finish cannot change the three-star parts total or impersonate a lost record', () => {
  for (const record of [rescue, undefined]) {
    const lab = new Engineering(R)
    // Four pieces and a 14.1 s return. The reverse pairing now beats the 13.6 s target.
    const design = [2, 1, 1, 1, 0, 0]
    lab.restore({ rescue: { ...gold, design, record } })
    assert.equal(lab.ask(0, { do: 'workshop', job: 'rescue', action: 'join' }), '')
    assert.equal(lab.ask(0, { do: 'workshop', job: 'rescue', action: 'test', version: 0 }), '')
    const result = lab.at('rescue')
    for (let i = 0; i < 25 / STEP && !result.run!.done; i++) lab.step()
    assert.equal(result.run!.pass, true)
    assert.equal(result.run!.bonus, false)
    assert.ok(result.run!.time > 13.6 && result.run!.time <= 16)
    assert.ok(cost('rescue', design) < gold.best)
    assert.equal(result.stars, 3)
    assert.equal(result.best, record ? gold.best : 0)
    assert.deepEqual(result.record, record)
  }
})

test('eight-job saves retain their awards without a free cart score or a new shortcut', () => {
  const lab = new Engineering(R)
  for (const j of kitJobs) lab.at(j).stars = 3
  const fresh = lab.book()
  const check = (book: Book, wardrobe: number, expected: number) => {
    const restored = new Engineering(R)
    restored.restore(book, wardrobe)
    const reloaded = new Engineering(R)
    reloaded.restore(restored.book())
    for (const state of [restored, reloaded]) {
      assert.deepEqual([state.completed, state.score, state.next, state.complete], [8, 24, 'delivery', false])
      assert.equal(state.outfits, expected)
      assert.equal(state.trophy, expected > 0)
      assert.equal(state.at('delivery').stars, 0)
    }
  }
  check(fresh, 2, 0) // a new island never borrows a wardrobe prize from a different visit
  delete fresh.carried
  check(fresh, 0, 0)
  check(fresh, 1, 1)
  check(fresh, 2, 2)
  delete fresh.delivery
  check(fresh, 0, 2)
  fresh.egg!.stars = 1
  const old = new Engineering(R)
  old.restore(fresh)
  assert.equal(old.outfits, 1)
  assert.equal(old.score, 22)
  fresh.egg!.stars = 0
  old.restore(fresh, 2)
  assert.equal(old.outfits, 0)
  assert.equal(old.trophy, false)
})

test('visitors see the old trophy but earn their own awards by finishing the cart together', async () => {
  const w = await world(1, 'rivet-works', 0, h => {
    const host = h.sim.engineering!
    const book = host.book()
    for (const j of kitJobs) book[j]!.stars = 3
    delete book.carried
    book.delivery!.design = [0, 0, 1, -6, 0, 1, 0, 1, 6, 0, 1, 0, 1, 10, 0, 2, 0, 4, 10, 0]
    host.restore(book, 1)
  })
  const guest = w.players[0].sim.engineering!,
    host = w.h.sim.engineering!
  assert.equal(host.outfits, 1)
  assert.equal(guest.trophy, true)
  assert.deepEqual([guest.priorPrizes, guest.outfits], [0, 0])
  const prizes: number[] = []
  guest.onPrize = () => prizes.push(guest.outfits)
  const visit = { do: 'workshop', job: 'delivery', action: 'join' } as const
  assert.equal(host.ask(0, visit), '')
  assert.equal(host.ask(0, { ...visit, action: 'test', version: 0 }), '')
  w.run(9)
  assert.deepEqual(prizes, [2])
  assert.equal(guest.score, 27)
  assert.equal(guest.outfits, 2)
})

test('Rivet Works checks scoring rules in both directions before opening a shared bench', async () => {
  const w = await world(0, 'rivet-works', 0)
  for (const works of [undefined, WORKS_RULES - 1, WORKS_RULES + 1]) {
    const oldGuest = pair()
    ;(w.host as unknown as { door: Door }).door.answer(oldGuest.a)
    let response
    oldGuest.b.hear = s => {
      response = JSON.parse(s)
    }
    oldGuest.b.send(JSON.stringify({ k: 'hi', version: VERSION, works, name: 'Jo', look: startLook() }))
    oldGuest.carry() // send the greeting
    oldGuest.carry() // bring the response back
    assert.deepEqual(response, { k: 'no', why: WORKS_MISMATCH })
    assert.equal(w.host.guests.size, 0)
    const oldHost = pair()
    const request = knock(oldHost.b, 'Jo', startLook())
    oldHost.a.send(JSON.stringify({ k: 'welcome', works, name: 'Jo', id: 1, island: w.h.sim.terrain.island }))
    oldHost.carry()
    await assert.rejects(request, { message: WORKS_MISMATCH })
  }
  const joined = await w.join('Jo')
  assert.equal(joined.sim.engineering?.completed, 0)
})

test('resending start after the last job credits the crew exactly once, and excludes new arrivals', async () => {
  const w = await world(1, 'rivet-works', 3, h => {
    const state = h.sim.engineering!
    for (const j of jobs) if (j !== 'rescue') state.at(j).stars = 3
    state.at('rescue').design = rescue.slice()
  })
  const host = w.h.sim.engineering!,
    guest = w.players[0].sim.engineering!
  const prizes: number[] = []
  guest.onPrize = () => prizes.push(guest.prizes)
  assert.equal(guest.priorPrizes, 0)
  assert.equal(host.ask(0, { do: 'workshop', job: 'rescue', action: 'join' }), '')
  assert.equal(host.ask(0, { do: 'workshop', job: 'rescue', action: 'test', version: 0 }), '')
  w.run(2)
  const frames: number[] = [],
    samples: number[] = []
  w.run(1, () => {
    frames.push(guest.shown('rescue')!.t)
    samples.push(guest.at('rescue').run!.t)
  })
  assert.ok(new Set(frames).size > new Set(samples).size)
  assert.ok(frames.every((t, i) => t <= samples[i] && (!i || t >= frames[i - 1])))
  w.run(6)
  w.cuts[0](true)
  w.run(6)
  assert.equal(host.prizes, 2)
  assert.equal(guest.prizes, 0)
  w.cuts[0](false)
  w.run(0.8)
  assert.equal(guest.priorPrizes, 0)
  assert.equal(guest.prizes, 2)
  assert.deepEqual(guest.shown('rescue'), host.at('rescue').run)
  w.cuts[0](true)
  w.run(1)
  w.cuts[0](false)
  w.run(0.8)
  assert.deepEqual(prizes, [2])
  const late = await w.join('Di')
  assert.equal(late.sim.engineering!.priorPrizes, 2)
})
