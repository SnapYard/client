import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { Engineering, makeTrial, rating, type Book, type Project, type WorkshopAct } from '../src/core/engineering.ts'
import { blank, cost, contracts, missing, valid } from '../src/core/engineering/contracts.ts'
import { greet, station } from '../src/core/engineering/layout.ts'
import { stresses, finishAt } from '../src/core/engineering/road.ts'
import { kitJobs, benches, hall, sites, point, SPAN, GAP, type Job } from '../src/core/engineering/sites.ts'
import { workshopPrizes, worn } from '../src/core/prizes.ts'
import { itemOf } from '../src/core/look.ts'
import { tide } from '../src/core/engineering/water.ts'
import { checkIsland, islandOf, modelsOf } from '../src/core/island.ts'
import { def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { roomAt } from '../src/core/terrain/rooms.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STEP } from '../src/core/units.ts'
import { world } from './worlds.ts'
await R.init()

const island = 'rivet-works'
const gold: Record<(typeof kitJobs)[number], string> = {
  jump: '22222000',
  bridge: '123321',
  climb: '2131300',
  egg: '12222',
  derby: '2211412',
  lift: '21121',
  rescue: '222200',
  flood: '220020',
}
const fail: Record<(typeof kitJobs)[number], string> = {
  jump: '11134212',
  bridge: '111111',
  climb: '2222200',
  egg: '11110',
  derby: '1111100',
  lift: '11110',
  rescue: '112200',
  flood: '110000',
}
const digits = (s: string) => Array.from(s, Number)
const project = (s: string): Book['egg'] => ({ design: digits(s), stars: 0, best: 0 })
const fit = (lab: Engineering, job: Job, s: string, who = 0) => {
  const doIt = (a: WorkshopAct) => assert.equal(lab.ask(who, a), '')
  doIt({ do: 'workshop', job, action: 'join' })
  for (const [socket, choice] of digits(s).entries())
    doIt({ do: 'workshop', job, action: 'fit', socket, choice, version: lab.at(job).version })
}
function testDrive(lab: Engineering, job: Job) {
  assert.equal(lab.ask(0, { do: 'workshop', job, action: 'test', version: lab.at(job).version }), '')
  const run = lab.at(job).run!
  let prev = 0,
    peak = 0
  for (let i = 0; i < 30 / STEP && !run.done; i++) {
    lab.step()
    assert.ok(run.progress >= prev - 1e-4 && run.progress <= 1, job + ' progress ' + run.progress)
    assert.ok(Number.isFinite(run.speed + run.measure + run.detail + run.t))
    assert.ok(Math.abs(1 - Math.hypot(run.qx, run.qy, run.qz, run.qw)) < 0.02)
    prev = run.progress
    peak = Math.max(peak, run.y)
  }
  assert.ok(run.done && run.time > 0 && run.time <= run.t, job + ' did not stop')
  const film = lab.film(job)
  assert.ok(film.ready && film.focus() >= film.start && film.focus() < film.end)
  assert.deepEqual(film.read(film.end), run)
  const middle = film.read((film.start + film.end) * 0.5)
  assert.ok(Math.abs(Math.hypot(middle.qx, middle.qy, middle.qz, middle.qw) - 1) < 0.02)
  assert.ok(!middle.done && middle.t < run.t && middle.t > 0)
  middle.y = 100
  assert.notEqual(film.read(middle.t).y, middle.y)
  return { run, peak }
}

for (const j of kitJobs)
  test(j + ' has a three-star solution and a build that fails its physical test', () => {
    const lab = new Engineering(R)
    const spec = contracts[j]
    for (const socket of spec.tray) for (const c of socket.picks) assert.ok(def(c.icon))
    assert.equal(missing(j, digits(gold[j])), '')
    assert.ok(valid(j, digits(fail[j])))
    assert.ok(!valid(j, []))
    assert.ok(missing(j, blank(j)))
    fit(lab, j, gold[j])
    const { run: r, peak } = testDrive(lab, j)
    const p = lab.at(j)
    assert.equal(r.pass, true, r.note)
    assert.equal(r.progress, 1)
    assert.equal(rating(j, p.design, r), 3)
    assert.equal(p.stars, 3)
    assert.equal(p.best, cost(j, p.design))
    assert.ok(p.best <= spec.lean && p.best <= spec.max)
    if (j === 'jump') assert.ok(peak > 5 && r.stage === 2 && r.detail < 25 && r.peak < 17 && -r.z >= finishAt.jump)
    if (j === 'bridge') assert.ok(r.peak > 0.5 && r.peak < 0.9)
    if (j === 'climb') assert.ok(r.time < 14 && r.y > 19)
    if (j === 'derby') assert.ok(r.time < 7.8 && r.stage === 3)
    if (j === 'flood') assert.ok(r.peak < 8 && r.detail === 8)
    if (j === 'rescue') assert.ok(r.stage === 1 && r.detail > 0 && r.time < 13 && r.peak < 12)
    if (j === 'lift') assert.ok(peak > 14 && r.peak < 6)
    if (j === 'egg') assert.ok(r.stage === 1 && r.peak < 23)
    assert.equal(lab.ask(0, { do: 'workshop', action: 'clear', job: j, version: p.version }), '')
    fit(lab, j, fail[j])
    const lost = testDrive(lab, j).run
    assert.ok(!lost.pass && lost.note, JSON.stringify(lost))
    assert.equal(rating(j, p.design, lost), 0)
    assert.deepEqual(p.design, digits(fail[j]))
    assert.equal(p.stars, 3, 'retrying never loses stars')
    assert.equal(p.best, cost(j, digits(gold[j])))
    assert.deepEqual(p.record, digits(gold[j]))
    const copy = new Engineering(R)
    copy.restore(lab.book())
    const operation = { do: 'workshop', job: j } as const
    copy.ask(3, { ...operation, action: 'join' })
    assert.equal(copy.ask(3, { ...operation, action: 'recall', version: 0 }), '')
    assert.deepEqual(copy.at(j).design, digits(gold[j]))
    assert.equal(copy.ask(3, { ...operation, action: 'undo', version: 1 }), '')
    assert.deepEqual(copy.at(j).design, digits(fail[j]))
  })

test('replay follows guest updates without carrying an old run into another design or save', () => {
  const host = new Engineering(R),
    guest = new Engineering(R)
  fit(host, 'bridge', fail.bridge)
  const req = { do: 'workshop', job: 'bridge' } as const
  assert.equal(host.ask(0, { ...req, action: 'test', version: host.at('bridge').version }), '')
  guest.receive(host.snapshot(), true)
  const version = new Map<Job, number>()
  for (let i = 0; i < 1800; i++) {
    host.step()
    if (i % 6 === 0 || host.at('bridge').run!.done) guest.receive(host.snapshot(version))
    if (host.at('bridge').run!.done) break
  }
  const r = host.at('bridge').run!,
    film = guest.film('bridge')
  assert.ok(r.done && !r.pass && r.stage > 0 && film.ready)
  assert.equal(film.read(film.focus()).stage, 0)
  assert.equal(film.read(film.end).stage, r.stage)
  assert.deepEqual(film.read(film.end).panels, r.panels)
  assert.deepEqual(film.read(film.end).tires, r.tires)
  const current = host.at('bridge')
  for (const invalid of [
    { panels: [0] },
    { panels: r.panels!.map(() => 0) },
    { tires: [1, 2] },
    { tires: r.tires!.map(() => Infinity) },
    { tires: r.tires!.map(() => 2) },
  ]) {
    assert.equal(
      guest.receive([['bridge', { ...current, version: current.version + 1, run: { ...r, ...invalid } }]]),
      false,
    )
    assert.deepEqual(film.read(film.end).panels, r.panels)
  }
  const restored = new Engineering(R)
  restored.restore(host.book())
  assert.ok(!restored.film('bridge').ready)
  const snapshot = host.snapshot()
  assert.equal(host.ask(0, { ...req, action: 'clear', version: host.at('bridge').version }), '')
  guest.receive(host.snapshot(version))
  guest.receive(snapshot)
  assert.ok(!host.film('bridge').ready && !film.ready)
})
test('the loaded bridge keeps all six peaks after the truck clears it, including on replay', () => {
  const lab = new Engineering(R)
  fit(lab, 'bridge', gold.bridge)
  testDrive(lab, 'bridge')
  const r = lab.at('bridge').run!,
    film = lab.film('bridge')
  assert.deepEqual(r.bays, [0, 0, 0, 0, 0, 0])
  assert.equal(r.peaks!.length, 6)
  assert.ok(r.peaks!.every(v => v > 0 && v < 90))
  assert.equal(Math.max(...r.peaks!), Math.round(r.peak * 100))
  assert.deepEqual(film.read(film.start).peaks, [0, 0, 0, 0, 0, 0])
  assert.deepEqual(film.read(film.end).peaks, r.peaks)
  const guest = new Engineering(R)
  assert.ok(guest.receive(lab.snapshot(), true))
  assert.deepEqual(guest.at('bridge').run?.peaks, r.peaks)
  assert.equal(guest.receive([['bridge', { ...lab.at('bridge'), run: { ...r, bays: [1, 2, 3, -4, 5, 6] } }]]), false)
})

test('players earn new milestones together, joining a finished workshop does not grant old prizes', () => {
  const host = new Engineering(R),
    guest = new Engineering(R),
    later = new Engineering(R)
  const book: Book = { delivery: { design: blank('delivery'), stars: 3, best: 0 } }
  for (const j of kitJobs)
    book[j] = {
      design: digits(gold[j]),
      stars: j === 'egg' ? 1 : 3,
      best: cost(j, digits(gold[j])),
      record: digits(gold[j]),
    }
  host.restore(book)
  assert.equal(host.prizes, 1)
  assert.equal(host.priorPrizes, 0)
  assert.ok(guest.receive(host.snapshot(), true))
  assert.equal(guest.priorPrizes, 1)
  fit(host, 'egg', gold.egg)
  testDrive(host, 'egg')
  assert.ok(guest.receive(host.snapshot()))
  assert.equal(guest.prizes, 2)
  assert.equal(guest.priorPrizes, 1)
  assert.ok(later.receive(host.snapshot(), true))
  assert.equal(later.priorPrizes, 2)
})

test('the moving load belongs over the center and the gates fill smoothly', () => {
  const far = stresses(0, 2000, 0.5, digits('111111'))
  assert.ok(far.every(x => x === 0))
  const mid = stresses(SPAN + GAP / 2, 2000, 0.5, digits('111111'))
  assert.ok(mid[2] > 1 && mid[2] > mid[1] && mid[1] > mid[0])
  assert.ok(Math.abs(mid[2] - mid[3]) < 0.0001)
  assert.equal(tide(0.5), 0)
  assert.equal(tide(8), 8)
  for (let t = 0; t < 8; t += STEP) assert.ok(tide(t + STEP) >= tide(t) && tide(t + STEP) - tide(t) < 0.02)
})

test('hitting the drop target on a bare corner counts as an impact, even with a single long spring', () => {
  for (const kit of ['30000', '03001', '00302', '00030']) {
    const drop = makeTrial(R, 'egg', digits(kit))
    for (let i = 0; i < 1200 && !drop.run.done; i++) drop.step()
    assert.ok(drop.run.done && !drop.run.pass && drop.run.peak > 32)
    drop.dispose()
  }
})

test('a test borrows the blueprint only, and leaving never transfers parts or undo history', () => {
  const lab = new Engineering(R)
  const use = (a: WorkshopAct) => lab.ask(0, a)
  const job = 'bridge'
  assert.ok(use({ do: 'workshop', job, action: 'fit', socket: 0, choice: 1, version: 0 }))
  assert.equal(use({ do: 'workshop', job, action: 'join' }), '')
  for (const [socket, choice] of [
    [-1, 1],
    [1, -2],
    [1, 4],
    [0.5, 2],
    [0, NaN],
    [6, 1],
  ])
    assert.ok(use({ do: 'workshop', job, action: 'fit', socket, choice, version: 0 }))
  assert.ok(use({ do: 'workshop', job, action: 'test', version: 0 }))
  fit(lab, job, '333300')
  const p = lab.at(job)
  assert.ok(use({ do: 'workshop', job, action: 'fit', socket: 4, choice: 3, version: p.version }))
  assert.equal(cost(job, p.design), 28)
  assert.equal(use({ do: 'workshop', job, action: 'fit', socket: 0, choice: 0, version: p.version }), '')
  assert.equal(cost(job, p.design), 21)
  fit(lab, 'jump', gold.jump)
  assert.ok(use({ do: 'workshop', job, action: 'undo', version: p.version }))
  const a = lab.at('jump')
  assert.equal(use({ do: 'workshop', job: 'jump', action: 'test', version: a.version }), '')
  const rev = a.version
  assert.ok(use({ do: 'workshop', job: 'jump', action: 'clear', version: rev }))
  assert.equal(use({ do: 'workshop', job, action: 'join' }), '')
  assert.equal(use({ do: 'workshop', job, action: 'undo', version: p.version }), '')
  assert.deepEqual(p.design, digits('333300'))
  const snapshot = lab.book()
  assert.equal(Object.keys(snapshot.jump!).length, 3)
  assert.equal(a.version, rev)
  const fresh = new Engineering(R)
  fresh.restore(snapshot)
  assert.equal(fresh.at('jump').run, null)
  assert.deepEqual(fresh.at('jump').design, digits(gold.jump))
  snapshot.jump!.design.fill(0)
  assert.deepEqual(a.design, digits(gold.jump))
  assert.deepEqual(fresh.at('jump').design, digits(gold.jump))
  lab.ask(0, { do: 'workshop', job: 'jump', action: 'join' })
  assert.equal(use({ do: 'workshop', job: 'jump', action: 'abort', version: rev }), '')
  assert.equal(a.run, null)
  assert.deepEqual(a.design, digits(gold.jump))
})

test('both workshop trophies are prize items in the wardrobe', () => {
  for (const [slot, id, n] of [
    ['held', 'goldtool', 0],
    ['head', 'clocksmith', 1],
  ] as const) {
    assert.ok(itemOf(slot, id)?.prize)
    assert.ok(!worn(workshopPrizes.slice(0, n), slot, id))
    assert.ok(worn(workshopPrizes.slice(0, n + 1), slot, id))
  }
})

test('the hall, its light and the solid workshop share one place', () => {
  const spec = islandOf(island)!
  const land = new Terrain(spec)
  assert.equal(roomAt(land.rooms, point(hall, 0, 0.4, -2.1))?.room.sound, 'foundry')
  assert.equal(roomAt(land.rooms, point(hall, 0, 0.4, 12)), null)
  assert.ok(modelsOf(spec).includes('foundry'))
  const [building] = land.coast.filter(c => c.key === 'foundry')
  assert.deepEqual(
    [building.x, building.y, building.z, building.yaw, building.scale],
    [hall.x, hall.y, hall.z, hall.yaw, 1],
  )
  const repeated = { ...spec, landmarks: [...spec.landmarks!, ...spec.landmarks!] }
  assert.match(checkIsland(repeated).join(' '), /single site/)
  const away = { ...spec, landmarks: [{ kind: 'temple', x: 2, y: 1, z: 80 }] }
  assert.match(checkIsland(away).join(' '), /baked light/)
})

test('the live bridge supports people, missing panels let them fall and the lock floats a swimmer', () => {
  const sim = new Sim(R, new Terrain(island)),
    lab = sim.engineering!,
    c = sim.character
  const walk = (steps: number) => {
    for (let n = 0; n < steps; n++) sim.step()
  }
  const start = () => c.teleport(new Vector3().copy(point(sites.bridge, 0, 0.62, -SPAN + 2.7)))
  fit(lab, 'bridge', gold.bridge)
  start()
  walk(50)
  sim.input.x = -1
  sim.input.run = true
  walk(321)
  assert.ok(c.pos.x < sites.bridge.x - SPAN - GAP && c.pos.y > 11.56, c.pos.toArray().join(','))
  assert.equal(lab.ask(0, { do: 'workshop', job: 'bridge', action: 'clear', version: lab.at('bridge').version }), '')
  sim.input.x = 0
  c.teleport(new Vector3().copy(point(sites.bridge, 0, 0.73, -SPAN - GAP / 2)))
  walk(105)
  assert.ok(c.pos.y < 8)
  const p = sites.flood
  c.teleport(new Vector3().copy(point(p, 5, 0.2, 1)))
  walk(185)
  assert.equal(c.swimming, true)
  fit(lab, 'flood', gold.flood)
  assert.equal(lab.ask(0, { do: 'workshop', job: 'flood', action: 'test', version: lab.at('flood').version }), '')
  walk(560)
  assert.ok(c.swimming && c.pos.y > p.y + 3, 'swimmer rose with the lock to ' + c.pos.y)
  assert.ok(Math.abs(c.pos.y + 1 - sim.terrain.pool!.level) < 0.22)
})
test('out-of-order packets cannot undo a fit or turn back a live run', () => {
  const host = new Engineering(R),
    guest = new Engineering(R)
  const first = host.snapshot()
  fit(host, 'jump', gold.jump)
  host.ask(0, { do: 'workshop', job: 'jump', action: 'test', version: host.at('jump').version })
  for (let i = 0; i < 75; i++) host.step()
  const mid = host.snapshot()
  for (let i = 0; i < 43; i++) host.step()
  const now = host.snapshot()
  assert.equal(guest.receive(now, true), true)
  assert.equal(guest.receive([first[0], mid[0]]), false)
  guest.receive(first)
  guest.receive(mid)
  assert.deepEqual(guest.snapshot(), now)
})
test('a damaged book or update cannot overwrite another valid bench', () => {
  const l = new Engineering(R)
  const good = project(gold.egg)!
  l.restore({ egg: good, bridge: project('333333'), jump: project('1') })
  assert.deepEqual(l.at('bridge').design, blank('bridge'))
  const state = l.snapshot()
  const second = new Engineering(R)
  assert.equal(second.receive(state), true)
  assert.deepEqual(l.book(), second.book())
  const cut = state[0][1]
  const bad = (p: Partial<Project>) =>
    second.receive([
      ['egg', { ...l.at('egg'), design: blank('egg') }],
      ['jump', { ...cut, ...p }],
    ])
  for (const defective of [
    { design: [0] },
    { stars: -1 },
    { version: 1 / 3 },
    { stars: 4 },
    { best: 101 },
    { driver: -1 },
  ]) {
    assert.equal(bad(defective), false)
    assert.deepEqual(second.at('egg').design, good.design)
  }
  assert.ok(l.ask(0, { do: 'workshop', job: 'there' as Job, action: 'join' }))
})

test('all benches have standing room and the two canyon routes span open water', () => {
  const s = new Sim(R, new Terrain(island)),
    lab = s.engineering!
  assert.equal(lab.completed, 0)
  assert.deepEqual(checkIsland(islandOf(island)), [])
  for (const j of benches) {
    const site = station(j)
    for (const spot of [greet(j), point(site, 0.48, 0, 6.36)]) {
      const y = s.terrain.heightAt(spot.x, spot.z)
      assert.ok(Math.abs(y - spot.y) < 0.55, j + ' at ' + JSON.stringify(spot) + ' ground ' + y)
    }
  }
  for (const j of ['bridge', 'jump'] as const) assert.ok(s.terrain.heightAt(-127, sites[j].z) < 0)
  const who = { id: 0, pos: new Vector3(), seat: null, here: true }
  for (const op of ['place', 'stamp', 'undo', 'redo', 'launch', 'assemble', 'jack', 'raze']) {
    assert.ok(act(s, who, { do: op } as Act).why, op)
  }
  assert.equal(s.build.parts.size, 0)
})

test('two guests share one versioned tray, tests run simultaneously, and a late player sees them', async () => {
  const w = await world(2, island, 4),
    [a, b] = w.players
  const lab = w.h.sim.engineering!,
    one = a.sim.engineering!,
    two = b.sim.engineering!
  const job = 'bridge'
  const enter = { do: 'workshop', job, action: 'join' } as const
  for (const p of [a, b]) assert.equal(await w.ask(p, enter), '')
  const edit = { do: 'workshop', job, action: 'fit', socket: 0, choice: 1, version: 0 } as const
  assert.equal(await w.ask(a, edit), '')
  assert.ok(await w.ask(b, { ...edit, choice: 2 }), 'a stale simultaneous fitting is refused')
  assert.equal(one.at(job).design[0], 1)
  assert.deepEqual(one.book(), two.book())
  assert.ok(await w.ask(b, { do: 'stamp' } as Act))
  fit(lab, job, gold.bridge)
  assert.equal(await w.ask(a, { do: 'workshop', action: 'test', job, version: lab.at(job).version }), '')
  const stop = { do: 'workshop', action: 'abort', job, version: lab.at(job).version } as const
  assert.ok(await w.ask(b, stop))
  fit(lab, 'lift', gold.lift)
  assert.equal(lab.ask(0, { do: 'workshop', action: 'test', job: 'lift', version: lab.at('lift').version }), '')
  const c = await w.join('Dex')
  for (const l of [one, two, c.sim.engineering!]) {
    assert.ok(l.at(job).run!.t > 0 && l.at('lift').run!.t > 0)
    assert.equal(l.at(job).run!.done, false)
  }
  w.run(10)
  assert.equal(lab.score, 6)
  for (const l of [one, two, c.sim.engineering!]) {
    assert.deepEqual(l.book(), lab.book())
    assert.deepEqual(l.at(job).run, lab.at(job).run)
  }
})
