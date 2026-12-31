// The Windhover: the first reward that flies. Everything it promises is shown here in the game's own physics.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { assemble } from '../src/core/boatyard.ts'
import type { Part } from '../src/core/build.ts'
import { clash, spotOf } from '../src/core/build/shapes.ts'
import { def } from '../src/core/catalog.ts'
import { isKit, Plan, tidyKit } from '../src/core/kit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STUD } from '../src/core/units.ts'
import { channelOf, pushOf } from '../src/core/vehicle.ts'
import { press } from '../src/core/vehicle/channels.ts'
import { run } from './help.ts'
import { carry, FLAT, launch, type Ride } from './skimmers.ts'

await RAPIER.init()
const { name, pieces } = JSON.parse(readFileSync(new URL('./fixtures/windhover.json', import.meta.url), 'utf8')) as {
  name: string
  pieces: Parameters<typeof assemble>[1]
}
/** The keys that switch its lift stones: all it has to climb with, and the small pair that sets it down. */
const LIFT = 2,
  LANDING = 4

const say = (what: string, o: Record<string, number>) =>
  console.log(
    `  ${what}: ${Object.entries(o)
      .map(([k, v]) => `${k} ${v.toFixed(2)}`)
      .join(', ')}`,
  )

/** Stood up on its jack on level ground, then let down and sat in, and moved to where there is room ahead. */
function ready(yaw = 0, aboard = true) {
  const sim = new Sim(RAPIER, new Terrain(FLAT, []))
  sim.worms.list.length = 0 // they come up wherever they like
  const parts = assemble(sim, pieces),
    r = launch(
      sim,
      parts.find(p => p.def.seat)!,
      false,
    )
  sim.build.remove(
    parts.find(p => p.def.jack)!,
    false,
  )
  run(sim, 2)
  carry(r, 60, 235, yaw)
  run(sim, 2)
  if (aboard) {
    sim.character.sit(r.seat)
    r.machine().occupied = true
    r.ease()
  }
  r.hit.most = 0
  return { ...r, now: r.now, parts: parts.filter(p => !p.def.jack) }
}
type Craft = ReturnType<typeof ready>
const skids = (r: Craft) => r.parts.filter(p => p.def.runner),
  clear = (r: Craft) => Math.min(...r.gaps(skids(r)))
/** Its nose up and its right wing up, in degrees. */
function lean(r: Craft) {
  const q = new Quaternion().copy(r.body().rotation() as Quaternion),
    up = (v: Vector3) => (Math.asin(v.applyQuaternion(q).y) * 180) / Math.PI
  return { nose: up(new Vector3(0, 0, -1)), right: up(new Vector3(1, 0, 0)) }
}
const whole = (r: Craft, why: string) => {
  assert.deepEqual(r.lost, [], `${why}: nothing broke off`)
  assert.equal(r.sim.character.seat, r.seat, `${why}: the pilot is still aboard`)
}
const steer = (r: Ride, throttle: number, turn = 0) => Object.assign(r.c, { throttle, steer: turn })
/** Up in the air and on its way. */
function flying(seconds: number, yaw = 0) {
  const r = ready(yaw)
  press(r.machine(), LIFT)
  steer(r, 1)
  run(r.sim, seconds)
  return r
}

test('its pieces stand up as one, none inside another, the same on both sides', () => {
  assert.equal(name, 'Windhover')
  const sim = new Sim(RAPIER, new Terrain(FLAT, [])),
    parts = assemble(sim, pieces),
    count = (f: (p: Part) => unknown) => parts.filter(f).length
  assert.ok(parts[0].def.jack)
  assert.deepEqual([count(p => p.def.jack), count(p => p.def.seat)], [1, 1])
  assert.equal(new Set([...sim.build.mechanism(parts[0].links[0])].map(l => l.part)).size, pieces.length, 'all one')
  const spots = parts.map(p => spotOf(p.def, p.links[0]))
  spots.forEach((a, i) =>
    spots.slice(i + 1).forEach((b, k) => {
      assert.ok(!clash(sim.build, a, b), `${pieces[i]} is inside ${pieces[i + 1 + k]}`)
    }),
  )
  const other = (id: string) => id.replace(/left|right/, s => (s === 'left' ? 'right' : 'left'))
  for (const [id, color, x, y, z] of pieces)
    assert.ok(
      pieces.some(p => p[0] === other(id) && p[1] === color && p[2] === -x && p[3] === y && p[4] === z),
      `nothing opposite ${id} at ${x}, ${y}, ${z}`,
    )
  const box = (k: 'w' | 'd', at: 2 | 4) =>
    Math.max(...pieces.map(p => p[at] + def(p[0])[k] / 2)) - Math.min(...pieces.map(p => p[at] - def(p[0])[k] / 2))
  say('size, meters', { span: box('w', 2) * STUD, long: box('d', 4) * STUD, pieces: pieces.length })
})

