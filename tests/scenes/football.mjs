import { footballCrowd } from './supporters.mjs'
import { FOOTBALL_DAY } from './football-day.mjs'
import { begin, open, frames, wait, picture, watchFor, goOn } from './help.mjs'
import { ready } from './together-help.mjs'
import { button, phase, seated } from './football-help.mjs'
import { footballFan } from './football-fan.mjs'
import { footballPhone, footballHands } from './football-phone.mjs'

const guest = async page => {
  const link = await page.evaluate(() => game.together.link)
  const p = await page.context().newPage()
  await p.goto(link)
  await ready(p)
  await begin(p)
  await p.locator('.bay-roster').first().waitFor({ timeout: 7000 })
  return p
}
const kickoff = async p => {
  if (await p.evaluate(() => game.sim.football.field.clock.size !== 0)) await p.click(button('KeyM'))
  await p.waitForFunction(() => game.sim.football.field.clock.size === 0)
  await p.click(button('Enter'))
  await phase(p, 'huddle')
}

async function blitzBay({ page: p, shot, log }) {
  const check = (ok, detail) => log(ok ? 'ok' : 'WRONG', detail)
  await open(p)
  const at = new URL(p.url())
  at.searchParams.set('island', 'blitz-bay')
  await p.goto(at.href)
  await ready(p)
  check(
    await p.evaluate(
      () =>
        document.querySelector('.island-copy h1').textContent === 'Blitz Bay' &&
        game.sim.terrain.island.id === 'island' &&
        !game.playing &&
        !new URL(location.href).searchParams.has('island'),
    ),
    'a direct link previews Blitz Bay without leaving the saved island',
  )
  await wait(480)
  await shot('start')
  await begin(p)
  await p.waitForFunction(() => window.game?.playing && game.sim.football?.field.phase === 'lobby')
  await frames(p, 8)
  await shot('lineup')
  await p.click(button('KeyV'))
  await frames(p, 5)
  await shot('bay')
  for (const name of ['gate', 'seats', 'goal']) {
    await p.click(button('ArrowRight'))
    await frames(p, 3)
    await shot(name)
  }
  await p.keyboard.press('ArrowRight')
  await frames(p, 3)
  check((await p.locator('.bay-views b').textContent()) === 'Island flight', 'stadium tour wraps around')
  await p.keyboard.press('v')
  await p.click(button('Help'))
  await shot('rules')
  await p.click('.bay-guide button')
  await p.click('.pick-side')
  await seated(p, 2, 0)
  await p.keyboard.press('1')
  await seated(p, 0, 0)
  await p.keyboard.press('q')
  await p.keyboard.press('r')
  await p.click(button('Role8'))
  check(await p.evaluate(() => game.sim.football.field.seats[0].defend === 8), 'play free safety on defense')
  await shot('positions')
  await p.keyboard.press('Enter')
  await kickoff(p)
  await p.keyboard.press('x')
  await p.click(button('Page5'))
  await p.click(button('Digit2'))
  await p.keyboard.press('f')
  check(
    await p.evaluate(() => {
      const s = game.sim.football.field
      return s.calls[0] === 21 && s.wing[0] === -1 && s.seats[0].attack === 0
    }),
    'solo quarterback can choose and flip a sweep',
  )
  await shot('runs')
  await p.keyboard.press('x')
  await p.click(button('Digit1'))
  check(await p.evaluate(() => game.sim.football.field.calls[0] === 0), 'pass tab switches back to the quick game')
  await shot('playbook')
  await p.click(button('Enter'))
  await phase(p, 'set')
  await frames(p, 12)
  await shot('set')
  await phase(p, 'live')
  await p.waitForFunction(() => game.sim.football.field.left < 14.54)
  const catchPass = await watchFor(p, () => game.sim.football.field.flight?.age > 0.21, null, true)
  await p.keyboard.press('4')
  await catchPass()
  check(
    await p.evaluate(
      () => game.sim.football.field.flight.target === 4 && game.sim.football.field.players.length === 22,
    ),
    'choose the flanker from five targets',
  )
  await shot('throw')
  await goOn(p)
  await p.waitForFunction(
    () =>
      (['live', 'dead'].includes(game.sim.football.field.phase) && !game.sim.football.field.flight) ||
      game.sim.football.field.phase === 'dead',
  )
  if (await p.evaluate(() => game.sim.football.field.phase === 'live')) await p.keyboard.press('Shift')
  await p.keyboard.press('Escape')
  await p.locator('.pause-actions').waitFor()
  const paused = await p.evaluate(() => game.sim.football.field.left)
  await wait(380)
  check(await p.evaluate(t => t === game.sim.football.field.left, paused), 'solo play pauses')
  await shot('paused')
  await p.click('.resume')
  await frames(p, 3)
  // Finish a whole regulation match from here. Play the same signals used by the keyboard.
  const match = await p.evaluate(() => {
    const { sim, stadium } = game,
      sides = new Set(),
      steps = []
    const s = sim.football.field
    for (let i = 0; i < 130 * 1200 && s.phase !== 'over'; i++) {
      if (s.phase === 'huddle') {
        sides.add(s.offense)
        if (s.offense === 0) stadium.key(steps.length % 2 ? 'PickPass' : 'PickRun')
        stadium.key('Digit' + (1 + (steps.length % 4)))
        stadium.key('Enter')
      }
      if (s.phase === 'live' && !s.exchange && !s.passed && s.left < 14 && s.offense === 0) stadium.key('Space')
      if (s.phase === 'dead') {
        steps.push(s.result)
        stadium.key('Enter')
      }
      sim.step()
    }
    return { phase: s.phase, score: s.points, sides: sides.size, plays: steps.length }
  })
  check(
    match.phase === 'over' && match.sides === 2 && match.plays >= 4,
    'both sides took the field ' + JSON.stringify(match),
  )
  await frames(p, 12)
  await shot('final')
  await p.click(button('Enter'))
  await phase(p, 'huddle')
  check(await p.evaluate(() => game.sim.football.field.offense === 1), 'rematch starts with the other side on offense')
  await lateScore(p, shot, check)
  await p.keyboard.press('Escape')
  await p.click('.stop')
  await phase(p, 'lobby')
  await p.click(button('Home'))
  check(await p.locator('.go').isVisible(), 'the back arrow reaches island selection')
}

