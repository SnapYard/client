import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3, type Object3D } from 'three'
import { align } from '../src/core/football/plays.ts'
import { empty, LIMIT, SIDE, touchdown } from '../src/core/football/field.ts'
import { grounded, LIE } from '../src/core/football/low.ts'
import { afterWhistle, pauseTime, rest } from '../src/core/football/moments.ts'
import { Snap } from '../src/core/football/snap.ts'
import { danceTime } from '../src/render/football/celebrate.ts'
import { leather, palmOf } from '../src/render/football/hands.ts'
import { figures, lowest, seen, shapes, sim, STEP, turned, where, type Where } from './football-figures.ts'

// Whoever dives for a pass comes down with the ball and both hands on the turf. These measure from every corner of the real models.

const teams = figures(),
  { ball, hands } = await shapes()
/** What the rounding of the models leaves, in meters. */
const TOUCH = -0.001
/** As much as anything may move from one frame to the next, in meters and degrees: on the way up, and in a celebration, which has
 * hops and swings of the arm. */
const MOST = { rises: 0.07, turns: 20, moves: 0.12 },
  DANCING = { rises: 0.09, turns: 26, moves: 0.17 },
  SWINGS = 32
/** Between a ball that somebody lies on and the turf, and between a hand and whatever it is on. */
const GAP = 0.002,
  NEAR = 0.012
const palm = new Vector3(),
  out = new Vector3(),
  skin = new Vector3()
/** Whether a hand is on the ball. */
function holds(i: number, side: number) {
  const { bone } = teams.players[i].fig,
    { tuck } = teams.players[i].motion,
    [arm, hand] = side < 0 ? [bone.armL, bone.handL] : [bone.armR, bone.handR]
  out.set(0, 0, 1).applyQuaternion(hand.quaternion).applyQuaternion(arm.quaternion)
  const { body } = teams.players[i].fig as unknown as { body: Object3D },
    back = body.quaternion.clone().invert(),
    turn = back.clone().multiply(tuck.turn),
    center = tuck.center.clone().sub(body.position).applyQuaternion(back)
  return palmOf(arm, hand, side, palm).distanceTo(leather(turn, out, skin).add(center)) < NEAR
}
let snap = 100

/** Where the chest is, and the ball as the chest sees it. */
function chest(i: number) {
  const { torso } = teams.players[i].fig.bone,
    at = torso.getWorldPosition(new Vector3()),
    turn = teams.ball.quaternion.clone(),
    seen = teams.ball.position.clone().sub(at)
  return { high: at.y, turn, seen: seen.applyQuaternion(torso.getWorldQuaternion(new Quaternion()).invert()) }
}

