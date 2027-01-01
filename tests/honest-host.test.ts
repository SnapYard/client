// A guest leaves a host whose world it cannot read, and lets go by whatever else makes no sense to it. So nothing that an honest host
// says may ever fail those checks, whatever its players get up to. Here they are as reckless as anybody can honestly be, on every
// island, and each message is held against the checks and then told to a real guest.
//   FUZZ_SEED=7 FUZZ_ROUNDS=10 node --test tests/honest-host.test.ts
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import { COLORS, PARTS } from '../src/core/catalog.ts'
import { EDGE, SHORE } from '../src/core/edge.ts'
import { Engineering, type WorkshopAct } from '../src/core/engineering.ts'
import { contracts, missing } from '../src/core/engineering/contracts.ts'
import { kitJobs } from '../src/core/engineering/sites.ts'
import { MOVES } from '../src/core/emotes.ts'
import { Football } from '../src/core/football.ts'
import { ISLANDS } from '../src/core/island.ts'
import { LEVELS } from '../src/core/levels.ts'
import { OUTFITS, tidy } from '../src/core/look.ts'
import { FASTEST, stanceOf } from '../src/core/other.ts'
import { puzzleKey } from '../src/core/puzzles.ts'
import type { Sim } from '../src/core/sim.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { foesOf, isFight, type Tale } from '../src/net/battle.ts'
import { tooBig } from '../src/net/ceiling.ts'
import { numbers } from '../src/net/checked.ts'
import { accept } from '../src/net/football.ts'
import { told } from '../src/net/guest/happened.ts'
import {
  isLying,
  isPatch,
  MOST,
  packStance,
  readEmotes,
  tidyPerson,
  unpackStance,
  type Down,
  type NowWire,
} from '../src/net/messages.ts'
import { building, kits, near, ROUNDS, SEED } from './asking.ts'
import { brick, hosting, kindOf, visiting } from './ends.ts'
import { dice, pick, sane, shown, type Dice } from './fuzz.ts'
import { start } from './worlds.ts'

await RAPIER.init()

// ---------------------------------------------------------------- what a guest checks
type Words = Exclude<Down, NowWire>
type Checks = { [K in Words['k']]: (m: Extract<Words, { k: K }>, sim: Sim, id: number) => boolean }
const rows = (a: unknown, least: number) =>
  a === 0 || a === undefined || (Array.isArray(a) && a.every(r => numbers(r, least)))