// The last scorers get their touchdown. Only the match winners celebrate at full time.
async function lateScore(p, shot, check) {
  await p.evaluate(() => {
    const { sim, stadium } = game,
      s = sim.football.field
    Object.assign(s, { first: 0, drive: 3, spot: 99, line: 100, down: 4, points: [14, 0], yards: [150, 74] })
    stadium.key('Enter')
    stadium.key('Tab')
    for (let i = 0; s.phase === 'set' && i < 300; i++) sim.step()
    s.exchange = false
    // Give the last runner an open sideline. Let him cross the goal line
    // in real time so the replay gets the whole approach.
    Object.assign(s.players[s.carrier], { x: 24, y: 96.6, vy: 6.25 })
    s.passed = true
  })
  await phase(p, 'dead')
  await p.waitForFunction(() => game.stadium.view.film.current?.progress > 0.3, null, { timeout: 6400 })
  await shot('lateScore')
  check(
    await p.evaluate(
      () => game.stadium.view.film.current.moment.kind === 'Touchdown' && game.sim.football.field.seats[0].focus >= 0,
    ),
    'Tab changed a defender and the touchdown replay started without a key',
  )
  await p.keyboard.press('Enter')
  await phase(p, 'over')
  await frames(p, 9)
  check(
    await p.evaluate(
      () =>
        game.sim.football.field.points.join() === '14,7' &&
        game.stadium.view.shirts.players.every(
          (a, i) => Math.max(a.fig.bone.armR.rotation.x, a.fig.bone.armL.rotation.x) > 1.5 === i < 11,
        ) &&
        document.querySelector('.bay-win').textContent.includes('Tides win'),
    ),
    'the last touchdown does not decide a match won by the other team',
  )
  await shot('winner')
  await p.keyboard.press('v')
  await p.waitForFunction(() => game.stadium.view.film.manual && !!game.stadium.view.film.current)
  await p.keyboard.press('Enter')
  await frames(p, 2)
  check(
    await p.evaluate(() => game.sim.football.field.phase === 'over' && !game.stadium.view.film.current),
    'review without a second score or rematch',
  )
  await p.click(button('Enter'))
  await phase(p, 'huddle')
}