for (const i of [1, 4, 12, 13])
  test(`the ball and both hands stay out of the turf and nothing jumps from a dive until a second after they are up: ${i < 11 ? 'a receiver' : 'an interception'}, ${i}`, () => {
    const landed: string[] = [],
      scored: string[] = [],
      rested: string[] = [],
      wrong: string[] = []
    for (const [way, dx, dy] of [
      ['left', -5.2, 0],
      ['right', 5.2, 0],
      ['over the shoulder', 0, 5.2],
      ['back to the ball', 0, -5.2],
      ['ahead to the left', -3.7, 3.7],
      ['ahead to the right', 3.7, 3.7],
    ] as const)
      for (const tuck of [-1, 1])
        for (const up of [false, true])
          for (const [place, x, y] of [
            ['midfield', 0, 60],
            ['the sideline', SIDE - 0.85, 60],
            ['the end zone', 0, i < 11 ? 102 : -2],
          ] as const) {
            const name = `${way}, at ${place}, ball on side ${tuck}, ${up ? 'gets up' : 'lies there'}`,
              s = empty(),
              p = s.players[i],
              to = { x, y }
            Object.assign(s, {
              phase: 'live',
              left: LIMIT - 3,
              spot: y - 20,
              line: y - 10,
              calls: [8, 4],
              passed: true,
            })
            // Every celebration has its turn.
            Object.assign(s, { tuck, snap: ++snap })
            s.seats[2].owner = i < 11 ? 1 : 0
            align(s)
            const down = new Snap(s, () => 0)
            for (const [j, q] of s.players.entries())
              Object.assign(q, { x: (j % 11) * 2 - 24, y: j < 11 ? y - 56 : y + 30 })
            s.flight = {
              ...{ target: i < 11 ? i : 1, from: { x: 0, y: y - 26 }, to, age: 0.4, duration: 1.2 },
              ...{ loft: 1.2, high: false },
            }
            Object.assign(p, { x: x - dx, y: y - dy, vx: dx * 1.15, vy: dy * 1.15 })
            let dove = false,
              why: string | null = null,
              frames = 0,
              stood = 0,
              lain = 0,
              before: (Where & ReturnType<typeof chest>) | null = null
            for (let n = 0; n < 420 && stood < 1; n++) {
              if (!dove && s.flight && s.flight.duration - s.flight.age < 0.33) {
                Object.assign(p, { move: 'layout', action: 0.49, cool: 1.5 })
                const left = s.flight.duration - s.flight.age
                Object.assign(p, { vx: (to.x - p.x) / (left + 0.1), vy: (to.y - p.y) / (left + 0.1) })
                dove = true
              }
              if (up && p.move === 'grounded' && !why)
                Object.assign((down as unknown as { ground: object }).ground, { wants: true })
              for (let k = 0; k < 2; k++) {
                s.left -= STEP / 2
                if (why) continue
                why = down.step(STEP / 2)
                if (why) {
                  Object.assign(s, { phase: 'dead', result: why })
                  s.left = pauseTime(s)
                }
              }
              if ((why && afterWhistle(s) > rest(s)) || p.move === 'churn') break
              teams.update(sim, seen(s), STEP, 1, null)
              if (s.flight || s.fumble || s.carrier !== i) {
                before = null
                continue
              }
              frames++
              const { bone } = teams.players[i].fig,
                after: number = why ? afterWhistle(s) : 0,
                dances = why && touchdown(s) ? danceTime(s, after) : 0,
                at = `${name}, ${p.move}, ${frames} frames after the catch, ${after.toFixed(2)} s after the whistle`,
                now = { ...where(teams, i), ...chest(i) }
              if (why ? after > (touchdown(s) ? 0.93 : 1.85) : frames > 60 && !grounded(p)) stood += STEP
              if (dances > 0) scored.push(way)
              const check = (what: string, by: number, most: number) => {
                if (by > most) wrong.push(`${at}: ${what} ${by.toFixed(4)}, not ${most}`)
              }
              // Whoever spikes the ball throws it down as hard as they can.
              const spiked = dances > 0.37 && (s.snap + 3 * s.carrier + s.drive) % 4 === 0
              const [l, r] = hands.map((h, n) => lowest(h, n ? bone.handR : bone.handL))
              check('the hands are in the turf by', -Math.min(l, r), -TOUCH)
              if (!spiked) check('the ball is in the turf by', -lowest(ball, teams.ball), -TOUCH)
              const lies = why ? after < (touchdown(s) ? 0.3 : 1.08) : p.move === 'grounded' && !up
              if (p.move === 'grounded' && lies && (lain += STEP) > 0.4) {
                rested.push(place)
                check('the ball is off the turf by', lowest(ball, teams.ball), GAP)
                if (l > NEAR && !holds(i, -1)) check('the left hand is in the air by', l, NEAR)
                if (r > NEAR && !holds(i, 1)) check('the right hand is in the air by', r, NEAR)
              }
              if (before && p.move !== 'layout') {
                const by = turned(before, now),
                  most = dances > 0 ? DANCING : MOST
                check('an arm turns', by, SWINGS)
                // Whoever lies still keeps still.
                if (p.move === 'grounded' && !why && LIE - p.action > 0.6) check('an arm still turns', by, 2)
                check('the chest rises or falls', Math.abs(now.high - before.high), most.rises)
                if (!spiked) {
                  check('the ball turns', (now.turn.angleTo(before.turn) * 180) / Math.PI, most.turns)
                  check('the ball moves on the chest', now.seen.distanceTo(before.seen), most.moves)
                }
              }
              before = now
            }
            if (frames > 60) landed.push(way)
          }
    assert.equal(wrong.length, 0, `${wrong.length} in all: ${wrong.slice(0, 5).join('; ')}`)
    assert.equal(new Set(landed).size, 6, `${landed}`)
    assert.ok(rested.includes('midfield') && rested.includes('the sideline'), 'somebody lies there for a while')
    assert.equal(new Set(scored).size, 6, `somebody celebrates: ${[...new Set(scored)]}`)
  })
