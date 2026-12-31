import { existsSync } from 'node:fs'
import { CROWD, duration } from '../../src/audio/stands.ts'
import { open, begin, frames, picture } from './help.mjs'
import { ready } from './together-help.mjs'
const hit = (page, key) =>
  page.click('.gridiron button:not([hidden]):not(.bay-target)[data-code="' + key + '"]', { timeout: 5000 })
const on = (p, phase) => p.waitForFunction(x => game.sim.football.field.phase === x, phase, { timeout: 8500 })
// Advance the actual host physics from one input window to the next, leaving
// the renderer and the room connection running between button presses.
const playFor = async (p, t) => {
  await p.evaluate(t => {
    const g = game.sim.football
    const advance = Object.getPrototypeOf(g).step
    for (let i = 0; i < Math.round(120 * t); i++) advance.call(g, 1 / 120)
  }, t)
  await frames(p, 7)
}
// The browser is muted. Check the decoded audio and the cuts it actually
// starts without requiring contributors to have the optional recordings.
async function watchPack(p) {
  if (!existsSync(new URL('../../public/assets/sounds/football-stadium.mp3', import.meta.url))) return
  await p.evaluate(size => {
    const start = AudioBufferSourceNode.prototype.start
    window.stadiumSounds = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && Math.abs(this.buffer.duration - size) < 0.18) {
        window.stadiumPack = this.buffer
        window.stadiumSounds.push([args[1], args[2], this.loop])
      }
      return start.apply(this, args)
    }
  }, duration)
  return async check => {
    const { used, missing, punt } = await p.evaluate(cuts => {
      const b = window.stadiumPack
      const samples = b?.getChannelData(0)
      const missing = Object.entries(cuts)
        .filter(([, cue]) => {
          const begin = Math.round(cue.start * b?.sampleRate)
          const end = Math.round((cue.start + cue.length) * b?.sampleRate)
          return !samples || end > samples.length || !samples.subarray(begin, end).some(n => Math.abs(n) > 0.04)
        })
        .map(([id]) => id)
      // The boot contact should carry most of the energy. The old take
      // was a long hiss followed by a faint knock.
      const { start, length } = cuts.punt
      let impact = 0,
        total = 0
      for (let j = 0; samples && j < length * b.sampleRate; j++) {
        const power = samples[Math.round(start * b.sampleRate) + j] ** 2
        if (j < 0.06 * b.sampleRate) impact += power
        total += power
      }
      return { used: window.stadiumSounds, missing, punt: impact / total }
    }, CROWD)
    check(!missing.length, 'audio in every stadium cue ' + missing.join(', '))
    check(punt > 0.8, 'punt has a single strong impact in the first 60 ms')
    check(
      used.some(([, , loop]) => loop),
      'stadium crowd playing',
    )
    check(
      used.some(([start, length]) => start === CROWD.snap.start && length < 0.15),
      'recorded playbook button',
    )
    for (const id of ['placekick', 'whistle', 'catch'])
      check(
        used.some(([start]) => start === CROWD[id].start),
        'heard ' + id,
      )
  }
}
async function footballClock({ page: p, shot, log }) {
  const check = (a, b) => log(a ? 'ok' : 'WRONG', b)
  await open(p, 'blitz-bay')
  const audio = await watchPack(p)
  await begin(p)
  await on(p, 'lobby')
  if (audio) await p.waitForFunction(() => window.stadiumPack, null, { timeout: 6000 })
  await p.evaluate(() => {
    const g = game.sim.football
    // This opening kick comes down just behind the goal line.
    g.random = () => 0.8
    g.step = () => {}
  })
  await hit(p, 'Enter')
  await on(p, 'huddle')
  await hit(p, 'Lane2')
  await shot('receiver')
  await hit(p, 'Enter')
  await playFor(p, 3.1)
  await hit(p, 'KeyX')
  await playFor(p, 4.3)
  check(
    await p.evaluate(() => {
      const s = game.sim.football.field
      return (
        s.phase === 'dead' &&
        s.result === 'Touchback' &&
        s.next === 35 &&
        s.kick.caught >= 100 &&
        s.clock.time === 180 &&
        s.kick.fair
      )
    }),
    'take a knee in the end zone on the opening kickoff',
  )
  await shot('kickoff-knee')
  await playFor(p, 3.1)
  await on(p, 'huddle')
  check(await p.evaluate(() => game.sim.football.field.spot === 35), 'start at the 35 after the knee')
  await p.evaluate(() => {
    const g = game.sim.football,
      s = g.field
    g.random = () => 0.47
    s.points = [13, 14]
    g.stats[0].points[0] = 13
    g.stats[1].points[0] = 14
    s.spot = 70
    s.line = 78
    s.down = 4
    s.wind = 4
    Object.assign(s.clock, { period: 4, time: 2.6, warned: true, running: true })
    g.ask(0, { do: 'call', snap: s.snap, play: 5 })
  })
  await frames(p, 4)
  await hit(p, 'KeyY')
  await playFor(p, 0.8)
  check(
    await p.evaluate(() => {
      const c = game.sim.football.field.clock
      return c.breaks[0] === 2 && c.time === 2.6 && !c.running
    }),
    'stop the clock with a timeout',
  )
  await hit(p, 'KeyK')
  await frames(p, 4)
  await shot('fourth')
  await p.keyboard.press('3')
  await p.waitForFunction(() => game.sim.football.field.unit === 'field goal')
  await hit(p, 'Enter')
  await playFor(p, 0.679)
  await shot('power')
  await p.keyboard.press('Space')
  await playFor(p, 0.492)
  await shot('accuracy')
  await hit(p, 'Space')
  await playFor(p, 0.83)
  await shot('plant')
  await playFor(p, 1.61)
  await shot('high')
  await playFor(p, 1.87)
  await shot('goal')
  check(
    await p.evaluate(() => game.sim.football.field.result === 'Field goal'),
    'make the go-ahead kick on fourth down',
  )
  await playFor(p, 8.9)
  await on(p, 'over')
  await shot('winner')
  await audio?.(check)
  await hit(p, 'KeyG')
  await frames(p, 4)
  await shot('box')
  check(
    await p.evaluate(() => game.sim.football.stats[0].players.some(x => x.long === 47 && x.made === 1)),
    'credit the kicker in the box score',
  )
  await p.click('.bay-box nav button:nth-child(2)')
  await shot('scoring')
  await p.click('.bay-scoring-film', { timeout: 2500 })
  await frames(p, 9)
  check(
    await p.evaluate(() => game.stadium.view.film.current?.reel?.result === 'Walk-off kick'),
    'jump to a scoring play from the final stats',
  )
  await p.click('.bay-chapters button[aria-current]', { timeout: 2500 })
  await frames(p, 4)
  check(
    await p.evaluate(() => game.stadium.view.film.current?.progress < 0.23),
    'tap the timeline to replay the winning kick',
  )
  await p.keyboard.press('Escape')
  await frames(p, 4)
  await hit(p, 'KeyJ')
  await frames(p, 11)
  check(
    await p.evaluate(() => game.stadium.view.film.playingReel),
    'postgame highlights play without starting a new match',
  )
  await shot('reel')
  await p.keyboard.press('Escape')
  await frames(p, 6)
  await hit(p, 'Enter')
  await on(p, 'huddle')
  check(
    await p.evaluate(
      () => game.stadium.view.film.highlights === 0 && !game.sim.football.stats[0].players.some(x => x.made),
    ),
    'new match clears film and stats',
  )
}
async function opponent(page) {
  await hit(page, 'KeyC')
  await page.waitForFunction(() => !!game.together.code)
  const away = await page.context().newPage()
  await away.goto(await page.evaluate(() => game.together.link))
  await ready(away)
  await begin(away)
  await on(away, 'lobby')
  await page.waitForFunction(() => game.sim.football.field.seats[2].owner === 1)
  return away
}

