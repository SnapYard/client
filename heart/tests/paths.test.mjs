// Hold the personality fixed between probes to compare routes through the same physics.
// None of the companions know which way the test hopes they will go.
import assert from 'node:assert/strict'
import test from 'node:test'
import { creature, R, run, choosePath } from './builders.mjs'
import { FixedHeart as Expedition, preset } from './fixed-heart.mjs'
import { freshPersonality, shape, feel } from '../sim/personality.mjs'
import { trials } from './alternatives.mjs'
import { crossing, plan, observations } from '../sim/paths.mjs'
import { dropAt, slabPose, span } from '../sim/span.mjs'
import { voice } from '../sim/parts.mjs'

const seed = 103
const lesson = (net, [where, k, y], s = seed) => shape(net, observations[where], k, y, s).next
const trained = (...examples) => examples.reduce((net, ex) => lesson(net, ex), freshPersonality(seed))
const gold = ['signal', 0, 1],
  rash = ['drive', 0, 1],
  cautious = ['drive', 0, 0],
  curious = ['drive', 1, 1],
  friend = ['keeper', 3, 1]
const flyer = creature({ scale: 2, wing: 1.9 })
const task = { type: 'intent', mode: 'task' }
const pass = (trial, path, ok = true) => {
  assert.equal(trial.ok, ok, JSON.stringify(trial))
  assert.ok(trial.routes.includes(path), JSON.stringify(trial))
}
function field(t, stage, design, personality = freshPersonality(seed), charged = false, story = undefined) {
  const events = []
  const w = new Expedition(R, e => events.push(e), { progress: stage, charged })
  t.after(() => w.close())
  w.register(0, {
    name: 'Pip',
    design,
    seed,
    personality,
    story,
  })
  const m = w.members.get(0)
  const act = (op, id = 0) => assert.equal(w.action(id, op), '')
  const step = (sec, until = () => false) => {
    for (let i = 0; i < 120 * sec; i++) {
      w.step()
      if (until()) return true
    }
    return false
  }
  const until = (callback, n = 40) =>
    assert.ok(step(n, callback), JSON.stringify(w.sample().players.map(p => [p.mind, p.pet.p])))
  const shapeHere = ([where, trait, goal]) =>
    preset(w, 0, { trait, goal, mask: observations[where], rev: m.personality.rev })
  return { w, m, act, step, until, events, shapeHere }
}
test('Routes read learned parameters, never flags, counters or a memorized route. Generalization crosses gates.', () => {
  for (let i = 0; i < 128; i++) {
    const s = (i + 1) * 287999
    const original = freshPersonality(s)
    const learned = lesson(original, friend, s)
    assert.equal(crossing(original).route, 'clock')
    assert.equal(crossing(learned).route, 'duet')
    assert.equal(plan(learned, 'passage').path, 'vent')
    assert.equal(plan(original, 'passage').path, 'compare')
    assert.deepEqual(crossing({ ...original, params: learned.params }), crossing(learned))
    assert.deepEqual(crossing({ ...learned, params: original.params }), crossing(original))
    assert.ok(crossing(lesson(original, rash, s)).rush > 0.4)
    const onTime = crossing(lesson(lesson(original, cautious, s), gold, s))
    assert.equal(onTime.rush, 0)
    assert.ok(onTime.delay < 0.43 && onTime.pace > 0.92)
    assert.equal(crossing(lesson(original, curious, s)).route, 'brake')
  }
})

