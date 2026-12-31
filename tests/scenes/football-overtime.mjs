// Overtime to its end, blocked kicks, and somebody who comes in the middle of it all, on two screens at once.
import { labeled, together } from './football-pair.mjs'
import { frames } from './help.mjs'

/** A kickoff into the end zone, where the other side takes a knee. */
async function touchback(g, kicker, returner, what) {
  await g.lineUp()
  await g.swing(kicker, 0.8)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 1`)
  await g.press(returner, 'x', `s => s.kick.fair`)
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  await g.compare(what)
  await g.play(`s => s.phase === 'huddle'`, { speed: 3 })
  return g.compare('huddle after ' + what)
}
const footballOvertime = together('footballOvertime', 1, async g => {
  await g.start()
  const late = { period: 4, time: 0.4, warned: true, running: true }
  await g.stage({ offense: 0, spot: 50, down: 2, points: [14, 14], hash: -1.5, clock: late })
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('level at the end of regulation', true)
  await g.luck(0.3)
  await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
  await g.luck()
  const first = await g.compare('overtime', true)
  g.check(
    first.every(v => v.same.clock.slice(1, 5).join() === '5,false,2,2' && v.near.time[0] === 120 && !v.same.offense),
    'two minutes, two timeouts each, and the guest’s side receives',
    first[1].same.clock,
  )
  await touchback(g, g.host, g.away, 'opening kick of overtime')
  await g.snap(0.8)
  const live = await g.compare('first play of overtime')
  g.check(
    live.every(v => v.same.clock[2] && v.near.time[0] < 120),
    'the clock runs',
    live.map(v => v.near.time[0]),
  )
  await g.seconds(0.7)
  await g.compare('a little later')
  await g.stage({
    offense: 1,
    spot: 60,
    down: 3,
    hash: 2,
    clock: { period: 5, time: 0.5, warned: true, running: true },
  })
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('end of the first period', true)
  await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
  const second = await g.compare('second period', true)
  g.check(
    second.every(v => v.near.time[0] === 120 && v.same.offense === 1 && v.same.spot === 60 && v.same.down === 3),
    'the same drive goes on with a full clock',
    second[1].same.board,
  )
  await g.press(g.away, 'y', `s => s.clock.breaks[1] === 1`)
  await g.compare('timeout in the second period')
  await g.stage({ offense: 1, spot: 75, down: 4, unit: 'field goal', clock: { period: 5, time: 80, warned: true } })
  await g.lineUp()
  await g.swing(g.away, 0.6)
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  await g.compare('field goal in overtime', true)
  await g.play(`s => s.phase === 'huddle'`, { speed: 3 })
  const lead = await g.compare('kickoff after it')
  g.check(
    lead.every(v => v.same.points.join() === '14,17' && v.same.clock[7] === 1),
    'one side has had its turn',
    lead[1].same.clock,
  )
  await touchback(g, g.away, g.host, 'kick to the side that must answer')
  await g.stage({ offense: 0, spot: 35, down: 4, calls: [0, 0], clock: { period: 5, time: 70, warned: true } })
  await g.snap(0.5)
  await g.clear(1, 80)
  await g.put({ 0: { x: 14, y: 30, vx: 0, vy: 0, move: 'idle' } }, { exchange: false })
  await g.seconds(0.05)
  await g.press(g.host, 'x', `s => s.passed`)
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('last throw')
  await g.play(`s => s.phase === 'over'`, { speed: 2 })
  await frames(g.away, 10)
  const over = await g.compare('final', true)
  const said = await Promise.all(g.all.map(p => p.locator('.bay-win').innerText()))
  g.check(
    said.every(t => /Sparks win/i.test(t)) && over.every(v => v.same.points.join() === '14,17'),
    'both name the same winner',
    said,
  )
})

/** A kick that is blocked: the ball is loose, and then in the hands of this shirt at this yard. */
async function blocked(g, { unit, offense, spot, who, yard, foes, what, clock = { period: 1, time: 150 } }) {
  const kicker = g.all[offense],
    rusher = g.all[1 - offense]
  await g.stage({ offense, unit, spot, down: 4, clock })
  await g.luck(0.5)
  if (unit === 'punt') await g.press(rusher, '4', `s => s.lane === 2`)
  await g.lineUp()
  await g.swing(kicker, unit === 'punt' ? 0.6 : 0.5)
  await g.play(`s => s.kick.elapsed >= -0.1`)
  await g.level()
  await rusher.waitForFunction(() => game.sim.football.field.kick.elapsed > -0.12)
  const view = await g.see(rusher)
  g.check(labeled(view, 'Space') === 'Block kick', 'the rusher may jump', view.buttons)
  await g.press(rusher, 'Space', `s => s.kick.jump >= 0`)
  await g.play(`s => !!s.fumble || s.phase === 'dead'`)
  await g.compare(what + ', the block', true)
  await g.seconds(0.4)
  const loose = await g.compare(what + ', loose')
  g.check(
    loose.every(v => /Blocked kick/.test(v.same.board[2]) && /Blocked!/.test(v.coach)),
    'both are told to get the ball',
    loose.map(v => v.coach),
  )
  await g.host.evaluate(
    ([who, yard, foes]) => {
      const s = game.sim.football.field
      const rest = { vx: 0, vy: 0, move: 'idle', link: -1, action: 0, cool: 0 }
      for (const [i, p] of s.players.entries())
        Object.assign(p, rest, { x: -24 + 2.2 * (i % 11), y: foes + (i > 10) * 3 })
      Object.assign(s.players[who], { x: 3, y: yard })
      Object.assign(s.fumble, { x: 3, y: yard, h: 0.3, vx: 0, vy: 0, vz: 0, age: 0.7 })
    },
    [who, yard, foes],
  )
  await g.play(`s => s.fumble.won !== -1`)
  await g.compare(what + ', recovered')
  await g.play(`(n => s => ++n > 90 || s.phase === 'dead')(0)`)
  const run = await g.compare(what + ', the advance', true)
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  const end = await g.compare(what + ', the result', true)
  g.check(
    end.every(v => v.same.loose[2] === who),
    'by the same man',
    end[1].same.card,
  )
  if (unit === 'point')
    g.check(
      [...loose, ...run, ...end].every(v => !v.same.clock[2] && v.near.time[0] === clock.time),
      'the clock stands still from the block to the whistle',
      end.map(v => [v.near.time[0], ...v.same.points]),
    )
  await g.luck()
  await g.play(`s => s.phase === 'huddle'`, { speed: 6 })
  await g.compare(what + ', the next play')
}
const footballBlocked = together('footballBlocked', 1, async g => {
  await g.start()
  await blocked(g, { unit: 'punt', offense: 0, spot: 30, who: 14, yard: 14, foes: 85, what: 'guest takes a punt' })
  await blocked(g, { unit: 'punt', offense: 0, spot: 30, who: 4, yard: 24, foes: 50, what: 'kickers keep a punt' })
  await blocked(g, { unit: 'field goal', offense: 1, spot: 72, who: 3, yard: 64, foes: 40, what: 'host takes a kick' })
  await blocked(g, {
    unit: 'field goal',
    offense: 1,
    spot: 72,
    who: 15,
    yard: 66,
    foes: 90,
    what: 'kickers keep a kick',
  })
})

const footballTry = together('footballTry', 1, async g => {
  await g.start()
  const clock = { period: 4, time: 44, warned: true }
  await g.stage({ offense: 1, unit: 'point', spot: 85, points: [6, 13], clock })
  await g.lineUp()
  const line = await g.compare('a try, lined up', true)
  // Shirt 16 holds and shirt 11 kicks.
  g.check(
    line.every(v => Math.abs(v.near.y16[0] - 77) < 0.3),
    'the ball is held eight yards back',
    line.map(v => [v.near.y16[0], v.near.y11[0]]),
  )
  await g.swing(g.away, 0.5)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 0.5`)
  await g.compare('the try in the air')
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  const good = await g.compare('the try is good', true)
  g.check(
    good.every(v => v.same.points.join() === '6,14' && v.near.time[0] === 44),
    'one point and no time',
    good[1].same.card,
  )
  const lost = { unit: 'point', spot: 85, clock }
  await blocked(g, { ...lost, offense: 0, who: 14, yard: 88, foes: 97, what: 'guest runs a try back' })
  await blocked(g, { ...lost, offense: 1, who: 3, yard: 80, foes: 60, what: 'host is caught with a try' })
})