async function footballReturn({ page, log, shot }) {
  const check = (a, b) => log(a ? 'ok' : 'WRONG', b)
  await open(page, 'blitz-bay')
  await begin(page)
  await on(page, 'lobby')
  const away = await opponent(page)
  await page.evaluate(() => {
    game.sim.football.step = () => {}
    // Chance decides who receives. Here it is the host.
    game.sim.football.random = () => 0.5
  })
  await hit(page, 'Enter')
  await on(away, 'huddle')
  await page.evaluate(() => {
    game.sim.football.random = Math.random
    const s = game.sim.football.field
    Object.assign(s.clock, { period: 4, time: 36, warned: true, notice: '' })
    s.wind = -6
    s.points = [24, 22]
    game.sim.football.stats[0].points[1] = 24
    game.sim.football.stats[1].points[1] = 22
  })
  await away.waitForFunction(() => game.sim.football.field.clock.period === 4)
  await picture(away, 'footballReturn-options')
  await hit(away, 'Teamonside')
  await page.waitForFunction(() => game.sim.football.field.unit === 'onside')
  await hit(page, 'Lane0')
  await shot('hands')
  await hit(page, 'Enter')
  await hit(away, 'Enter')
  await on(away, 'set')
  for (let j = 0; j < 5; j++) await away.keyboard.press('ArrowRight')
  await page.waitForFunction(() => game.sim.football.field.kick.aim === 0.5)
  await playFor(page, 0.5583)
  await away.waitForFunction(() => game.sim.football.field.kick.elapsed > 0.54)
  await picture(away, 'footballReturn-aim')
  await hit(away, 'Space')
  await page.waitForFunction(() => game.sim.football.field.kick.stage === 'accuracy')
  await playFor(page, 0.4917)
  await away.waitForFunction(
    () => game.sim.football.field.kick.stage === 'accuracy' && game.sim.football.field.kick.elapsed > 0.48,
  )
  await away.keyboard.press('Space')
  await on(page, 'live')
  await playFor(page, 1.534)
  await shot('bounce')
  await away.waitForFunction(() => document.querySelector('.bay-air')?.textContent?.includes('/ 10 yd'), undefined, {
    timeout: 3000,
  })
  await picture(away, 'footballReturn-distance')
  await playFor(page, 0.319)
  await shot('prompt')
  await hit(page, 'Space')
  await playFor(page, 0.193)
  await shot('leap')
  await playFor(page, 0.81)
  await on(away, 'dead')
  const result = x =>
    x.evaluate(() => {
      const s = game.sim.football.field
      return [s.result, s.carrier, s.next, s.snap, s.clock.time]
    })
  const ruling = await result(page)
  check(
    JSON.stringify(ruling) === JSON.stringify(await result(away)) &&
      ['Kick secured', 'Onside recovered'].includes(ruling[0]),
    'both players see the same recovery and spot ' + ruling,
  )
  await shot('recovery')
  await playFor(page, 8.1)
  await on(away, 'huddle')
  check(
    await away.evaluate(r => {
      const s = game.sim.football.field
      return s.offense === Number(r[0] === 'Onside recovered') && s.spot === r[2] && s.down === 1
    }, ruling),
    'the next possession follows the recovery',
  )
  await away.close()
}