test('At the drain the same free build can weave, observe six gaps or physically lower all three wheels', () => {
  const d = creature({ legs: 4 })
  const trial = personality => {
    let openings = 0,
      last,
      depth = 0
    const result = run(0, d, {
      personality,
      observe(w, m) {
        if (m.brain.phase === 'Watching for an opening' && last !== m.brain.watching) {
          openings++
          last = m.brain.watching
        }
        depth = Math.min(depth, Math.max(...w.course.spinning.map(b => b.translation().y)))
      },
    })
    return { openings, depth, result }
  }
  const direct = trial(trained(['drain', 0, 1])),
    wait = trial(trained(['drain', 0, 0])),
    lever = trial(trained(['drain', 1, 1]))
  pass(direct.result, 'weave')
  pass(wait.result, 'patience')
  pass(lever.result, 'release')
  assert.equal(wait.openings, 6)
  assert.ok(wait.result.t > direct.result.t + 1)
  assert.equal(direct.depth, 0)
  assert.ok(lever.depth < -0.5)
  assert.ok(!lever.result.corrections.includes('gears'))
  assert.equal(run(0, creature({ jaw: false }), { personality: trained(['drain', 1, 1]) }).ok, false)
})
test('An attached scout really waits. Walking over or teaching it independence both work', t => {
  for (const accompany of [false, true]) {
    const { w, m, step, act, shapeHere, until } = field(t, 0, creature(), trained(['arch', 2, 1]))
    act(task)
    step(5)
    assert.equal(m.brain.waiting, 'arch')
    assert.ok(m.pet.rb.translation().z > 4.55)
    if (accompany) {
      w.input(0, { z: -1 })
      until(() => m.walker.body.translation().z < 6.8, 2)
      w.input(0, {})
    } else shapeHere(['arch', 2, 0])
    until(() => {
      return w.cleared
    }, 52)
    assert.equal(m.personality.rev, accompany ? 1 : 2)
  }
})

test('A lower core fails on the main risers but clears the shallow flight. A missing counterweight still matters.', () => {
  const configuration = { scale: 1, legs: 4, tail: 1, weight: 1 }
  const low = creature({ ...configuration, n: 2.15 })
  const careful = trained(['stairs', 0, 0])
  pass(run(1, low, { personality: trained(gold) }), 'scramble', false)
  pass(run(1, low, { personality: careful }), 'switchback')
  pass(run(1, creature(configuration), { personality: trained(gold) }), 'scramble')
  assert.equal(run(1, creature({ scale: 1, legs: 2 }), { personality: careful }).ok, false)
})

test('The slabs lift in reverse order and break directly under the runner. A mechanical lock holds them indefinitely.', () => {
  const s = { begin: 70, lock: false }
  assert.ok(slabPose(s, 71, 11).top > slabPose(s, 71, 0).top)
  for (let i = 0; i < span.tiles; i++) {
    const before = slabPose(s, 70 + span.ready + 0.001, i)
    assert.ok(Math.abs(before.y + 0.2 - span.level) < 1e-6 && Math.abs(before.tilt) < 1e-6)
    assert.ok(slabPose(s, 70 + dropAt(i) + 1, i).y < span.water)
    assert.ok(slabPose({ ...s, lock: true }, 480, i).y > 1)
  }
})

test('Same legs, same flight lesson. Wait too long, launch early, sprint, find the brake or cooperate.', () => {
  for (const [personality, path, reason] of [
    [trained(), 'clock', 'late'],
    [trained(rash), 'clock', 'early'],
    [trained(cautious, gold), 'clock'],
    [trained(curious), 'brake'],
    [trained(friend), 'duet'],
  ]) {
    let dropped = false,
      top = 0,
      brake = false,
      helper = false
    const result = run(2, flyer, {
      personality,
      coach: false,
      observe(w, m) {
        if (m.landed) {
          top = Math.max(top, -m.pet.rb.translation().z)
          dropped ||= m.pet.rb.translation().y < span.water
          brake ||= w.span?.latched && w.span.path === 'brake'
          helper ||= w.span?.latched && w.span.path === 'duet' && w.span.call != null
        }
      },
    })
    pass(result, path, !reason)
    assert.equal(dropped, !!reason)
    assert.equal(!!brake, path === 'brake')
    assert.equal(!!helper, path === 'duet')
    if (reason) assert.equal(result.reason, reason)
    else assert.ok(top > 103)
  }
})