test('it packs into My builds and stands up from there', () => {
  const sim = new Sim(RAPIER, new Terrain(FLAT, [])),
    parts = assemble(sim, pieces),
    kit = tidyKit(sim.build.pack(parts[0].links[0])!)
  assert.ok(isKit({ ...kit, id: 'x', name, at: 0 }))
  assert.equal(new Plan(kit, 0).parts.length, pieces.length)
})

test('it stands still on its skids, and its keys are those of other aircraft', () => {
  const r = ready(),
    m = r.machine(),
    from = r.now(),
    com = r.body().localCom()
  assert.deepEqual(r.sim.vehicles.flyKeys(m), { w: [1], a: [5], s: [3], d: [6] })
  const lifts = r.parts.filter(p => p.def.lift),
    weight = r.body().mass() * 9.81,
    sum = (n: number) => lifts.filter(p => channelOf(p) === n).reduce((s, p) => s + p.def.lift!, 0)
  assert.ok(sum(LANDING) > weight * 0.8 && sum(LANDING) < weight, 'the small pair nearly holds it')
  assert.ok(sum(LIFT) > weight * 1.3, 'the big pair takes it up')
  run(r.sim, 20)
  const s = r.now()
  say('at rest', { mass: r.body().mass(), 'middle of its weight aside': com.x, tilt: s.tilt })
  assert.ok(Math.hypot(s.x - from.x, s.z - from.z) < 0.02 && s.tilt < 0.2 && s.speed < 0.01)
  whole(r, 'standing')
})

test('a wingtip jet pushes up as well as ahead', () => {
  const push = pushOf(def('windhover-jet'), new Vector3()),
    plain = pushOf(def('thruster'), new Vector3())
  assert.ok(push.y > 0 && push.z < 0 && Math.abs(push.length() - def('windhover-jet').thrust!) < 1e-6)
  assert.ok(plain.y === 0 && plain.z === -def('thruster').thrust!)
})

test('W and 2 take it off level ground within a short run, and up', () => {
  const r = ready(),
    from = r.now()
  press(r.machine(), LIFT)
  steer(r, 1)
  let ran = 0
  run(r.sim, 6, () => {
    if (!ran && clear(r) > 0.1) ran = from.z - r.now().z
  })
  const a = r.now()
  run(r.sim, 4)
  const b = r.now()
  say('take-off', { run: ran, 'height after 6 s': clear(r), climb: (b.y - a.y) / 4, speed: b.speed, hit: r.hit.most })
  assert.ok(ran > 0 && ran < 15)
  assert.ok((b.y - a.y) / 4 > 2.5 && b.speed > 20)
  assert.ok(Math.abs(b.x - from.x) < 2 && b.tilt < 6, 'straight ahead')
  whole(r, 'taking off')
})

