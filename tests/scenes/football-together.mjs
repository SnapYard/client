// Whole situations of a football game as a host and a guest on the other side see them at the same moment.
import { button } from './football-help.mjs'
import { frames } from './help.mjs'
import { labeled, together } from './football-pair.mjs'

const footballHash = together('footballHash', 1, async g => {
  await g.start()
  for (const side of [1, -1]) {
    await g.stage({ offense: 0, spot: 40, calls: [0, 0], clock: { period: 1, time: 150 } })
    await g.snap(0.5)
    // The passer runs for the sideline with nobody near him, and out.
    await g.clear(1, 80)
    await g.put({ 0: { x: 25 * side, y: 44, vx: 8 * side, vy: 1, move: 'idle' } }, { exchange: false, passed: true })
    await g.host.keyboard.down(side > 0 ? 'ArrowRight' : 'ArrowLeft')
    await g.play(`s => s.phase === 'dead'`)
    await g.host.keyboard.up(side > 0 ? 'ArrowRight' : 'ArrowLeft')
    const ended = await g.compare('out on side ' + side, true)
    g.check(
      ended.every(v => v.same.result === 'Out of bounds'),
      'both say out of bounds',
    )
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    const next = await g.compare('huddle after it')
    g.check(
      next.every(v => Math.abs(v.near.hash[0] - 3.08) < 0.02 === side > 0 && Math.abs(v.near.hash[0]) > 3),
      'the ball is on the near hash',
      next.map(v => v.near.hash[0]),
    )
    g.check(
      next.every(v => Math.abs(v.camera[0] - side * 2.8) < 1.6),
      'both cameras stand behind that hash',
      next.map(v => v.camera),
    )
    await g.lineUp()
    await frames(g.host, 50)
    const set = await g.compare('lined up on it', true)
    g.check(
      set.every(v => Math.abs(v.ball[0] - side * 2.82) < 0.4),
      'the ball is drawn on it',
      set.map(v => v.ball),
    )
    g.check(
      set.every(v => Math.abs(v.camera[0] - side * 2.8) < 1.6),
      'and both cameras are behind it',
      set.map(v => v.camera),
    )
    await g.play(`s => s.phase === 'live' && s.left < 14.6`)
    await g.compare('snapped from it')
  }
  // The host punts from one hash, and the guest tries a field goal from the other.
  await g.stage({ offense: 0, spot: 40, down: 4, unit: 'punt', hash: 3.08, clock: { period: 1, time: 140 } })
  await g.lineUp()
  await g.compare('punt formation on the right hash')
  await g.swing(g.host, 0.6)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 0.02`)
  await g.compare('punt off the foot', true)
  await g.play(`s => s.phase === 'dead' || s.kick.stage === 'return'`)
  await g.compare('punt fielded')
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  await g.compare('end of the punt')
  await g.stage({ offense: 1, spot: 75, down: 4, unit: 'field goal', hash: -3.08, clock: { period: 1, time: 100 } })
  await g.lineUp()
  await g.compare('field goal on the left hash')
  await g.swing(g.away, 0.55)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 0.02`)
  await g.compare('field goal off the foot', true)
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('field goal decided')
})

/** One kickoff by the host, struck so, up to the ball in the air. */
async function kickoff(g, power, accuracy, aim = 0) {
  await g.stage({ offense: 0, spot: 35, unit: 'kickoff', clock: { period: 2, time: 170 } })
  await g.lineUp()
  for (let n = 1; n <= aim; n++) await g.press(g.host, 'ArrowRight', `s => s.kick.aim > ${n / 10 - 0.05}`)
  await g.swing(g.host, power, accuracy)
  await g.play(`s => s.kick.stage === 'air' && s.kick.elapsed > 0.02`)
}
const spots = g => g.host.evaluate(() => game.sim.football.field.players.map(p => [p.x, p.y]))
const footballKickoff = together('footballKickoff', 1, async g => {
  await g.start()
  await kickoff(g, 0.62)
  await g.compare('landing-zone formation', true)
  const before = await spots(g)
  await g.play(`s => s.kick.elapsed > s.kick.hang * 0.6`)
  await g.compare('kick in the air', true)
  const now = await spots(g)
  const still = now.filter(([x, y], i) => i && i < 20 && Math.hypot(x - before[i][0], y - before[i][1]) < 0.01).length
  g.check(still === 19, 'both lines stay frozen while it is up', still)
  await g.play(`s => s.kick.stage === 'return' || s.phase === 'dead'`)
  await g.compare('kick caught')
  await g.away.keyboard.down('ArrowDown')
  await g.seconds(1)
  await g.compare('return', true)
  await g.play(`s => s.phase === 'dead'`, { speed: 2 })
  await g.away.keyboard.up('ArrowDown')
  const back = await g.compare('end of the return')
  g.check(
    back.every(v => /return|TD|bounds|lost/i.test(v.same.result)),
    'a return',
    back[1].same.card,
  )
  // A knee called while the ball is in the air, and one taken with the ball in hand.
  await kickoff(g, 0.8)
  await g.play(`s => s.kick.elapsed > 1`)
  const [, air] = await g.compare('kick on its way to the end zone')
  g.check(labeled(air, 'KeyX') === 'Take a knee', 'the returner may take a knee with X', air.buttons)
  await g.press(g.away, 'x', `s => s.kick.fair`)
  await g.play(`s => s.phase === 'dead'`)
  const knee = await g.compare('knee called in the air', true)
  g.check(
    knee.every(v => v.same.result === 'Touchback' && v.same.next === 35),
    'a touchback at the 35',
    knee[1].same.card,
  )
  await kickoff(g, 0.8)
  await g.play(`s => s.kick.stage === 'return' && s.players[s.carrier].move === 'idle'`)
  const [, held] = await g.compare('kick caught in the end zone')
  g.check(labeled(held, 'KeyX') === 'Take a knee', 'the button is still there with the ball in hand', held.buttons)
  await g.away.click(button('KeyX'))
  await g.play(`s => s.phase === 'dead'`)
  const down = await g.compare('knee with the ball in hand', true)
  g.check(
    down.every(v => v.same.result === 'Touchback' && v.same.next === 35),
    'a touchback too',
    down[1].same.card,
  )
  await g.play(`s => s.phase === 'huddle'`, { speed: 3 })
  await g.compare('first down after the knee')
  for (const [what, strike, result, next] of [
    ['short kick', [1.9], 'Short', 40],
    ['kick out of bounds', [0.55, 0.97, 10], 'Kick out of bounds', 40],
  ]) {
    await kickoff(g, ...strike)
    await g.play(`s => s.phase === 'dead'`, { speed: 2 })
    const views = await g.compare(what, true)
    g.check(
      views.every(v => v.same.result === result && v.same.next === next),
      `${result} gives the ${next}`,
      views[1].same.card,
    )
    await g.play(`s => s.phase === 'huddle'`, { speed: 3 })
    await g.compare('first down after the ' + what)
  }
})