test('A bad lesson has a visible consequence. Rehearsal, repeated attempts and stale messages cannot manufacture a crossing.', t => {
  const { w, m, act, until, step, events, shapeHere } = field(t, 2, flyer, trained(rash))
  act(task)
  const mistake = () => m.brain.cross?.phase === 'lesson'
  until(mistake)
  const old = m.brain.cross.id
  assert.equal(m.brain.cross.miss, 'early')
  step(7)
  assert.ok(!w.cleared && m.landed)
  const op = () => ({ type: 'attempt', id: m.brain.cross.id, rev: m.personality.rev })
  const wrong = op()
  act({ ...op(), path: 'brake', lock: true })
  assert.ok(w.action(0, wrong))
  until(mistake)
  assert.equal(m.brain.cross.miss, 'early')
  assert.notEqual(m.brain.cross.id, old)
  const obsolete = op()
  shapeHere(cautious)
  assert.ok(w.action(0, obsolete))
  act(op())
  until(mistake)
  assert.equal(m.brain.cross.miss, 'late')
  shapeHere(gold)
  act(op())
  until(() => w.cleared)
  assert.equal(events.filter(e => e.type === 'meadow').length, 1)
  assert.equal(events.filter(e => e.type === 'splash').length, 3)
  assert.equal(events.filter(e => e.type === 'unlock').length, 1)
  assert.equal(m.personality.count, 3)
  assert.equal(w.progress, 3)
})

test('Every missed crossing makes one splash and two-sided strokes, then a dry retry with the same lesson', t => {
  for (const [body, habit, miss] of [
    [flyer, trained(rash), 'early'],
    [flyer, trained(), 'late'],
    [creature({ scale: 0, wing: 1.9 }), trained(gold), 'slow'],
  ]) {
    const { w, m, act, until, events } = field(t, 2, body, habit)
    act(task)
    until(() => w.span?.splash)
    const hit = w.span.splash
    assert.equal(hit.unit, m.pet.a.u)
    assert.ok(Math.abs(hit.x) < span.width / 2 && hit.z < span.lip)
    const feet = m.pet.feet
    const left = feet[0]
    const right = feet.find(f => f.fore === left.fore && f.side !== left.side)
    let above = false,
      below = false,
      kickLeft = false,
      kickRight = false
    until(() => {
      const elapsed = w.t - hit.at
      const pet = w.sample().players[0].pet
      if (m.brain.cross.phase === 'lesson') return true
      assert.equal(m.brain.cross.phase, 'fall')
      assert.equal(pet.paddling, elapsed)
      assert.ok(!m.pet.onFloor && !w.cleared)
      below ||= pet.p.y < span.water
      above ||= below && pet.p.y > span.water + hit.unit * 0.54 && pet.alert > 0.6
      kickLeft ||= left.lift - right.lift > 0.86
      kickRight ||= right.lift - left.lift > 0.86
    }, 2.1)
    assert.ok(above && kickLeft && kickRight, miss)
    assert.ok(Math.abs(w.t - hit.at - span.paddleTime) < 0.01)
    assert.deepEqual(
      events.filter(e => e.type === 'splash').map(e => e.detail),
      [voice(seed, m.pet.a.mass).key],
    )
    assert.equal(m.brain.cross.miss, miss)
    assert.equal(w.sample().players[0].pet.paddling, undefined)
    assert.ok(!w.span && !w.cleared && m.landed && m.pet.rb.translation().y > span.level)
    assert.deepEqual(m.personality, habit)
  }
})

test('Whistling or rebuilding during a paddle cancels recovery without a second reset', t => {
  for (const command of [{ type: 'intent', mode: 'follow' }, { type: 'jack' }]) {
    const { w, m, act, until, step, events } = field(t, 2, flyer, trained(rash))
    act(task)
    until(() => w.span?.splash)
    step(0.28)
    act(command)
    step(2)
    assert.equal(w.sample().players[0].pet.paddling, undefined)
    assert.ok(!w.span && !m.brain.cross && !w.cleared && m.pet.rb.translation().y > 0)
    assert.equal(m.pet.sleep, command.type === 'jack')
    if (command.mode) assert.equal(m.brain.mode, command.mode)
    assert.equal(events.filter(e => e.type === 'splash').length, 1)
    assert.ok(!events.some(e => e.type === 'puzzled'))
  }
})