/** The same checks as in `src/net/guest/`, one for each kind of message, but that here a single thing refused is a fault. */
const CHECKS: Checks = {
  gate: m => Number.isSafeInteger(m.turn) && m.turn >= 0,
  temple: m => Number.isSafeInteger(m.turn) && m.turn % 2 === 1 && !!m.data && typeof m.data === 'object',
  no: () => false, // nobody here has done anything to be turned away for
  welcome: m => Number.isInteger(m.id) && tidyPerson(m.name) === m.name,
  start: (m, sim, id) =>
    isPatch(m.patch) &&
    !tooBig(m.patch) &&
    Number.isFinite(m.t) &&
    numbers(m.at, 3) &&
    m.at.every(v => Math.abs(v) <= 1e4) &&
    m.worms.every(w => numbers(w, 7)) &&
    (!sim.battle || CHECKS.fight({ k: 'fight', s: m.fight! }, sim, id)) &&
    (!sim.match || CHECKS.match({ k: 'match', s: m.match! }, sim, id)) &&
    (!sim.football || CHECKS.football({ k: 'football', s: m.football! }, sim, id)) &&
    (!sim.engineering ||
      (new Engineering(RAPIER).receive(m.engineering!, true, m.carried) &&
        CHECKS.dispatch({ k: 'dispatch', freight: m.freight! }, sim, id))),
  people: m =>
    m.list.length <= MOST &&
    m.list.every(
      p =>
        Number.isInteger(p.id) &&
        p.id >= 0 &&
        p.id < MOST &&
        tidyPerson(p.name) === p.name &&
        JSON.stringify(tidy(p.look)) === JSON.stringify(p.look),
    ),
  emotes: m => readEmotes(m.list)?.size === m.list.length,
  world: (m, sim) =>
    (!m.patch || (isPatch(m.patch) && !tooBig(m.patch))) &&
    Number.isFinite(m.t) &&
    m.seen.length <= 200 &&
    // A piece that has gone again by now is no news to anybody, and that is no fault.
    m.seen.every(h => h.id !== undefined || !!told(h, id => sim.build.parts.get(id))),
  done: m => typeof m.why === 'string' && m.why.length <= 120,
  fight: ({ s }) =>
    isFight(s) &&
    foesOf(s).length === s.f.length &&
    s.z.length <= 80 &&
    rows(s.z, 10) &&
    rows(s.s, 4) &&
    rows(s.l, 2) &&
    (!s.c || numbers(s.c, 10)),
  tales: m => Number.isFinite(m.t) && m.list.length <= 300 && m.list.every(soundTale),
  match: ({ s }) => numbers(s.g, 4) && rows(s.p, 10) && rows(s.e, 3) && s.e.length <= 60,
  football: ({ s }, sim, id) => accept(new Football(sim.football!.spec), id, s),
  dispatch(m, sim) {
    const { freight } = new Engineering(RAPIER)
    freight.receive(m.freight)
    return freight.available && freight.version === sim.engineering!.freight.version
  },
  workshop: m => new Engineering(RAPIER).receive(m.s),
  out: () => true,
}
function soundTale(n: Tale) {
  if (n.type === 'shot') return numbers(n.v, 12)
  if (n.type === 'shove' || n.type === 'place')
    return numbers(n.v, 4) && (n.v as number[]).every(v => Math.abs(v) <= 1e6)
  // A number that is none is written as null.
  return (n.at === undefined || numbers(n.at, 3)) && ['amount', 'r', 'site'].every(k => !(k in n) || numbers([n[k]], 1))
}
function soundNow([t, builds, machines, worms, people, eagles]: NowWire) {
  if (!Number.isFinite(t)) return false
  if (builds) {
    if (!numbers(builds, 8) || builds.length % 8) return false
    for (let i = 0; i < builds.length; i += 8) if (!isLying(builds, i)) return false
  }
  return (
    rows(machines, 8) &&
    rows(worms, 8) &&
    rows(eagles, 8) &&
    (!people || people.every(p => Number.isInteger(p[0]) && !!unpackStance(p, 1)))
  )
}

// ---------------------------------------------------------------- a game
type Game = ReturnType<typeof game>
/** A shared world on this island: its owner, Bo, who says only what is here, and a real guest who hears all that Bo is told. */
function game(island: string, t: TestContext, ready?: (sim: Sim) => void) {
  const w = hosting(island, ready),
    { sim, host } = w,
    ear = visiting(island),
    kinds = new Map<string, number>()
  let left = '',
    seconds = 0
  /** Everything that was said since the last time goes through the checks, and then to the guest. */
  const listen = () => {
    for (const { to, m } of w.sent.splice(0)) {
      const kind = kindOf(m)
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
      const sound = Array.isArray(m)
        ? soundNow(m as NowWire)
        : (CHECKS[(m as Words).k] as (m: Words, sim: Sim, id: number) => boolean)(m as Words, sim, to[0])
      if (!sound) assert.fail(`${island}, after ${seconds.toFixed(1)} s, a guest would refuse: ${shown(m)}`)
      if (to.includes(1)) ear.tell(m)
    }
    w.log.length = 0
    left ||= ear.log.find(l => l.startsWith('over')) ?? ''
    assert.equal(left, '', `${island}: a guest left after ${seconds.toFixed(1)} s`)
  }
  void ear.net.enter()
  const bo = w.join('Bo')
  listen()
  let n = 0
  const run = (secs: number, each?: (i: number) => void) => {
    for (let i = 0; i < secs * 30; i++) {
      each?.(i)
      host.steer()
      for (let k = 0; k < 4; k++) sim.step()
      seconds += 1 / 30
      if (!sim.battle && !sim.football)
        w.me.stance = stanceOf(
          sim.character,
          { controls: w.me.seat ? sim.vehicles.machineOf(w.me.seat)?.controls : undefined, pitch: 1.2 },
          sim.worms,
          sim.eagles,
        )
      host.tick(1 / 30)
      listen()
      if (i % 6 === 0) ear.sim.step()
    }
  }
  /** Bo asks for something, as if there had been time enough since the last. */
  const ask = (a: unknown) => {
    Object.assign(host.guests.get(1)!, { asks: { add: () => 0 }, looks: { add: () => 0 } })
    bo.say({ k: 'act', n: ++n, a })
  }
  const close = () => {
    // Somebody else comes in the middle of all that.
    w.join('Cy')
    listen()
    sane(sim, () => 'an honest game')
    t.diagnostic(`${[...kinds].map(([k, c]) => `${c} ${k}`).join(', ')} in ${seconds.toFixed(0)} s`)
    host.close()
  }
  return { ...w, ear, bo, run, ask, close, listen, kinds }
}