test('at its ceiling it flies level with nobody correcting it', () => {
  // Around and around until it is as high as it goes, and then straight on to the north.
  const r = flying(4)
  steer(r, 1, 1)
  run(r.sim, 30)
  for (let i = 0; i < 1800 && Math.abs(r.now().yaw - 15) > 3; i++) run(r.sim, 1 / 120)
  steer(r, 1)
  run(r.sim, 5)
  const from = r.now()
  let nose = 0,
    wing = 0,
    low = Infinity,
    high = 0
  run(r.sim, 6, () => {
    const l = lean(r),
      { y } = r.now()
    nose = Math.max(nose, Math.abs(l.nose))
    wing = Math.max(wing, Math.abs(l.right))
    low = Math.min(low, y)
    high = Math.max(high, y)
  })
  const s = r.now(),
    off = Math.abs(((s.yaw - from.yaw + 540) % 360) - 180)
  say('level', { height: s.y, 'rise and fall': high - low, nose, wing, 'off its course': off, speed: s.speed })
  assert.ok(high - low < 3 && nose < 6 && wing < 3 && off < 2)
  whole(r, 'level')
})

test('A and D turn it, leaning into the turn like a bird, and it comes level again', () => {
  for (const way of [-1, 1]) {
    const r = flying(4)
    steer(r, 1, way)
    let was = r.now().yaw,
      turned = 0,
      most = 0,
      bank = 0
    run(r.sim, 6, t => {
      const s = r.now()
      turned += ((s.yaw - was + 540) % 360) - 180
      was = s.yaw
      most = Math.max(most, s.tilt)
      if (t > 1) bank += lean(r).right / (5 * 120)
    })
    say(way < 0 ? 'left' : 'right', { turned, 'a second': turned / 6, bank, 'leaned at most': most })
    assert.ok(turned * -way > 120, 'more than a third of a circle in six seconds')
    // To the left its right wing is up.
    assert.ok(bank * -way > 5 && most < 32)
    steer(r, 1)
    run(r.sim, 5)
    assert.ok(r.now().tilt < 6, `level again: ${r.now().tilt.toFixed(1)}`)
    whole(r, 'turning')
  }
})

/** Watches its nose and its right wing for so many seconds, in degrees. */
function watch(r: Craft, seconds: number) {
  const seen: { t: number; nose: number; right: number }[] = []
  run(r.sim, seconds, t => seen.push({ t, ...lean(r) }))
  return seen
}
type Seen = ReturnType<typeof watch>
/** From the least to the most, from a moment on. */
const sway = (seen: Seen, of: 'nose' | 'right', since = 0) => {
  const all = seen.filter(s => s.t >= since).map(s => s[of])
  return Math.max(...all) - Math.min(...all)
}
/** How far it ever is from where it ends up, from a moment on. */
const off = (seen: Seen, of: 'nose' | 'right', since = 0) =>
  Math.max(...seen.filter(s => s.t >= since).map(s => Math.abs(s[of] - seen.at(-1)![of])))

test('it goes up level and calm, and its nose does not rock when the jets come on or go off', () => {
  const r = ready()
  press(r.machine(), LIFT)
  const up = watch(r, 10)
  steer(r, 1)
  const on = watch(r, 14)
  steer(r, 0)
  const coast = watch(r, 8),
    [hangs, flies] = [up.at(-1)!.nose, on.at(-1)!.nose]
  say('nose, degrees', {
    hanging: hangs,
    'at full jets': flies,
    'swings as they come on': sway(on, 'nose'),
    'and go off': sway(coast, 'nose'),
    'still sways hanging': sway(up, 'nose', 3),
    'and flying': sway(on, 'nose', 3),
  })
  assert.ok(Math.abs(hangs) < 2 && Math.abs(flies) < 2 && Math.abs(hangs - flies) < 1.5, 'level, with jets or without')
  assert.ok(
    [up, on, coast].every(s => sway(s, 'nose', 3) < 0.5),
    'and still',
  )
  // Straight to where it stays, with no second swing.
  assert.ok(sway(on, 'nose') < 3 && sway(coast, 'nose') < 3, 'no nod')
  for (const s of [up, on, coast]) assert.ok(sway(s, 'right') < 0.1, 'its wings stay level')
  whole(r, 'going up and ahead')
})