test('An alternate route never gives a new body free access to the meadow', t => {
  const { w, m, act, until } = field(t, 2, flyer)
  act(task)
  until(() => m.brain.cross?.phase === 'lesson')
  const attempt = { type: 'attempt', id: m.brain.cross.id, rev: m.personality.rev }
  act({ type: 'jack' })
  act({ type: 'fit', design: creature({ scale: 2 }) })
  assert.ok(!w.members.get(0).landed)
  assert.ok(w.action(0, attempt))
  act(task)
  until(() => !!w.members.get(0).brain.reason)
  assert.equal(w.cleared, false)
})

test('The caller can be either player. The helper steps on the far pad. A departure or a shy companion hands it to the keeper.', t => {
  for (const variant of ['help', 'guest', 'depart', 'shy']) {
    const caller = variant === 'guest' ? 1 : 0
    const helper = 1 - caller
    const { w, act, until } = field(t, 2, flyer, trained(friend))
    w.register(1, {
      seed,
      name: 'Pico',
      design: flyer,
      personality: variant === 'shy' ? trained(['keeper', 3, 0]) : trained(friend),
    })
    act(task, caller)
    until(() => w.t >= 0.77)
    act(task, helper)
    until(() => w.span?.helper != null || w.span?.call != null)
    assert.equal(w.span.id, caller)
    if (variant !== 'shy') assert.equal(w.span.helper, helper)
    if (variant === 'depart') w.remove(helper)
    until(() => w.span?.latched)
    if (variant === 'shy' || variant === 'depart') assert.ok(w.span.call != null)
    else {
      const pet = w.members.get(helper).pet,
        p = pet.rb.translation()
      assert.equal(w.span.call, null)
      assert.ok(Math.hypot(p.x - span.switch.x, p.z - span.switch.z) < 0.53 && pet.onFloor)
    }
    until(() => w.cleared)
    assert.equal(w.deliveredBy, caller)
  }
})

test('At the gorge, a loaded flyer needs a column of rising air. Good wing placement is still needed.', () => {
  const body = wing => creature({ scale: 2, legs: 4, weight: 1, tail: 2, wing, seat: 1 })
  for (const [wing, bold, careful] of [
    [2.7, false, false],
    [3.1, false, true],
    [5.8, true, true],
  ]) {
    const trial = y => run(3, body(wing), { ride: true, habits: false, personality: trained(['sky', 0, y]) })
    pass(trial(1), 'direct', bold)
    pass(trial(0), 'thermal', careful)
  }
})

test('The wing rush follows the three real updrafts. The straight line to the gate stays quiet.', t => {
  for (const [wing, side] of [
    [3.1, 0],
    [5.8, 0],
    [5.8, 1],
  ]) {
    const design = creature({ ...trials.lift[1], wing })
    const { w, act, until, events } = field(t, 3, design, trained(['sky', 0, side]))
    act({ type: 'ride' })
    act(task)
    until(() => w.cleared)
    assert.deepEqual(
      events.filter(e => e.type === 'updraft').map(e => e.detail),
      side ? [] : [0, 1, 2],
    )
  }
})

test('The same keeper lesson carries into the vault. Shyness or focus prefers the low route, curiosity or friendliness the high turn.', () => {
  const tall = creature({ scale: 1, legs: 4, n: 2.25 })
  const small = creature({ legs: 2 })
  // The high turn has a gate, which the keeper opens for a friend.
  const story = { lessons: [], events: ['keeper'] }
  const trial = (d, net) => run(4, d, { personality: net, habits: false, story })
  assert.equal(trial(small, trained()).ok, false)
  assert.ok(feel(trained(friend), 17).values[3] > feel(trained(), 17).values[3])
  for (const ex of [friend, ['passage', 1, 1], ['passage', 1, 0], ['passage', 3, 0]]) {
    const p = ex[2] ? 'vent' : 'duct'
    pass(trial(small, trained(ex)), p)
    pass(trial(tall, trained(ex)), p, p === 'vent')
  }
  assert.equal(trial(creature({ jaw: false }), trained(friend)).ok, false)
})

