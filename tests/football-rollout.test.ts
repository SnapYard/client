import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { defense } from '../src/core/football/book.ts'
import { base, distance, empty, LIMIT, qb, targets, type Field } from '../src/core/football/field.ts'
import { align, duty, individual, matchup, rush } from '../src/core/football/plays.ts'
import { assignment } from '../src/core/football/pursuit.ts'
import { stepUp, tuckRead } from '../src/core/football/rollout.ts'

const dt = 1 / 120
const plays = [0, 4, 8, 12]
const beaten = ['down', 'spin', 'engaged', 'pancake']
const named = (name: string) => defense.findIndex(d => d.name === name)
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

/** How far the most open receiver is from the nearest defender on his feet. */
function widest(s: Field) {
  const up = s.players.slice(11).filter(p => !beaten.includes(p.move))
  return Math.max(...targets.map(r => Math.min(...up.map(p => distance(p, s.players[r])))))
}
/** Play one down. The quarterback rolls to one side behind the line, drifting toward
 * it, or stands in the pocket. With `run` he takes off after two seconds. */
function down(d: number, o: number, wing: number, roll: number, look: (s: Field, t: number) => void, run = false) {
  let state = 7919 + o * 97 + d * 37
  const g = new Football(
    { drives: 2, huddle: 30 },
    () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296,
  )
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    { snap } = s
  Object.assign(s, { spot: 40, line: 50 })
  g.ask(0, { do: 'call', play: o, snap })
  s.calls[1] = d
  s.wing[0] = wing
  g.ask(0, { do: 'lock', snap })
  g.step(1.81)
  for (let n = 0; s.phase === 'live' && n < 2400; n++) {
    const t = LIMIT - s.left,
      q = s.players[0]
    if (roll && n % 6 === 0) {
      const off = run && t > 2,
        wide = q.x * roll
      const y = off ? 1 : wide > 6 && q.y < s.spot - 0.9 ? 0.3 : 0
      g.ask(0, { do: 'steer', snap, x: roll * (off ? 0.25 : wide > 17 ? 0.05 : 0.9), y })
      if (off && s.passed && !q.rest) g.ask(0, { do: 'action', snap, button: 'burst' })
    }
    look(s, t)
    if (!run && t > 3) break
    g.step(dt)
  }
  return s
}
function openness(d: number, roll: boolean) {
  const seen: number[] = []
  for (const o of plays)
    for (const wing of [-1, 1])
      for (const side of roll ? [-1, 1] : [0])
        down(d, o, wing, side, (s, t) => {
          if (t > 1.8 && !s.passed && !s.hold) seen.push(widest(s))
        })
  return seen.length ? mean(seen) : 0
}

test('rolling out frees nobody: the most open receiver is covered about as well as from the pocket, on every call', () => {
  for (const [d, call] of defense.entries()) {
    const pocket = openness(d, false),
      roll = openness(d, true)
    // Some rushes get home before a receiver can come open. Then there is nothing to compare.
    if (!pocket || !roll) continue
    if (['Cover 1', 'Two man', 'QB spy', 'Robber'].includes(call.name))
      assert.ok(roll < 3.2, `${call.name} ${roll.toFixed(2)}`)
    assert.ok(roll < pocket + 2, `${call.name} ${pocket.toFixed(2)} to ${roll.toFixed(2)}`)
  }
})

test('a man defender stays with his receiver however far the quarterback rolls', () => {
  for (const name of ['Cover 1', 'Two man', 'QB spy', 'Robber']) {
    const d = named(name)
    for (const o of plays)
      for (const side of [-1, 1]) {
        const gaps: number[] = []
        const s = down(d, o, 1, side, (f, t) => {
          if (t < 1.8 || f.passed || f.hold) return
          for (let n = 4; n < 11; n++)
            if (individual(duty(f, base(1) + n)))
              gaps.push(distance(f.players[base(1) + n], f.players[qb(f) + matchup(f, n)]))
        })
        if (gaps.length) assert.ok(mean(gaps) < 3.4, `${name} ${o} ${mean(gaps).toFixed(2)}`)
        assert.ok(s.players[0].x * side > 4)
      }
  }
})