// ---------------------------------------------------------------- what honest players get up to
/** Every piece there is and every color, side by side in the air, and the odd ones let go. */
function everything(sim: Sim) {
  PARTS.filter(d => !d.game).forEach((d, i) => {
    const at = { pos: new Vector3(((i % 20) - 10) * 14, 40, (Math.floor(i / 20) - 8) * 14), quat: new Quaternion() },
      p = sim.build.place(d.id, i % COLORS.length, at, null, 'ground')
    if (p && i % 3 === 0) sim.build.unground(p.links[0])
  })
}
/** Flings a loose build, or drops it, wherever a very fast or a very lucky one might end up. */
function fling(sim: Sim, r: Dice) {
  const loose = [...sim.build.groups].filter(g => !g.fixed)
  if (!loose.length) return
  const { body } = pick(r, loose),
    t = body.translation(),
    way = r()
  if (way < 0.2) body.setTranslation({ x: near(r, EDGE * 3), y: near(r, 9000), z: near(r, EDGE * 3) }, true)
  else if (way < 0.4) body.setTranslation({ x: t.x, y: t.y - 60, z: t.z }, true)
  body.setLinvel({ x: near(r, 700), y: near(r, 700), z: near(r, 700) }, true)
  body.setAngvel({ x: near(r, 60), y: near(r, 60), z: near(r, 60) }, true)
}
/** Something Bo's own page would say about Bo: anywhere they can be, at any speed. */
function wander(g: Game, r: Dice, t: number) {
  const builds = [...g.sim.build.groups].filter(o => !o.fixed),
    a = r() * Math.PI * 2,
    far = r() < 0.5 ? 20 : SHORE * r(),
    on = r() < 0.3 && builds.length ? pick(r, builds) : null,
    p: [number, number, number] = on
      ? [near(r), near(r), near(r)]
      : [Math.cos(a) * far, 2 + r() * 60, Math.sin(a) * far],
    gliding = r() < 0.3
  g.bo.say([
    t * 1e4,
    ...packStance(
      {
        p,
        v: [near(r, FASTEST), near(r, 45), near(r, FASTEST)],
        yaw: near(r, 40),
        grounded: r() < 0.5,
        swimming: r() < 0.2,
        holding: r() < 0.2,
        pitch: near(r, 1.5),
        ...(gliding && { gliding, bank: near(r, 1), nose: near(r, 1) }),
        ...(on && { on: on.id }),
        ...(g.sim.worms.list.length && r() < 0.3 && { worm: [0, r() * 40, near(r, 3), true, r() * 9000, near(r, 1)] }),
      },
      true,
    ),
  ])
}
const ANN = (g: Game) => ({ id: 0, pos: g.sim.character.pos, seat: g.me.seat, here: true })
/** Ann, whose world it is, moves about: into seats, onto worms and eagles, and as far out as she can. */
function roam(g: Game, r: Dice) {
  const { sim, me } = g,
    c = sim.character,
    way = r()
  if (c.seat) c.stand()
  me.seat = null
  const seat = [...sim.build.parts.values()].filter(p => p.def.seat && !sim.taken(p))
  if (way < 0.45 && seat.length) {
    me.seat = pick<Part>(r, seat)
    act(sim, ANN(g), { do: 'release', at: [me.seat.id, 0] })
    c.sit(me.seat)
  } else if (way < 0.6) c.teleport(new Vector3(near(r, 2700), 30, near(r, 2700)))
  else if (way < 0.7) c.teleport(new Vector3(0, 0, SHORE - 1))
  else if (way < 0.85 && sim.worms.list.length) {
    const { x, y, z } = pick(r, sim.worms.list).head
    c.teleport(new Vector3(x, y + 6, z))
  } else c.teleport(new Vector3(near(r, 30), sim.terrain.heightAt(0, 0) + 3, near(r, 30)))
  if (way > 0.9) c.launch(near(r, 900), 40, near(r, 900), 1)
}
/** All of that at once, for so many seconds. */
function reckless(g: Game, r: Dice, seconds: number) {
  const { sim, me } = g
  g.run(seconds, i => {
    const seat = me.seat && sim.build.parts.get(me.seat.id),
      m = seat && sim.vehicles.machineOf(seat)
    if (me.seat && !seat) me.seat = null
    if (m) {
      m.occupied = true
      m.controls = { ...IDLE, throttle: near(r, 1), steer: near(r, 1), boost: r() < 0.7, on: Math.floor(r() * 1024) }
    }
    sim.input.x = near(r, 1)
    sim.input.z = near(r, 1)
    sim.input.jump = r() < 0.1
    if (i % 5 === 0) wander(g, r, 1 + sim.time)
    if (i % 7 === 0) g.ask(pick(r, building(sim, { id: 1, pos: sim.others.get(1)!.pos, seat: null }, r, kits)))
    if (i % 9 === 0) act(sim, ANN(g), pick(r, building(sim, ANN(g), r, kits)) as Act)
    if (i % 11 === 0) fling(sim, r)
    if (i % 45 === 0) roam(g, r)
    if (i % 13 === 0)
      sim.emotes.start(Math.floor(r() * 2), pick(r, MOVES), near(r, Math.PI), sim.time, near(r, Math.PI / 2))
    if (i % 40 === 0) g.bo.say({ k: 'look', look: pick(r, OUTFITS).look })
  })
}