const footballWhistles = together('footballWhistles', 1, async g => {
  await g.start()
  const run = { spot: 40, calls: [0, 0], offense: 0 }
  const out = async (clock, what) => {
    await g.stage({ ...run, clock })
    await g.snap(0.4)
    await g.clear(1, 80)
    await g.put({ 0: { x: 25, y: 43, vx: 8, vy: 1, move: 'idle' } }, { exchange: false, passed: true })
    await g.host.keyboard.down('ArrowRight')
    await g.play(`s => s.phase === 'dead'`)
    await g.host.keyboard.up('ArrowRight')
    await g.compare(what + ', the whistle')
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    const views = await g.compare(what + ', the huddle')
    return views.map(v => v.same.clock[2])
  }
  const early = await out({ period: 1, time: 150 }, 'out of bounds early')
  g.check(early.every(Boolean), 'the clock starts again when the ball is ready', early)
  const late = await out({ period: 2, time: 100, warned: true, breaks: [3, 3] }, 'out of bounds late')
  g.check(
    late.every(v => !v),
    'the clock waits for the snap',
    late,
  )
  // A tackle in bounds. The guest's side stops the clock.
  await g.stage({ ...run, clock: { period: 2, time: 90, warned: true } })
  await g.snap(0.5)
  await g.clear(1, 80)
  await g.put({ 0: { y: 44, vx: 0, vy: 0, move: 'idle' } }, { exchange: false, passed: true })
  await g.press(g.host, 'x')
  await g.play(`s => s.phase === 'dead'`)
  const [, dead] = await g.compare('down in bounds')
  g.check(labeled(dead, 'KeyY') === 'Take timeout', 'the guest may stop the clock', dead.buttons)
  await g.press(g.away, 'y', `s => s.clock.breaks[1] === 2`)
  const stop = await g.compare('timeout by the guest', true)
  g.check(
    stop.every(v => /Sparks timeout/i.test(v.same.notice) && !v.same.clock[2]),
    'both read it',
    stop[1].same.notice,
  )
  await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
  await g.compare('huddle after the timeout')
  // The guest's side is behind late in the game and lets the play clock run out.
  await g.stage({
    offense: 1,
    spot: 40,
    points: [17, 14],
    calls: [0, 0],
    clock: { period: 4, time: 60, warned: true, running: true },
  })
  await g.play(`s => s.left < 0.6`, { speed: 10 })
  await g.level()
  const at = (await g.compare('just before the delay'))[0].near.time[0]
  await g.play(`s => s.clock.notice === 'Delay of game'`)
  const delay = await g.compare('delay of game with ten seconds run off', true)
  g.check(
    delay.every(v => Math.abs(at - v.near.time[0] - 10.6) < 0.5),
    'ten seconds are gone',
    delay.map(v => v.near.time[0]),
  )
  await g.press(g.away, 'y', `s => s.clock.breaks[1] === 1`)
  const given = await g.compare('a timeout instead of them')
  g.check(
    given.every(v => Math.abs(at - v.near.time[0] - 0.6) < 0.5),
    'the time is back',
    given.map(v => v.near.time[0]),
  )
  await g.stage({ offense: 1, spot: 45, points: [14, 14], clock: { period: 2, time: 121.5, running: true } })
  await g.compare('before the warning')
  await g.play(`s => s.clock.warned`)
  const warning = await g.compare('two-minute warning', true)
  g.check(
    warning.every(v => v.near.time[0] === 120 && v.same.notice === 'Two-minute warning'),
    'at two minutes on both',
    warning[1].same.notice,
  )
})

export const SCENES = { footballHash, footballKickoff, footballWhistles }
