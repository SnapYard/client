import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defense } from '../src/core/football/book.ts'
import { width } from '../src/core/football/builds.ts'
import { distance, empty, LIMIT, type Field } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { Scouting } from '../src/core/football/scouting.ts'
import { Snap } from '../src/core/football/snap.ts'

function helpers(s: Field, staff: Scouting) {
  align(s)
  const bracket = staff.bracket(s)!
  const pair = s.players
    .map((_, i) => i)
    .filter(i => bracket.watches(i))
    .sort((a, b) => s.players[a].y - s.players[b].y)
  assert.equal(pair.length, 2)
  for (const i of pair) {
    for (const [j, p] of s.players.entries()) {
      if (j !== i) assert.ok(distance(s.players[i], p) >= width(s, i, j) - 0.0001)
    }
  }
  return { bracket, low: pair[0], high: pair[1] }
}

test('a deep outside throw can keep safety help after a change of receiver, on either wing', () => {
  for (const wing of [-1, 1]) {
    for (const [play, checkdown] of [
      [6, 3],
      [10, 5],
    ]) {
      const s = empty(),
        staff = new Scouting()
      s.level = 'hard'
      s.wing[0] = wing
      s.calls = [play, 0]
      staff.record(s, 1, 25, -22 * wing)
      staff.record(s, checkdown, 4, 4 * wing)
      // New play and wing, same shirt. The help must line up on his new side.
      s.wing[0] = -wing
      for (const next of [play, 0, 21]) {
        s.calls = [next, 12]
        staff.adjust(s, () => 0)
        assert.equal(staff.mark, 1)
        assert.equal(s.calls[0], next)
        const { low, high } = helpers(s, staff)
        assert.ok([low, high].every(i => Math.abs(s.players[i].x - s.players[1].x) < 4))
      }
      s.level = 'easy'
      staff.adjust(s, () => 0)
      assert.equal(staff.mark, 0)
      s.level = 'hard'
      s.seats[2].owner = 1
      s.calls = [play, 9]
      staff.adjust(s, () => 0)
      assert.deepEqual(s.calls, [play, 9])
      assert.equal(staff.mark, 0)
    }
  }
})

test('alternating two targets can draw man underneath or a safety over the deep route', () => {
  for (const [play, short, other, depth] of [
    [5, 1, 5, 4],
    [3, 4, 2, 17],
    [8, 5, 1, 26],
    [14, 2, 4, 22],
  ]) {
    const s = empty(),
      staff = new Scouting()
    s.level = 'medium'
    s.calls = [play, 0]
    staff.record(s, short, 4, 0)
    staff.record(s, other, depth, 0)
    staff.adjust(s, () => 0)
    assert.equal(staff.mark, 0)
    assert.equal(defense[s.calls[1]].name, 'Two man')
    staff.record(s, short, 5, 0)
    staff.adjust(s, () => 0)
    if (depth > 13) assert.equal(staff.mark, other)
    else {
      assert.equal(staff.mark, 0)
      assert.equal(defense[s.calls[1]].name, 'Cover 1')
    }
    // No guaranteed double, and a third target breaks the sequence.
    staff.adjust(s, () => 0.6)
    assert.equal(staff.mark, 0)
    staff.record(s, 3, 7, 0)
    staff.adjust(s, () => 0)
    assert.equal(staff.mark, 0)
    assert.equal(defense[s.calls[1]].name, 'Two man')
  }
})

test('two checkdowns and a deep shot can split the help across two receivers', () => {
  for (const [play, x] of [
    [10, -22],
    [8, -18],
  ]) {
    for (const wing of [-1, 1]) {
      const s = empty(),
        staff = new Scouting()
      s.level = 'hard'
      s.wing[0] = wing
      s.calls = [play, 4]
      staff.record(s, 5, 4, 1)
      staff.record(s, 5, 4, 1)
      staff.adjust(s, () => 0.7)
      assert.equal(staff.mark, 0, 'the back cannot always draw the safety down')
      staff.record(s, 1, 25, x * wing)
      staff.adjust(s, () => 0)
      const { bracket: b, low, high } = helpers(s, staff)
      const outlet = b.cover(s, low)!,
        deep = b.cover(s, high)!
      assert.ok(Math.abs(outlet.x - s.players[5].x) < 1)
      assert.ok(Math.abs(deep.x - s.players[1].x) < 3)
      s.players[5].x += 6
      assert.equal(b.cover(s, low)!.x, outlet.x + 6)
      assert.deepEqual(b.cover(s, high), deep)
      s.players[1].y = s.spot + 14
      assert.ok(b.cover(s, high)!.y > s.players[1].y)
    }
  }
})

test('a run or a throw from a different set breaks the two-receiver pattern', () => {
  for (const [play, target] of [
    [16, 0],
    [8, 1],
  ]) {
    const s = empty(),
      staff = new Scouting()
    s.level = 'hard'
    s.calls = [10, 0]
    staff.record(s, 5, 4, 1)
    staff.record(s, 5, 4, 1)
    staff.adjust(s, () => 0)
    assert.equal(staff.mark, 5)
    s.calls[0] = play
    staff.record(s, target, target ? 25 : 4, -22)
    staff.adjust(s, () => 0)
    assert.equal(staff.mark, 0)
    assert.equal(staff.bracket(s), undefined)
  }
})

test('the tight end left open by split help on Post dig can catch the dig without a jump or dive', () => {
  for (const wing of [-1, 1]) {
    const s = empty(),
      staff = new Scouting()
    s.calls = [10, 0]
    s.wing[0] = wing
    s.level = 'hard'
    staff.record(s, 5, 4, 1)
    staff.record(s, 5, 4, 1)
    staff.record(s, 1, 25, -22 * wing)
    staff.adjust(s, () => 0)
    s.phase = 'live'
    s.left = LIMIT
    const { bracket } = helpers(s, staff)
    const play = new Snap(s, () => 0.99, bracket)
    const tick = () => {
      s.left -= 1 / 120
      assert.equal(play.step(1 / 120), null)
    }
    // Let the routes develop against the full defense, then find the open man.
    for (let frame = 0; frame < 150; frame++) tick()
    const gap = (i: number) => Math.min(...s.players.slice(11).map(p => distance(p, s.players[i])))
    assert.ok(gap(1) < 3 && gap(5) < 3)
    assert.ok(gap(3) > 4)
    play.pass(0, 3)
    assert.ok(s.flight && !s.flight.high)
    for (let frame = 0; s.flight && frame < 120; frame++) tick()
    assert.equal(s.catch?.who, 3)
    assert.ok(s.catch && s.catch.yard - s.spot > 10)
  }
})