for (const island of ['island', 'desert'])
  test(`${island}: whatever is built, flown away, dropped or won there can be read (seed ${SEED})`, t => {
    for (let round = 0; round < ROUNDS; round++) {
      const r = dice(SEED * 131 + round),
        g = game(island, t, sim => {
          start({ sim } as never)
          everything(sim)
        }),
        { sim } = g
      g.run(2)
      // Every puzzle is solved, everybody wants every reward, and Bo takes one at each berth.
      sim.terrain.solve(
        sim.terrain.offshore.flatMap(o => (o.spec.puzzles ?? []).map(p => puzzleKey(o.spec, p.id))),
        round % 2 === 1,
      )
      assert.ok(island !== 'island' || sim.terrain.solved.size > 1)
      let taken = 0
      for (const b of sim.berths.list) {
        for (const id of [0, 1]) sim.berths.want(id, b.key, true)
        sim.character.teleport(new Vector3().copy(b.gangway as Vector3))
        g.run(6)
        if (!act(sim, ANN(g), { do: 'take', find: b.key }).why) taken++
      }
      t.diagnostic(`${sim.berths.list.length} berths, ${taken} rewards taken, ${sim.build.parts.size} pieces`)
      reckless(g, r, 25)
      g.run(0.5)
      // Were there no end to the world, whatever was flung out would by and by be further than a guest believes, and send it away.
      for (const b of sim.build.groups) {
        const { x, y, z } = b.body.worldCom()
        assert.ok(b.fixed || (Math.hypot(x, z) < SHORE && Math.abs(y) < SHORE), `a build got to ${[x, y, z].join()}`)
      }
      g.close()
    }
  })

test('a world as big as friends can make it can be read, and so can one that its owner went on building', t => {
  for (const size of [4000, 9000]) {
    const g = game('island', t, sim => {
      for (let i = 0; i < size; i++)
        sim.build.place(
          'brick-2x4',
          i % COLORS.length,
          {
            pos: new Vector3(((i % 90) - 45) * 1.4, 30 + Math.floor(i / 8100) * 5, (Math.floor(i / 90) % 90) - 45),
            quat: new Quaternion(),
          },
          null,
          'ground',
        )
    })
    assert.ok(g.sim.build.parts.size > size * 0.9, `${g.sim.build.parts.size} pieces`)
    g.run(0.2)
    g.close()
  }
})

