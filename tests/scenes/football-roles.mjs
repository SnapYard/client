// A guest as the quarterback, the runner, the receiver and the caller of plays, as everybody in the room sees it.
import { button } from './football-help.mjs'
import { labeled, together } from './football-pair.mjs'
import { frames } from './help.mjs'

const early = { period: 1, time: 150 }
/** The host's teammate takes the snap. */
const swapped = { 0: { attack: 1 }, 1: { attack: 0 } }
/** A quarterback in space, or with a rusher on him and his receivers bunched in the middle of the field. */
async function drop(g, side, pressed) {
  const q = 11 * side,
    foe = 11 - q
  await g.snap(0.6)
  await g.clear(1 - side, 75)
  const still = { vx: 0, vy: 0, move: 'idle', action: 0, cool: 0, link: -1 }
  const place = { [q]: { ...still, x: pressed ? 0 : 13, y: 33 } }
  if (pressed) {
    place[foe + 2] = { ...still, x: 0.4, y: 36.6 }
    for (let n = 1; n < 6; n++) place[q + n] = { ...still, x: 2 * n - 6, y: 60 }
  }
  await g.put(place, { exchange: false })
  await g.seconds(0.04)
}
const footballPasser = together('footballPasser', 2, async g => {
  await g.start()
  const throwAway = async (who, side, pressed, result, seats) => {
    const what = `${result} by ${who === g.mate ? 'the teammate' : 'the guest'}`
    await g.stage({ offense: side, spot: 40, calls: [0, 0], clock: early, seats })
    await drop(g, side, pressed)
    const view = await g.see(who)
    g.check(labeled(view, 'KeyX') === 'Throw away', 'the passer may throw it away', view.buttons)
    await g.press(who, 'x', `s => s.passed`)
    await g.seconds(0.3)
    await g.compare(what + ', the throw')
    await g.play(`s => s.phase === 'dead'`)
    const end = await g.compare(what, true)
    const next = pressed ? 30 : 40
    g.check(
      end.every(v => v.same.result === result && v.same.next === next),
      `next from the ${next}`,
      end[1].same.card,
    )
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    const after = await g.compare(what + ', the next down')
    g.check(
      after.every(v => v.same.down === 2 && v.same.spot === next && v.same.line === 50),
      'second down',
      after[1].same.board,
    )
  }
  await throwAway(g.away, 1, false, 'Incomplete')
  await throwAway(g.away, 1, true, 'Intentional grounding')
  await throwAway(g.mate, 0, false, 'Incomplete', swapped)
  await throwAway(g.mate, 0, true, 'Intentional grounding', swapped)
})

const footballSlider = together('footballSlider', 2, async g => {
  await g.start()
  const goDown = async (who, side, shirt, label, seats) => {
    const what = `${label} by ${who === g.mate ? 'the teammate' : 'the guest'}`
    await g.stage({ offense: side, spot: 40, calls: [0, 0], clock: early, seats })
    await g.snap(0.6)
    await g.clear(1 - side, 85)
    const run = { x: 3, y: 46, vx: 0, vy: 6, move: 'idle', action: 0, cool: 0, link: -1 }
    await g.put({ [shirt]: run }, { exchange: false, passed: true, carrier: shirt })
    await g.seconds(0.2)
    const view = await g.see(who)
    g.check(labeled(view, 'KeyX') === label, `the button says ${label}`, view.buttons)
    await g.press(who, 'x', `s => s.players[${shirt}].move === 'slide'`)
    await g.seconds(0.1)
    await g.compare(what + ', on the way down', true)
    await g.play(`s => s.phase === 'dead'`)
    const end = await g.compare(what, true)
    g.check(
      end.every(v => v.same.result === 'Slide' && !v.same.hold && !/wrap|tag/.test(v.same.moves)),
      'down without a tackle on any screen',
      end[1].same.card,
    )
  }
  await goDown(g.away, 1, 11, 'Slide')
  await goDown(g.mate, 0, 0, 'Slide', swapped)
  await goDown(g.mate, 0, 1, 'Go down', { 0: { attack: 0 }, 1: { attack: 1 } })
})