/** A lost graphics device must not cost the owner a room or a rematch. */
async function footballRecovery({ page: p, shot, log }) {
  const check = (ok, why) => log(ok ? 'ok' : 'WRONG', why)
  await open(p, 'blitz-bay')
  await begin(p)
  await on(p, 'lobby')
  const field = async name => {
    await frames(p, 5)
    const drawn = await p.evaluate(() => {
      const { stage } = game
      const small = document.createElement('canvas')
      small.width = 48
      small.height = 28
      const g = small.getContext('2d')
      stage.render(0)
      g.drawImage(stage.canvas, 0, 0, 48, 28)
      const pixels = g.getImageData(0, 0, 48, 28).data
      let min = 255,
        max = 0
      for (let i = 0; i < pixels.length; i += 4) {
        min = Math.min(min, pixels[i + 1])
        max = Math.max(max, pixels[i + 1])
      }
      return max - min > 60 && stage.camera.matrixWorld.elements.every(Number.isFinite)
    })
    check(drawn, name + ' has a stadium behind the buttons')
    await shot(name)
  }
  await hit(p, 'KeyM')
  await hit(p, 'Enter')
  await on(p, 'huddle')
  const score = await p.evaluate(() => {
    const b = game.sim.football,
      s = b.field
    s.spot = 97
    s.line = 100
    b.ask(0, { do: 'call', play: 0, snap: s.snap })
    // Two of the defenses that the bots choose from have a man right where the runner is put, who rightly holds them up.
    s.calls[1] = 0
    b.ask(0, { do: 'lock', snap: s.snap })
    for (let n = 0; n < 260; n++) b.step(1 / 120)
    Object.assign(s.players[s.carrier], { y: 99.5, vx: 0, vy: 8 })
    b.step(1 / 120)
    const crossed = s.result === 'Touchdown' && s.players[s.carrier].y < 100
    game.frame(1 / 60)
    const size = Object.getOwnPropertyDescriptor(window, 'innerWidth')
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 0 })
      game.stage.resize()
      game.frame(1 / 60)
    } finally {
      Object.defineProperty(window, 'innerWidth', size)
      game.stage.resize()
    }
    // Spoil the live view during the celebration. The replay must still have a stadium.
    for (let n = 0; n < 90; n++) b.step(1 / 120)
    game.frame(1 / 60)
    game.stage.camera.position.x = NaN
    game.frame(1 / 60)
    return crossed && s.result === 'Touchdown'
  })
  check(score, 'the ball scored before the runner crossed the line')
  await field('celebration')
  await p.waitForFunction(() => !!game.stadium.view.film.current, null, { timeout: 6000 })
  await p.evaluate(() => {
    window.loss = game.stage.renderer.getContext().getExtension('WEBGL_lose_context')
    window.loss.loseContext()
  })
  await p.waitForFunction(() => game.stage.interrupted)
  const stopped = await p.evaluate(() => game.sim.football.field.left)
  await p.waitForSelector('.bay-restoring:visible')
  await frames(p, 3)
  check(await p.evaluate(t => game.sim.football.field.left === t, stopped), 'solo play waits for a picture')
  await p.waitForSelector('.backup-view')
  check(
    await p.evaluate(() => game.sim.football.field.points[0] === 7 && game.stage.renderer.getContext().isContextLost()),
    'the original canvas is still lost and the score survived',
  )
  await field('backup')
  // Escape dismisses active film. Open the menu from the next play call.
  await on(p, 'huddle')
  await p.waitForSelector('.bay-huddle:visible')
  await p.keyboard.press('Escape')
  await p.click('.stop')
  await on(p, 'lobby')
  await field('lineup')
  const away = await opponent(p)
  const room = await p.evaluate(() => game.together.code)
  await hit(p, 'Enter')
  await on(away, 'huddle')
  await hit(away, 'Enter')
  await p.waitForFunction(() => game.sim.football.field.seats[2].ready)
  await p.evaluate(() => window.loss.restoreContext())
  await p.waitForFunction(() => !game.stage.interrupted && !document.querySelector('.backup-view'))
  await field('restored')
  await hit(p, 'Enter')
  await on(p, 'live')
  await on(away, 'live')
  await field('next-snap')
  check(
    await p.evaluate(id => game.together.code === id && game.sim.football.field.seats[2].owner === 1, room),
    'the guest is still playing in the same room',
  )
  await away.close()
}

