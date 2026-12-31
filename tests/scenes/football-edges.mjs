// A dive over the sideline, and a ball taken away on the way into one's own end zone, on two screens at once.
import { labeled, together } from './football-pair.mjs'
import { frames } from './help.mjs'

const early = { period: 1, time: 150 }
const still = { vx: 0, vy: 0, move: 'idle', action: 0, cool: 0, link: -1 }

const footballSideline = together('footballSideline', 1, async g => {
  await g.start()
  /** The guest dives for a ball that comes down this far from the middle of the field. */
  const dive = async (what, x, yard) => {
    await g.stage({ offense: 1, spot: 40, calls: [0, 8], clock: early })
    await g.snap(0.6)
    await g.clear(0, 4)
    const flight = { target: 12, from: { x: 0, y: 34 }, to: { x, y: yard }, age: 0.87, duration: 1.2, loft: 1 }
    await g.put(
      { 12: { ...still, x: x - 4.6, y: yard, vx: 6 } },
      { exchange: false, passed: true, flight: { ...flight, high: false } },
    )
    const [, view] = await g.compare(what + ', the ball coming down')
    g.check(labeled(view, 'KeyF') === 'Dive', 'the receiver may dive', view.buttons)
    await g.press(g.away, 'f', `s => ['setDive', 'layout'].includes(s.players[12].move)`)
    await g.play(`s => !s.flight || s.phase === 'dead'`)
    const held = await g.compare(what + ', in his hands and in the air', true)
    g.check(
      held.every(v => v.same.phase === 'live' && !v.same.pass && v.same.carrier === 12),
      'nothing is decided yet',
      held[1].same.moves,
    )
    await g.play(`s => s.players[12].move === 'grounded' || s.phase === 'dead'`)
    return g.compare(what + ', the landing', true)
  }
  for (const [side, yard] of [
    ['in the field', 60],
    ['in the end zone', 103],
  ]) {
    const out = await dive('out of bounds ' + side, 25.8, yard)
    g.check(
      out.every(v => v.same.result === 'Incomplete' && v.same.next === 40 && /incomplete/i.test(v.same.card)),
      'incomplete on both screens',
      out.map(v => [v.same.card, v.same.next, v.same.moment]),
    )
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    const next = await g.compare('the next down')
    g.check(
      next.every(v => v.same.down === 2 && v.same.spot === 40 && !v.near.hash[0]),
      'second down from the same spot',
      next[1].same.board,
    )
  }
  const good = await dive('in bounds', 18, 60)
  g.check(
    good.every(v => v.same.phase === 'live' && v.same.moment?.[0] === 'Diving catch'),
    'a landing in bounds is a catch',
    good[1].buttons,
  )
  const score = await dive('a touchdown', 8, 103)
  g.check(
    score.every(v => v.same.result === 'Touchdown'),
    'and in the end zone a touchdown',
    score[1].same.card,
  )
})

const footballMomentum = together('footballMomentum', 1, async g => {
  await g.start()
  /** Shirt 18 of the guest takes the ball away on the run, just short of his own goal line. */
  const take = async (what, state) => {
    await g.stage({ offense: 0, spot: 60, calls: [0, 0], clock: early })
    await g.snap(0.6)
    await g.clear(0, 20)
    await g.host.evaluate(() => (game.sim.football.field.seats[2].focus = 7))
    await g.put(
      { 18: { ...still, x: 4, y: 97.4, vy: 8.5 } },
      { exchange: false, passed: true, picked: true, carrier: 18, ...state },
    )
    await g.away.keyboard.down('ArrowUp')
    // The host has to know that he is still running before the play goes on.
    await frames(g.host, 30)
    await g.play(`s => s.players[18].y > 100.6`)
    await g.away.keyboard.up('ArrowUp')
    const [host, guest] = await g.compare(what + ', carried in', true)
    g.check(labeled(guest, 'KeyX') === 'Go down', 'the guest may go down', [guest.buttons, guest.coach])
    g.check(!labeled(host, 'KeyX'), 'and the host is offered nothing', host.buttons)
    await g.press(g.away, 'x', `s => ['slide', 'kneel'].includes(s.players[18].move)`)
    await g.play(`s => s.phase === 'dead'`)
    const end = await g.compare(what + ', down', true)
    g.check(
      end.every(v => !v.same.points.some(n => n) && !/safety|touchback/i.test(v.same.card)),
      'no safety and no touchback',
      end.map(v => [v.same.card, v.same.points]),
    )
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    const next = await g.compare(what + ', the next play')
    g.check(
      next.every(v => v.same.offense === 1 && v.same.spot === 2 && v.same.down === 1),
      'first down where he got it',
      next.map(v => v.same.board),
    )
  }
  const caught = { who: 18, opponent: 1, yard: 97.4, time: 2, hands: 0, sideline: false }
  await take('an interception', {
    catch: caught,
    moment: { kind: 'Interception', star: 18, other: 1, at: 2 },
  })
  const ball = { spot: 97.4, won: 18, age: 1, x: 4, y: 97.4, h: 0.3, vx: 0, vy: 0, vz: 0 }
  await take('a fumble', {
    fumble: { by: 5, hit: 18, stripSack: false, ...ball },
    moment: { kind: 'Fumble', star: 18, other: 5, at: 2 },
  })
})

export const SCENES = { footballSideline, footballMomentum }