test('a build is read up to 100 km out, past that a guest leaves, and no host lets one get anywhere near', async () => {
  const LIMIT = 1e5, // `real` in src/net/messages.ts
    h = hosting()
  brick(h.sim, 3, true)
  h.join('Bo')
  const start = structuredClone(h.last('start')!),
    at = (x: number) => ({
      ...start,
      patch: { ...start.patch, groups: start.patch.groups.map(g => ({ ...g, t: [x, 5, 0] })) },
    })
  for (const [x, ends] of [
    [LIMIT, []],
    [LIMIT + 1, ['closed', 'over versions']],
  ] as const) {
    const g = visiting()
    await g.enter(at(0) as never)
    g.log.length = 0
    g.tell({ k: 'world', t: 0, patch: at(x).patch, seen: [] })
    g.run(0.5)
    assert.deepEqual(g.log, ends, `${x} m`)
  }
  assert.ok(SHORE * 10 < LIMIT, 'the world ends long before that')
})

test(`siege-isles: a match with bots can be read to its end and beyond (seed ${SEED})`, t => {
  const r = dice(SEED * 17),
    g = game('siege-isles', t),
    m = g.sim.match!,
    phases = new Set<string>()
  let pieces = 0
  for (let round = 0; round < 3 * ROUNDS; round++) {
    m.level = pick(r, LEVELS)
    for (let i = 0; i < 4 && m.phase !== 'play'; i++) {
      // Nobody says that they are done building: the clock does.
      if (m.phase !== 'build') for (const id of [0, 1]) m.ready(id)
      g.run(8, () => {
        const p = m.of(1)!,
          def = pick(r, ['brick-2x4', 'golden-frog', 'boulder', 'brick-1x1'])
        g.ask({
          do: 'place',
          def,
          color: 1,
          pos: [p.at.x + Math.floor(near(r, 12)) * 0.35, p.at.y, p.at.z + Math.floor(near(r, 12)) * 0.35],
          quat: [0, 0, 0, 1],
          group: 0,
          clip: null,
        })
      })
      if (String(m.phase) === 'build') m.left = 0.1
      g.run(0.2)
    }
    // The bots aim by chance, so a round may be over before these 25 seconds are.
    g.run(25, i => {
      phases.add(m.phase)
      if (i % 20 === 0)
        for (const id of [0, 1])
          act(g.sim, { id, pos: m.of(id)!.at, seat: null }, { do: 'fire', yaw: near(r, 4), pitch: r(), power: r() })
      if (i % 90 === 0) fling(g.sim, r)
    })
    phases.add(m.phase)
    pieces = Math.max(pieces, g.sim.build.parts.size)
    if (m.phase === 'play') m.left = 0.1
    g.run(1, () => phases.add(m.phase))
  }
  t.diagnostic(`${[...phases].join()}, up to ${pieces} pieces`)
  assert.ok(g.kinds.get('match') && phases.has('play') && phases.has('over'))
  g.close()
})

for (const island of ['beacon-keep', 'four-forts', 'training-ground'])
  test(`${island}: a battle can be read from the first blow to the last (seed ${SEED})`, t => {
    const r = dice(SEED * 23),
      g = game(island, t),
      b = g.sim.battle!
    let most = 0,
      far = 0
    for (let round = 0; round < 2 * ROUNDS; round++) {
      b.level = LEVELS.at(-1 - (round % LEVELS.length))!
      b.start()
      g.run(70, i => {
        // Nobody falls, so that every wave comes, on top of the last.
        for (const h of b.heroes) {
          h.health = h.max
          h.coins = 5000
        }
        if (b.beacon) b.beacon.health = b.beacon.max
        most = Math.max(most, b.foes.length)
        if (i % 60 === 0 && b.phase === 'rest') b.left = 0.1
        far = Math.max(far, b.round)
        // Now and then most of them fall at once, or the last wave would never come.
        if (i % 240 === 239) for (const f of b.foes) if (r() < 0.9) f.health = Math.min(f.health, 1)
        const me = b.of(0)?.intent
        if (me) {
          me.x = near(r, 1)
          me.z = near(r, 1)
          me.aim.set(near(r, 60), near(r, 30), near(r, 60))
          me.attack = r() < 0.5
          me.alt = r() < 0.2
          for (const n of [0, 1, 2] as const) me.skill[n] = r() < 0.1
        }
        if (i % 30 === 0)
          g.ask(r() < 0.5 ? { do: 'buy', site: Math.floor(r() * 12) } : { do: 'hero', id: pick(r, b.heroes).hero!.id })
        // What has been told to the page is taken by it.
        if (b.news.length > 300) b.news.splice(0, 100)
      })
      if (b.beacon) b.beacon.health = 0 // lost, so that the next may begin
      g.run(2)
    }
    t.diagnostic(`${most} foes at once, as far as wave ${far}`)
    assert.ok(g.kinds.get('fight')! > 100 && g.kinds.get('tales'))
    g.close()
  })