/** A quarterback wide of the pocket and running at the line. */
function scene(name: string) {
  const s = empty()
  s.phase = 'live'
  s.left = LIMIT - 2.4
  s.calls = [0, named(name)]
  align(s)
  Object.assign(s.players[0], { x: 14, y: s.spot - 1, vx: 1, vy: 6 })
  for (let i = 11; i < 15; i++) s.players[i].move = 'engaged'
  return s
}
const after = (s: Field) =>
  s.players
    .map((_, i) => i)
    .filter(i => i > 10 && !rush(duty(s, i)) && duty(s, i) !== 'spy' && assignment(s, i)?.shirt === 0)

test('at most one free underneath defender steps up to a quarterback who can still throw', () => {
  for (const call of defense) {
    const s = scene(call.name)
    for (const r of targets) Object.assign(s.players[r], { x: -24 + r, y: s.spot + 30 })
    const up = after(s)
    assert.ok(up.length <= 1, call.name)
    for (const i of up) assert.ok(!individual(duty(s, i)))
  }
  const s = scene('Cover 2')
  for (const r of targets) Object.assign(s.players[r], { x: -24 + r, y: s.spot + 30 })
  const [help] = after(s)
  assert.ok(help > 10)
  assert.equal(stepUp(s), help)
  // Not while he only drifts, not from deep, not with a receiver there and not if a rusher has him.
  s.players[0].vy = 1.2
  assert.equal(stepUp(s), -1)
  Object.assign(s.players[0], { y: s.spot - 4, vy: 6 })
  assert.equal(stepUp(s), -1)
  s.players[0].y = s.spot - 1
  Object.assign(s.players[14], { x: 15, y: s.spot + 1, move: 'idle' })
  assert.equal(stepUp(s), -1)
  s.players[14].move = 'engaged'
  for (const i of [...Array(11).keys()].slice(4)) {
    const p = s.players[11 + i]
    Object.assign(s.players[1 + (i % 5)], { x: p.x, y: p.y })
  }
  assert.notEqual(stepUp(s), help)
})

test('only the contain player on his side goes after a rollout', () => {
  for (const side of [-1, 1]) {
    const s = scene('Force wide')
    Object.assign(s.players[0], { x: 9 * side, y: s.spot - 4, vy: 0 })
    const kinds = [4, 6].map(n => {
      const i = base(1) + n
      return [Math.sign(s.players[i].x) === side, assignment(s, i)?.kind]
    })
    assert.deepEqual(Object.fromEntries(kinds.map(([near, kind]) => [near ? 'near' : 'far', kind])), {
      near: 'contain',
      far: 'zone',
    })
  }
})

test('once he crosses the line the coverage comes off him after a read, sooner for a better or a watching defender', () => {
  const s = scene('Cover 1')
  const man = base(1) + 7
  Object.assign(s.players[man], { x: -18, y: s.spot + 12, vy: 0 })
  assert.equal(tuckRead(s, man, 0.25), 0.25)
  assert.ok(tuckRead(s, man, 0.195) < tuckRead(s, man, 0.306))
  s.players[man].vy = 7
  assert.ok(tuckRead(s, man, 0.25) > 0.25)
  assert.ok(tuckRead(s, base(1) + 9, 0.25) < 0.25)
  assert.equal(tuckRead(s, base(1) + 2, 0.25), 0)
})

test('the defense closes on a quarterback who has crossed the line', () => {
  for (const name of ['Cover 1', 'Two man', 'Cover 2', 'Cover 3', 'Quarters'])
    for (const side of [-1, 1]) {
      const s = down(named(name), 0, 1, side, () => undefined, true)
      assert.ok(s.players[0].y > s.spot && s.phase === 'dead')
      const near = s.players.slice(11).filter(p => distance(p, s.players[0]) < 8)
      assert.ok(near.length >= 3, `${name} ${near.length}`)
    }
})

test('a quarterback who tucks and runs gets some yards and never a free fifteen', () => {
  const gains: number[] = []
  for (const [d, call] of defense.entries()) {
    const own: number[] = []
    for (const o of plays)
      for (const wing of [-1, 1])
        for (const side of [-1, 1]) own.push(down(d, o, wing, side, () => undefined, true).gain)
    gains.push(...own)
    assert.ok(mean(own) < 13, `${call.name} gives up ${mean(own).toFixed(1)}`)
  }
  const long = gains.filter(g => g >= 15).length
  assert.ok(mean(gains) < 6, `${mean(gains).toFixed(1)} a run`)
  assert.ok(long < gains.length * 0.06, `${long} of ${gains.length} went fifteen yards`)
})