test('it turns at once, and comes level again without rolling over to the other side', () => {
  const r = flying(10)
  for (const way of [-1, 1]) {
    const from = r.now().yaw
    steer(r, 1, way)
    const turn = watch(r, 2),
      turned = Math.abs(((r.now().yaw - from + 540) % 360) - 180)
    steer(r, 1)
    const after = watch(r, 5),
      bank = Math.max(...turn.map(s => -way * s.right)),
      over = Math.max(...after.map(s => way * s.right)),
      dive = Math.min(...turn.map(s => s.nose))
    say(way < 0 ? 'left for 2 s' : 'right for 2 s', {
      turned,
      bank,
      'nose down to': dive,
      'over to the other side': over,
      'off level after 1.5 s': off(after, 'right', 1.5),
    })
    assert.ok(turned > 40 && bank > 10 && bank < 20, 'it leans into it, and goes round')
    assert.ok(dive > -6, 'without a dive')
    assert.ok(over < 1.5, 'one swing back, to level')
    assert.ok(off(after, 'right', 1.5) < 0.6 && off(after, 'nose', 1.5) < 0.6, 'and there it stays')
  }
  whole(r, 'turning')
})

test('S slows it in the air', () => {
  const r = flying(6),
    was = r.now().speed
  steer(r, -1)
  let t = 0
  run(r.sim, 6, now => {
    if (!t && r.now().speed < 3) t = now
  })
  say('braking', { from: was, 'seconds to a standstill': t })
  assert.ok(t > 0 && t < 5)
  whole(r, 'braking')
})

test('2 again brings it down on its small stones, and it lands whole, standing or at speed', () => {
  for (const ahead of [0, 1]) {
    const r = flying(5)
    steer(r, ahead)
    run(r.sim, ahead ? 0.1 : 6)
    press(r.machine(), LIFT)
    r.hit.most = 0
    const top = clear(r)
    let sink = 0,
      down = 0,
      speed = 0
    run(r.sim, 30, t => {
      if (down) return
      sink = Math.min(sink, r.now().climb)
      // Flown down, and let go of near the ground.
      if (ahead && clear(r) < 3) steer(r, 0)
      if (clear(r) < 0.02) {
        down = t
        speed = r.now().speed
      }
    })
    const s = r.now()
    say(ahead ? 'down at speed' : 'straight down', {
      from: top,
      seconds: down,
      sink,
      'speed at touch': speed,
      hit: r.hit.most,
    })
    assert.ok(down > 0 && s.speed < 0.05 && s.tilt < 1, 'it stands')
    whole(r, 'landing')
  }
})

test('running along its wings from the hull to the very ends knocks nothing off it', () => {
  const r = ready(0, false),
    c = r.sim.character,
    hull = r.sim.build.worldPose(r.parts.find(p => p.def.id === 'windhover-waist')!.links[0]).pos.clone(),
    out = () => Math.abs(c.pos.x - hull.x)
  let fastest = 0
  for (const side of [-1, 1])
    for (const dz of [0.2, 0.3, 0.4])
      for (const fast of [true, false]) {
        c.teleport(new Vector3(hull.x + side * 5, hull.y + 1.6, hull.z + dz))
        let way = 0,
          [near, far] = [9, 0]
        run(r.sim, 9, t => {
          if (t > 0.6 && !way) way = 1
          if (out() > 5.6) way = -1
          if (out() < 1.6) way = 1
          r.sim.input.run = fast
          r.sim.input.x = way * side
          near = Math.min(near, out())
          far = Math.max(far, out())
          fastest = Math.max(fastest, r.now().speed)
        })
        const up = c.pos.y - hull.y
        assert.ok(
          near < 2.6 && far > 5.5 && up > 0.4,
          `up on it from ${near.toFixed(1)} to ${far.toFixed(1)} m, at ${up.toFixed(2)}`,
        )
      }
  // And a drop from high up, onto the very end of a wing.
  r.sim.input.x = 0
  c.teleport(new Vector3(hull.x + 6.7, hull.y + 7, hull.z + 0.7))
  run(r.sim, 4)
  say('walked on', { 'it moved at': fastest, tilt: r.now().tilt, 'stands on the tip, meters up': c.pos.y - hull.y })
  assert.ok(c.pos.y - hull.y > 0.8)
  assert.deepEqual(r.lost, [])
  assert.equal(r.sim.build.groups.size, 1)
  assert.ok(fastest < 1 && r.now().tilt < 3)
})