test('The Heart’s high socket can be reached directly or by circling the warm vents. Small wings need the lift.', () => {
  for (const [tail, wing, straight] of [
    [3, 2.45, false],
    [2, 2.3, true],
    [2, 3.5, true],
    [2, 5.8, true],
  ]) {
    const d = creature({ scale: 2, legs: 4, weight: 1, tail, wing, coil: true })
    const trial = ex => run(4, d, { personality: trained(ex), charged: true, habits: false })
    pass(trial(rash), 'ascend', straight)
    pass(trial(cautious), 'spiral')
  }
})

test('On Echo Walk an independent creature goes to the next pad first. The same body can keep pace after a lesson on staying close.', t => {
  for (const y of [0, 1]) {
    const { w, act, step, until } = field(t, 1, creature({ legs: 4 }), trained(['pair', 2, y]))
    act({ type: 'echo' })
    const m = w.members.get(0)
    step(0.7)
    w.input(0, { z: -1 })
    until(() => m.lane.launched, 2)
    w.input(0, {})
    step(5, () => {
      return false
    })
    assert.equal(m.brain.path, y ? 'match' : 'lead')
    assert.equal(m.lane.pet, !y)
    assert.equal(m.lane.lit, 0)
    for (let i = 1; i <= 3; i++) {
      act({ type: 'guide' })
      until(() => {
        return m.lane.lit === i
      }, 24)
    }
  }
})

test('A first outing can become a switch search by teaching a habit back at the entrance.', t => {
  const { act, m, w, until, shapeHere } = field(t, 0, creature({ legs: 4 }))
  act(task)
  until(() => m.brain.encounter?.where === 'gears')
  assert.equal(m.brain.path, 'weave')
  act({ type: 'jack' })
  act({ type: 'fit', design: creature({ legs: 4 }) })
  shapeHere(['drain', 1, 1])
  act(task)
  until(() => w.brake != null)
  assert.equal(w.members.get(0).brain.path, 'release')
  until(() => w.cleared)
  assert.equal(w.members.get(0).personality.count, 1)
})
test('A cautious creature actually waits for gaps while both temperaments know how to dodge.', t => {
  for (const y of [0, 1]) {
    const { act, m, w, until } = field(t, 0, creature(), trained(['drain', 0, y]))
    act(task)
    let waited = false
    until(() => {
      if (m.brain.heldFor) waited = true
      return w.cleared
    })
    assert.equal(waited, !y)
  }
})
test('One habit correction changes the outcome on the same attempt, with unchanged parts, passenger and skills', t => {
  for (const [stage, options, [mask, k, y], initial, next] of Object.values(trials)) {
    const d = creature(options)
    const old = shape(freshPersonality(seed), mask, k, y, seed).next
    const { w, m, act, step, until } = field(t, stage, d, old, !!options.coil, {
      lessons: [],
      // The keeper's gate in the vault opens for a friend.
      events: stage === 4 ? ['keeper'] : [],
    })
    if (options.seat) act({ type: 'ride' })
    const first = m.personality.count
    act(task)
    until(() => m.brain.reason)
    assert.equal(m.brain.offer, initial)
    step(3.5)
    preset(w, 0, { mask, trait: k, goal: 1 - y, rev: m.personality.rev })
    act(task)
    until(() => m.brain.path === next)
    if (options.seat) assert.equal(m.mounted, m.id)
    until(
      () => {
        choosePath(w)
        return w.cleared || (stage === 4 && (options.coil ? w.waking : w.charged))
      },
      options.coil ? 75 : 40,
    )
    if (options.seat) assert.equal(m.passengers.length, 1)
    assert.equal(m.personality.count, first + 1)
    assert.deepEqual(m.pet.design, d)
  }
})

test('A soft landing can charge the pedestal, even if the wings never carry the body higher than needed', () => {
  for (const idle of [0, 0.25, 1.4, 3, 8.7]) {
    const d = creature({ scale: 2, legs: 4, weight: 1, tail: 2, wing: 2.3, coil: true })
    const r = run(4, d, { idle, personality: trained(rash), charged: true, habits: false })
    pass(r, 'ascend')
  }
})
