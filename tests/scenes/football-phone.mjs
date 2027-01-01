import { frames } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'
import { button, phase, seated } from './football-help.mjs'

async function checkPhoneHelp(p, press, say, shot) {
  for (let visit = 0; visit < 2; visit++) {
    await press(button('Help'))
    const ok = await p.locator('.bay-guide[open]').evaluate(g => {
      const text = g.innerText
      return (
        g.scrollTop === 0 &&
        g.querySelector('h2').getBoundingClientRect().top >= 0 &&
        !/\b(?:Tab|Space|Enter|Press|[KYVX])\b/.test(text) &&
        ['Switch', 'Call pass', 'Hard tackle', 'Power', 'Accuracy', 'Secure', 'Fair catch', 'Timeout'].every(n =>
          text.includes(n),
        )
      )
    })
    say(ok, 'touch rules start at the top with button names on visit ' + (visit + 1))
    if (!visit) await shot('football-guide')
    await p.locator('.bay-guide').evaluate(g => {
      g.scrollTop = g.scrollHeight
    })
    await press('.bay-guide .bay-primary')
  }
  await press('.bay-jobs')
  await press(button('UnitDefense'))
  say((await p.locator('.bay-choice footer').innerText()).includes('Tap Switch'), 'positions names the Switch button')
  await press('.bay-choice .bay-primary')
}

async function touchButtons(p, say, screen) {
  const small = await p.evaluate(() =>
    [...document.querySelectorAll('.gridiron :is(.pick-side,.bay-arrow,.bay-tab)')]
      .filter(b => b.offsetWidth)
      .filter(b => {
        const r = b.getBoundingClientRect()
        return (
          r.width < 44 ||
          r.height < 44 ||
          r.top < 0 ||
          r.left < 0 ||
          r.right > innerWidth ||
          r.bottom > innerHeight ||
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') !== b
        )
      })
      .map(b => b.dataset.code),
  )
  say(!small.length, screen + ' buttons have a clear 44px touch target', small)
}

export async function footballPhone({ page, log }) {
  const { p, press, shot, finger, say, done } = await phone(page, log, 'blitz-bay', TALL)
  await shot('football-menu')
  await press('.go')
  await phase(p, 'lobby')
  await touchButtons(p, say, 'lobby')
  await checkPhoneHelp(p, press, say, shot)
  await press('.pick-side')
  await seated(p, 2, 0)
  await shot('football-lineup')
  await press(button('Digit1'))
  await press(button('KeyM'))
  await press(button('Enter'))
  await phase(p, 'huddle')
  await press(button('PickRun'))
  await touchButtons(p, say, 'portrait playbook')
  await shot('football-plays')
  await press(button('PickPass'))
  await press(button('Page3'))
  await press(button('Digit3'))
  say(await p.evaluate(() => game.sim.football.field.calls[0] === 14), 'choose Boot sail on a phone')
  await p.setViewportSize(WIDE)
  await frames(p, 6)
  await touchButtons(p, say, 'landscape playbook')
  await shot('football-book')
  await press(button('Enter'))
  await phase(p, 'set')
  await frames(p, 19)
  await shot('football-set')
  await phase(p, 'live')
  // Steer against the called rollout, even when the formation is mirrored.
  // Inspect both fingers before touchEnd, which can lift the stick first in Chrome.
  const side = await p.evaluate(() => -game.sim.football.field.wing[0])
  const [x, y] = await finger.at('.bay-stick')
  await finger.down(1, x, y)
  await finger.to(1, x + side * 43, y, 2)
  await finger.down(2, ...(await finger.at('.bay-burst')))
  await p.waitForFunction(
    side => {
      const q = game.sim.football.field.players[0]
      return q.rest > 0 && q.vx * side > 0
    },
    side,
    { timeout: 1200 },
  )
  say(true, 'steer and burst with two fingers')
  await finger.up(2)
  await finger.up(1)
  await p.waitForFunction(side => game.sim.football.field.players[0].vx * side < 0, side, { timeout: 1200 })
  say(true, 'release the stick to resume the rollout')
  await press('.bay-target[data-code=Digit3]')
  say(await p.evaluate(() => game.sim.football.field.passed), 'tap to throw')
  await p.setViewportSize(TALL)
  await frames(p, 5)
  await shot('football-live')
  await done()
}