const footballLatecomer = together('footballLatecomer', 0, async g => {
  await g.start()
  const drive = { offense: 0, spot: 62, down: 3, line: 67, points: [21, 21], calls: [0, 0] }
  const clock = { period: 5, time: 83, warned: true, running: true, breaks: [1, 2], extra: 1 }
  const arrive = async what => {
    const p = await g.join()
    await frames(p, 4)
    const views = await g.compare(what + ', the first picture', true)
    const { near, same } = views[1]
    g.check(
      Math.abs(near.hash[0] - 3.08) < 0.02 && same.clock[1] === 5 && same.points.join() === '21,21',
      'the hash, the period and the score',
      [near.hash[0], ...same.board],
    )
    return p
  }
  const leave = async () => {
    const { heard, refused } = await g.away.evaluate(() => window.boards)
    g.check(!refused.length, `the guest read all ${heard} boards`, refused)
    await g.away.close()
    g.guests.pop()
    await g.host.waitForFunction(() => game.sim.football.field.seats[2].owner === -1, null, { timeout: 20_000 })
  }
  await g.stage({ ...drive, hash: 3.08, clock })
  await arrive('in a huddle of overtime')
  await g.snap(0.5)
  await g.compare('the first snap with the newcomer')
  await leave()
  await g.stage({ ...drive, hash: 3.08, clock })
  await g.host.keyboard.press('Enter')
  await g.play(`s => s.phase === 'live' && s.left < 14.2`)
  await arrive('in the middle of a play')
  await g.seconds(0.4)
  await g.compare('that play goes on')
  await g.play(`s => s.phase === 'huddle'`, { speed: 3 })
  await g.compare('the huddle after it')
  await leave()
  await g.stage({ ...drive, down: 4, unit: 'field goal', hash: 3.08, clock })
  await g.host.keyboard.press('Enter')
  await g.swing(g.host, 0.55)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 0.5`)
  await arrive('with a kick in the air')
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('that kick decided')
})

export const SCENES = { footballOvertime, footballBlocked, footballTry, footballLatecomer }