const footballDiver = together('footballDiver', 1, async g => {
  await g.start()
  /** The guest throws to the first receiver and dives for it with him. */
  const dive = async what => {
    await g.stage({ offense: 1, spot: 25, calls: [0, 8], wing: [1, 1], clock: early })
    await g.lineUp()
    await g.play(`s => s.phase === 'live'`)
    await g.clear(0, 3)
    await g.seconds(1.25)
    // Whatever he did to get off the line is over.
    await g.put({ 12: { move: 'idle', action: 0, cool: 0 } })
    await g.level()
    await g.press(g.away, '1', `s => s.flight?.target === 12`)
    await g.host.evaluate(() => {
      game.sim.football.field.flight.to.y += 2.62
    })
    await g.play(`s => s.flight.duration - s.flight.age < 0.54`)
    const [, view] = await g.compare(what + ', the ball coming down')
    g.check(labeled(view, 'KeyF') === 'Dive', 'the receiver may dive', view.buttons)
    await g.press(g.away, 'f', `s => ['setDive', 'layout'].includes(s.players[12].move)`)
    await g.play(`s => !s.flight || s.phase === 'dead'`)
    await g.compare(what + ', the catch')
    await g.play(`s => s.players[12].move === 'grounded' && s.players[12].action < 2.3 || s.phase === 'dead'`)
    const down = await g.compare(what + ', on the turf', true)
    g.check(
      labeled(down[1], 'Space') === 'Get up' && labeled(down[1], 'KeyX') === 'Stay down',
      'the guest may get up or stay down',
      [down[1].buttons, down[1].coach],
    )
    g.check(down[0].coach === 'Touch the runner!', 'the other side is told to touch him', down[0].coach)
  }
  const film = async what => {
    for (const p of g.all) await p.keyboard.press('v')
    await Promise.all(
      g.all.map(p => p.waitForFunction(() => game.stadium.view.film.current?.progress > 0.5, null, { timeout: 9000 })),
    )
    const shots = await Promise.all(
      g.all.map(p =>
        p.evaluate(() => {
          const { moment, result } = game.stadium.view.film.current
          return [
            moment.kind,
            moment.star,
            +moment.at.toFixed(1),
            result,
            document.querySelector('.bay-highlight').innerText,
          ]
        }),
      ),
    )
    g.check(shots[0].join() === shots[1].join(), what + ' is the same film on both', shots)
    await g.shoot(what + ' film')
    for (const p of g.all) await p.keyboard.press('Escape')
    await frames(g.host, 4)
  }
  await dive('getting up')
  await g.press(g.away, 'Space')
  await g.play(`s => s.players[12].move === 'rise'`)
  await g.compare('he gets up', true)
  await g.play(`s => s.players[12].move === 'idle'`)
  await g.seconds(0.4)
  const [, up] = await g.compare('and runs on')
  g.check(labeled(up, 'KeyX') === 'Go down', 'he may go down again', up.buttons)
  await g.press(g.away, 'x', `s => ['slide', 'kneel'].includes(s.players[12].move)`)
  await g.play(`s => s.phase === 'dead'`)
  await g.compare('the end of that run')
  await film('getting up')
  await dive('staying down')
  await g.press(g.away, 'x')
  await g.play(`s => s.phase === 'dead'`)
  const stay = await g.compare('he stays down', true)
  g.check(
    stay.every(v => v.same.result === 'Down' || v.same.result === 'First down'),
    'dead where he lies',
    stay[1].same.card,
  )
  await film('staying down')
  await dive('being touched')
  await g.host.evaluate(() => {
    const { players: p } = game.sim.football.field
    Object.assign(p[3], { x: p[12].x + 1.9, y: p[12].y + 0.5, vx: 0, vy: 0, move: 'idle', action: 0, cool: 0 })
  })
  await g.play(`s => s.phase === 'dead'`)
  const touch = await g.compare('the touch', true)
  g.check(
    touch.every(v => v.same.moves.split(',')[3] === 'tag' && !v.same.hold),
    'touched down, with no tackle',
    touch[1].same.card,
  )
  await film('being touched')
})

/** What the play picker of a page has open. */
const picker = p =>
  p.evaluate(() => {
    const one = css => document.querySelector('.bay-huddle ' + css)
    return [
      one('h2')?.innerText.split('\n')[0],
      one('[data-code^=Page][aria-pressed=true]')?.dataset.code,
      one('.call-card[aria-pressed=true]')?.dataset.code,
    ].join(' ')
  })
const footballPicker = together('footballPicker', 2, async g => {
  await g.start()
  const choose = async (p, page, digit) => {
    // The passes and the runs of an offense are apart.
    if (!(await p.locator(button('Page' + page)).count())) await p.click(button(page < 4 ? 'PickPass' : 'PickRun'))
    await p.click(button('Page' + page), { timeout: 5000 })
    await p.click(button('Digit' + digit), { timeout: 5000 })
    await p.waitForFunction(
      ([page, digit]) =>
        document.querySelector(`.bay-huddle [data-code=Page${page}][aria-pressed=true]`) &&
        document.querySelector(`.call-card[data-code=Digit${digit}][aria-pressed=true]`),
      [page, digit],
      { timeout: 4000 },
    )
  }
  const read = () => Promise.all(g.all.map(picker))
  /** A pass that nobody catches, and the huddle after it. */
  const incomplete = async (p, q, down) => {
    await g.put({}, { down })
    await g.snap(0.5)
    await g.clear(q ? 0 : 1, 80)
    await g.put({ [q]: { x: 13, y: 32, vx: 0, vy: 0, move: 'idle' } }, { exchange: false })
    await g.seconds(0.05)
    await g.press(p, 'x', `s => s.passed`)
    await g.play(`s => s.phase === 'huddle'`, { speed: 2 })
    await frames(g.host, 5)
    await g.compare('the next huddle')
  }
  await g.stage({ offense: 0, spot: 40, calls: [0, 0], clock: early })
  await choose(g.host, 2, 3)
  await choose(g.away, 1, 2)
  await choose(g.mate, 1, 1)
  const ours = await read()
  g.check(ours[2].startsWith('Your assignment'), 'the teammate picks their own assignment', ours)
  await g.shoot('choosing')
  await incomplete(g.host, 0, 1)
  const again = await read()
  g.check(again[0] === ours[0] && again[1] === ours[1], 'both captains find their last calls', again)
  g.check(/^Your assignment.* Page1 $/.test(again[2]), 'the teammate finds the page they used last', again[2])
  await g.shoot('again')
  await incomplete(g.host, 0, 4)
  g.check((await g.see(g.host)).same.offense === 1, 'the ball goes over')
  await g.shoot('over')
  await choose(g.host, 0, 4)
  await choose(g.away, 3, 2)
  const theirs = await read()
  g.check(theirs[2].startsWith('Your assignment'), 'and on defense the teammate has their own page too', theirs)
  await incomplete(g.away, 11, 1)
  const kept = await read()
  g.check(kept[0] === theirs[0] && kept[1] === theirs[1], 'both captains find those calls', kept)
  await incomplete(g.away, 11, 4)
  const back = await read()
  g.check(back[0] === ours[0] && back[1] === ours[1], 'and the first ones when the ball comes back', back)
})

export const SCENES = { footballPasser, footballSlider, footballDiver, footballPicker }
