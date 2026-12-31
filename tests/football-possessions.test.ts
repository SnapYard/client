import assert from 'node:assert/strict'
import { test } from 'node:test'
import { base, empty } from '../src/core/football/field.ts'
import { beginDrive, nextDown, possession, whistle } from '../src/core/football/drives.ts'
const spec = { drives: 2, huddle: 30 }
function interception(first: number, drive: number, returnTD = true, prior = 0) {
  const s = empty()
  s.first = first
  s.drive = drive
  beginDrive(s, spec)
  const t = s.offense
  s.points[t] = prior
  s.picked = true
  s.carrier = base(1 - t) + 7
  s.players[s.carrier].y = returnTD ? -0.05 : 46
  whistle(s, spec, returnTD ? 'Pick six' : 'Interception')
  return s
}
test('a pick six consumes the return team’s next possession and sends the kick to the passer', () => {
  for (const first of [0, 1])
    for (const drive of [0, 1]) {
      const s = interception(first, drive),
        t = s.offense
      assert.equal(s.points[1 - t], 7)
      assert.deepEqual(possession(s, spec), { drive: drive + 2, team: t })
      assert.equal(nextDown(s, spec), true)
      assert.deepEqual([s.offense, s.drive, s.down, s.spot, s.line], [t, drive + 2, 1, 25, 35])
    }
})
test('a stopped interception gives the receiving defense a normal drive', () => {
  for (const first of [0, 1])
    for (const drive of [0, 1, 2]) {
      const s = interception(first, drive, false),
        t = s.offense
      assert.deepEqual(possession(s, spec), { team: 1 - t, drive: drive + 1 })
      assert.ok(nextDown(s, spec))
      assert.equal(s.offense, 1 - t)
      assert.deepEqual(s.points, [0, 0])
    }
})
test('a late pick six closes the game or starts a tied overtime with the throwing team', () => {
  for (const first of [0, 1])
    for (const drive of [2, 3]) {
      const win = interception(first, drive)
      assert.equal(possession(win, spec), null)
      assert.equal(nextDown(win, spec), false)
      assert.equal(win.phase, 'over')
      const tie = interception(first, drive, true, 7),
        t = tie.offense
      assert.equal(nextDown(tie, spec), true)
      assert.deepEqual([tie.offense, tie.drive, tie.spot, tie.down], [t, 4, 88, 1])
      tie.picked = false
      tie.carrier = base(t)
      whistle(tie, spec, 'Incomplete')
      assert.equal(nextDown(tie, spec), true)
      assert.equal(tie.offense, 1 - t)
    }
  for (const drive of [4, 5, 6, 7]) assert.equal(nextDown(interception(0, drive), spec), false)
})