async function footballFriends({ page, log, shot }) {
  const check = (ok, detail) => log(ok ? 'ok' : 'WRONG', detail)
  await open(page, 'blitz-bay')
  await begin(page)
  await page.click(button('KeyC'))
  await page.waitForFunction(() => !!game.together.code)
  const other = await guest(page)
  await seated(page, 2, 1)
  await shot('against')
  await other.click(button('Digit2'))
  await seated(page, 1, 1)
  await shot('together')
  await kickoff(page)
  await phase(other, 'huddle')
  await other.click(button('Digit4'))
  await page.waitForFunction(() => game.sim.football.field.seats[1].change === 3)
  await page.click(button('Digit2'))
  await other.waitForFunction(() => game.sim.football.field.calls[0] === 1)
  check(
    await other.evaluate(
      () => game.sim.football.field.calls.join() === '1,-1' && game.sim.football.field.seats[1].change === 3,
    ),
    'the guest sees only their team’s calls',
  )
  await picture(other, 'footballFriends-receiver')
  await other.click(button('Enter'))
  await page.waitForFunction(() => game.sim.football.field.seats[1].ready)
  await shot('waiting')
  await page.click(button('Digit3'))
  await page.click(button('KeyF'))
  await other.waitForFunction(() => {
    const s = game.sim.football.field
    return s.calls[0] === 2 && s.wing[0] === -1
  })
  check(
    await other.evaluate(() => game.sim.football.field.seats[1].ready && game.sim.football.field.seats[1].change === 3),
    'a new play and flip keep the other player ready with their adjustment',
  )
  await page.click(button('Enter'))
  await phase(other, 'live')
  const thrown = await watchFor(page, () => game.sim.football.field.passed)
  await page.keyboard.press('1')
  check(await thrown(), 'the host threw to a human teammate')
  await other.waitForFunction(() => game.sim.football.field.passed)
  await picture(other, 'footballFriends-play')
  await page.keyboard.press('Escape')
  await page.click('.stop')
  await phase(other, 'lobby')
  await other.click('.pick-side')
  await seated(page, 2, 1)
  await kickoff(page)
  await phase(other, 'huddle')
  await other.click(button('Page0'))
  await other.click(button('Digit3'))
  await page.waitForFunction(() => game.sim.football.field.calls[1] === 2)
  check(
    await other.evaluate(
      () =>
        game.sim.football.field.offense === 0 &&
        game.sim.football.field.calls[0] === -1 &&
        game.sim.football.field.seats[0].change === 0,
    ),
    'a friend on defense cannot see the offensive play',
  )
  await other.keyboard.press('r')
  await other.click(button('Role8'))
  await other.click(button('KeyR'))
  await page.waitForFunction(() => game.sim.football.field.seats[2].defend === 8)
  await other.keyboard.press('Tab')
  await page.waitForFunction(() => game.sim.football.field.seats[2].defend === 9)
  await other.waitForFunction(() => document.querySelector('.bay-cycle small')?.textContent === 'Strong safety')
  await picture(other, 'footballFriends-defense')
  await other.click(button('NextDefender'))
  await page.waitForFunction(() => game.sim.football.field.seats[2].defend === 10)
  check(
    await page.evaluate(() => game.sim.football.field.calls[1] === 2),
    'huddle keys and Switch keep the defense’s play',
  )
  await other.close()
  await seated(page, 2, -1)
  await page.click(button('Enter'))
  await phase(page, 'set')
  check(await page.evaluate(() => game.sim.football.field.seats[2].ready), 'a bot took over for the departing guest')
}