async function phoneDefense(p, press, shot, say) {
  await p.setViewportSize({ width: 320, height: 568 })
  await p.evaluate(() => {
    const g = game.sim.football
    g.end()
    g.ask(0, { do: 'format', seconds: 0 })
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    s.offense = 1
    s.carrier = 11
    s.calls[1] = 0
    s.wing = [1, 1]
    g.ask(0, { do: 'role', snap: s.snap, unit: 'defend', role: 7 })
    g.ask(0, { do: 'call', snap: s.snap, play: 0 })
  })
  await phase(p, 'huddle')
  await frames(p, 5)
  await touchButtons(p, say, 'narrow defense')
  say(
    await p.locator('.bay-huddle').evaluate(v => v.scrollHeight <= v.clientHeight),
    'defensive calls and Ready fit without scrolling',
  )
  await press(button('Enter'))
  await phase(p, 'set')
  await frames(p, 12)
  const pin = p.locator('.bay-cover:not([hidden])')
  say((await pin.innerText({ timeout: 3000 })) === 'Cover #21', 'the corner sees his receiver')
  await shot('football-cover')
  await press('.bay-switch')
  await frames(p, 8)
  say((await pin.innerText({ timeout: 3000 })) === 'Zone', 'Switch changes the receiver to a safety zone')
  await shot('football-zone')
}

export async function footballHands({ page, log }) {
  const { p, press, shot, say, done } = await phone(page, log, 'blitz-bay', TALL)
  await press('.go')
  await phase(p, 'lobby')
  await p.evaluate(() => {
    game.sim.football.step = () => {}
  })
  for (const play of ['quick', 'catch', 'jump', 'dive']) {
    const quick = play === 'quick'
    await p.evaluate(play => {
      const g = game.sim.football
      // The luck of a catch in traffic is with the receiver.
      g.random = () => 0.05
      g.end()
      g.ask(0, { do: 'format', seconds: 0 })
      g.ask(0, { do: 'kickoff' })
      const s = g.field,
        snap = s.snap
      const quick = play === 'quick'
      g.ask(0, { do: 'call', play: quick ? 0 : 8, snap })
      g.ask(0, { do: 'lock', snap })
      const step = Object.getPrototypeOf(g).step
      step.call(g, 1.82)
      // Leave the offensive line and crossing routes in place, with no coverage.
      for (const [i, d] of s.players.slice(11).entries())
        Object.assign(d, { x: (i - 5) * 3, y: 3, move: 'down', action: 12 })
      for (let i = 0; i < (quick ? 36 : 150); i++) step.call(g, 1 / 120)
      g.ask(0, { do: 'pass', target: quick ? 5 : 1, snap })
      const f = s.flight
      if (play === 'dive') f.to.y += 2.62
      while (f.age < f.duration - 0.54) step.call(g, 1 / 120)
      // A defender stands at the ball, so that a jump is worth it. He does not go up himself.
      if (play === 'jump')
        Object.assign(s.players[18], {
          x: f.to.x + 1.6,
          y: f.to.y + 0.9,
          move: 'idle',
          action: 0,
          cool: 9,
          vx: 0,
          vy: 0,
        })
    }, play)
    await frames(p, 13)
    await shot('football-' + play)
    if (quick || play === 'catch') {
      say(
        await p.evaluate(() => document.querySelector('.bay-coach').textContent.includes('automatic')),
        'open pass needs no tap',
      )
      if (quick)
        say(
          await p.evaluate(
            () =>
              ['.bay-action', '.bay-skill'].every(
                css => getComputedStyle(document.querySelector(css)).visibility === 'hidden',
              ) &&
              !document.querySelector('.bay-marker.play-ball:not([hidden])') &&
              getComputedStyle(document.querySelector('.bay-burst')).visibility === 'visible',
          ),
          'short open pass keeps Burst and hides Jump and Dive',
        )
    } else {
      const button = play === 'jump' ? '.bay-action' : '.bay-skill'
      say(
        await p.evaluate(button => document.querySelector(button).classList.contains('bay-leap'), button),
        'highlight ' + play,
      )
      await press(button)
    }
    const result = await p.evaluate(() => {
      const g = game.sim.football,
        s = g.field
      for (let n = 0; n < 135 && s.flight && s.phase === 'live'; n++) Object.getPrototypeOf(g).step.call(g, 1 / 120)
      return [s.catch?.who, s.moment?.kind, s.phase]
    })
    say(
      result[0] === (quick ? 5 : 1) &&
        (quick || play === 'catch' || result[1] === (play === 'jump' ? 'High point' : 'Diving catch')),
      play + ' results in a catch',
      result,
    )
    if (play === 'jump') await p.setViewportSize(WIDE)
  }
  await phoneDefense(p, press, shot, say)
  await done()
}