async function footballFumble({ page, log, shot }) {
  const check = (ok, why) => log(ok ? 'ok' : 'WRONG', why)
  await open(page, 'blitz-bay')
  await begin(page)
  await on(page, 'lobby')
  const away = await opponent(page)
  await page.evaluate(() => {
    // Hold the room between snapshots, but let both browsers draw and play
    // back their own samples. Keep the real tackle and recovery simulation.
    const g = game.sim.football
    g.step = () => {}
    g.random = () => 0.01
    g.ask(0, { do: 'format', seconds: 0 })
    g.ask(0, { do: 'kickoff' })
    for (const id of [1, 0]) g.ask(id, { do: 'lock', snap: g.field.snap })
    Object.getPrototypeOf(g).step.call(g, 1.82)
    const s = g.field
    const i = 11 + s.seats[2].defend
    s.carrier = 5
    s.passed = true
    s.exchange = false
    s.left = 13.8
    for (const [n, p] of s.players.entries()) {
      Object.assign(p, {
        x: ((n % 11) - 5) * 3.2,
        y: n < 11 ? 22 - ((n * 3) % 7) : 59 + ((n * 5) % 8),
        vx: 0,
        vy: 0,
        move: 'idle',
        cool: 0,
        action: 0,
        link: -1,
      })
    }
    Object.assign(s.players[5], { x: -1, y: 36, vy: 7 })
    Object.assign(s.players[i], { x: -1, y: 45, vy: -8 })
    g.ask(0, { do: 'steer', x: 0, y: 1, snap: s.snap })
    g.ask(1, { do: 'steer', x: 0, y: -1, snap: s.snap })
  })
  for (let k = 0; k < 5; k++) await playFor(page, 9 / 120)
  await on(away, 'live')
  await away.waitForFunction(() => document.querySelector('.bay-skill')?.textContent.includes('Hard tackle'))
  await hit(away, 'KeyF')
  await page.waitForFunction(() => game.sim.football.field.players.some(p => p.move === 'rip'))
  await playFor(page, 11 / 120)
  await playFor(page, 14 / 120)
  await away.waitForFunction(() => game.sim.football.field.fumble?.won === -1)
  await playFor(page, 0.22)
  await shot('loose')
  await picture(away, 'footballFumble-guest')
  const live = p =>
    p.evaluate(() => {
      const { field: s } = game.sim.football
      return [s.fumble?.hit, s.fumble?.by, s.fumble?.won, document.querySelector('.bay-coach').textContent]
    })
  const expected = await live(page)
  check(
    expected[2] === -1 &&
      expected[3].includes('Fumble') &&
      JSON.stringify(expected) === JSON.stringify(await live(away)),
    'both sides see the same live fumble',
  )
  for (let k = 0; k < 13; k++) await playFor(page, 0.1)
  await playFor(page, 0.66)
  await on(page, 'dead')
  await on(away, 'dead')
  const result = p =>
    p.evaluate(() => {
      const { field: s, stats } = game.sim.football
      return [s.fumble?.won, s.result, s.moment?.kind, stats[0].team.turnovers]
    })
  const outcome = await result(page)
  check(
    outcome[0] === expected[0] &&
      outcome[1] === 'Fumble lost' &&
      outcome[2] === 'Fumble' &&
      outcome[3] === 1 &&
      JSON.stringify(outcome) === JSON.stringify(await result(away)),
    'host and guest agree on the pickup, turnover and replay',
  )
  await playFor(page, 0.86)
  for (const p of [page, away]) {
    await p.waitForFunction(() => game.stadium.view.film.current?.moment.kind === 'Fumble')
    check(
      await p.evaluate(() => document.querySelector('.bay-highlight')?.textContent.includes('Forced fumble')),
      'automatic replay follows the defender who forced the fumble',
    )
  }
  await playFor(page, 0.35)
  await shot('hit')
  await playFor(page, 1.33)
  await shot('impact')
  await playFor(page, 0.91)
  await shot('bounce')
  await playFor(page, 1.65)
  for (const p of [page, away]) {
    await on(p, 'huddle')
    check(
      await p.evaluate(() => !game.stadium.view.film.current && !!document.querySelector('.bay-huddle')),
      'the next play call replaces the fumble replay on both screens',
    )
  }
  await shot('result')
  await away.close()
}

export const FOOTBALL_DAY = { footballClock, footballReturn, footballRecovery, footballFumble }