// A full local room goes through the same wires and invites as the regular game.
async function footballFour({ page, log, shot }) {
  const check = (ok, detail) => log(ok ? 'ok' : 'WRONG', detail)
  await open(page, 'blitz-bay')
  await begin(page)
  await page.click(button('KeyC'))
  await page.waitForFunction(() => !!game.together.code)
  const a = await guest(page),
    b = await guest(page),
    c = await guest(page),
    party = [page, a, b, c]
  const all = f => Promise.all(party.map(f))
  await all(p => seated(p, 3, 3))
  await a.click(button('Digit2'))
  await b.waitForFunction(() => game.sim.football.field.seats[2].trade === 1)
  await picture(b, 'footballFour-request')
  await b.click(button('Digit3'))
  await all(p => seated(p, 1, 1))
  await shot('teams')
  await kickoff(page)
  await all(p => phase(p, 'huddle'))
  await b.click(button('Page0'))
  for (const [i, p] of party.entries()) await p.click('.call-card[data-code=Digit' + (i + 1) + ']')
  await page.waitForFunction(
    () =>
      game.sim.football.field.calls.join() === '0,2' &&
      game.sim.football.field.seats.map(p => p.change).join() === '0,1,0,3',
  )
  await c.waitForFunction(
    () =>
      game.sim.football.field.calls.join() === '-1,2' &&
      game.sim.football.field.seats.map(p => p.change).join() === '0,0,0,3',
  )
  // A network update on one guest does not mean all four views have drawn it yet.
  await Promise.all(
    party.map((p, i) =>
      p.locator('.call-card[data-code=Digit' + (i + 1) + '][aria-pressed=true]').waitFor({ timeout: 3000 }),
    ),
  )
  check(
    (await all(p => p.locator('.bay-huddle .call-card[aria-pressed=true] strong').textContent()))
      .join()
      .replaceAll(/\d| /g, '') === 'Quickslants,Go,Press,QBspy',
    'four independent calls, one per role',
  )
  check(await c.locator('.bay-cover').isHidden(), 'no coverage cue reveals an opponent in the huddle')
  await picture(c, 'footballFour-corner')
  await all(p => p.click(button('Enter')))
  await all(p => phase(p, 'set'))
  await b.keyboard.press('Tab')
  await page.waitForFunction(() => game.sim.football.field.seats[2].focus === 6)
  await b.waitForFunction(
    () => {
      const s = game.sim.football.field
      const expected = s.wing[0] === s.wing[1] ? 'Cover #88' : 'Cover #17'
      return s.seats[2].focus === 6 && document.querySelector('.bay-cover:not([hidden])')?.innerText === expected
    },
    null,
    { timeout: 3500 },
  )
  check(
    await c.evaluate(
      () =>
        game.sim.football.field.calls[0] === -1 &&
        document.querySelector('.bay-cover:not([hidden])')?.innerText === 'Spy QB',
    ),
    'defensive guests see a switched receiver and their own QB spy without the offensive call',
  )
  check(await page.locator('.bay-cover').isHidden(), 'no defensive arrow on offense')
  await picture(b, 'footballFour-cover')
  await shot('set')
  await all(p => phase(p, 'live'))
  check(
    await b.evaluate(() => game.sim.football.field.seats[2].focus === 6),
    'the defender selected on the line starts the snap',
  )
  await b.keyboard.press('Tab')
  await page.waitForFunction(
    () => game.sim.football.field.seats[2].focus >= 0 && game.sim.football.field.seats[2].focus !== 6,
  )
  check(
    await page.evaluate(() => game.sim.football.field.seats[2].focus !== game.sim.football.field.seats[3].defend),
    'switch without taking a teammate’s defender',
  )
  await a.keyboard.press('Space')
  await page.waitForFunction(() => game.sim.football.field.players[1].ask > 0)
  await page.keyboard.press('1')
  await all(p => p.waitForFunction(() => game.sim.football.field.passed))
  await all(p => p.locator('.bay-cover').waitFor({ state: 'hidden', timeout: 1500 }))
  check(
    (await all(p => p.locator('.bay-cover').isHidden())).every(Boolean),
    'coverage gives way to the throw on all four screens',
  )
  check(
    (await all(p => p.evaluate(() => game.sim.football.field.seats.filter(r => r.owner < 0).length))).every(
      n => n === 0,
    ),
    'four humans in one live play',
  )
  await page.keyboard.press('Escape')
  await page.click('.stop')
  await all(p => phase(p, 'lobby'))
  await Promise.all([a, b, c].map(p => p.close()))
  await page.waitForFunction(() => game.sim.football.field.seats.filter(p => p.owner < 0).length === 3)
  check(true, 'all three bots returned after the guests left')
}

export const SCENES = {
  ...FOOTBALL_DAY,
  footballCrowd,
  footballFour,
  blitzBay,
  footballFriends,
  footballPhone,
  footballHands,
  footballFan,
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