test(`rivet-works: every bench can be read through any test of any design (seed ${SEED})`, t => {
  const r = dice(SEED * 41),
    g = game('rivet-works', t),
    lab = g.sim.engineering!
  let tests = 0
  for (let round = 0; round < 2 * ROUNDS; round++) {
    for (const job of kitJobs) {
      const say = (a: object) => lab.ask(0, { do: 'workshop', job, version: lab.at(job).version, ...a } as WorkshopAct)
      say({ action: 'join' })
      for (let n = 0; n < 40 && (n < 8 || missing(job, lab.at(job).design)); n++) {
        const socket = Math.floor(r() * lab.at(job).design.length)
        say({ action: 'fit', socket, choice: 1 + Math.floor(r() * contracts[job].tray[socket].picks.length) })
      }
      if (!say({ action: 'test' })) tests++
    }
    g.run(45, i => {
      const { arms } = lab.freight,
        crane = Math.floor(r() * arms.length)
      if (i % 50 === 0)
        lab.freight.send({
          do: 'dispatch',
          crane,
          stop: arms[crane].stop,
          bay: Math.floor(r() * 4),
          version: lab.freight.version,
        })
    })
  }
  t.diagnostic(`${tests} tests run`)
  assert.ok(tests >= 6 && g.kinds.get('workshop'))
  g.close()
})

test(`blitz-bay: a whole game of football can be read (seed ${SEED})`, t => {
  const r = dice(SEED * 43)
  for (let round = 0; round < ROUNDS; round++) {
    const g = game('blitz-bay', t),
      f = g.sim.football!
    f.ask(0, { do: 'difficulty', level: pick(r, LEVELS) })
    f.ask(0, { do: 'kickoff' })
    let over = 0
    g.run(2700, i => {
      const { snap, phase } = f.field
      if (i % 6 || Math.floor(i / 900) % 2) return // half the time the clock has its way
      for (const id of [0, 1]) {
        const one = pick(r, [
          { do: 'call', snap, play: Math.floor(r() * 20) },
          { do: 'lock', snap },
          { do: 'hurry', snap },
          { do: 'steer', snap, x: near(r, 1), y: r() },
          { do: 'action', snap, button: pick(r, ['a', 'b', 'sprint', 'dive', 'tackle']) },
          { do: 'pass', snap, target: Math.floor(r() * 11) },
          { do: 'switch', snap },
          { do: 'timeout', snap },
          { do: 'huddle', snap },
          { do: 'kick', snap, phase: 'power', elapsed: r() },
          { do: 'kick', snap, phase: 'accuracy', elapsed: r() },
        ]) as never
        f.ask(id, one)
        if (phase === 'dead') f.ask(id, { do: 'huddle', snap })
      }
      if (phase === 'over') {
        over++
        f.ask(0, { do: 'kickoff' })
      }
    })
    t.diagnostic(`${f.field.snap} snaps, ${f.field.points.join(':')}, ${over} games over`)
    assert.ok(f.field.snap > 5)
    g.close()
  }
})

test('every island there is has its game above', () => {
  assert.deepEqual(
    ISLANDS.map(i => i.id).sort(),
    ['beacon-keep', 'blitz-bay', 'desert', 'four-forts', 'island', 'rivet-works', 'siege-isles', 'training-ground'],
    'a new island needs a game of its own in this file',
  )
})
