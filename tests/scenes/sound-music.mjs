// Music, the buttons and keys for it, and the sound of a piece going in.
import { existsSync } from 'node:fs'
import { wait } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'

const recordings = existsSync(new URL('../../public/assets/sounds/place.wav', import.meta.url))

export const SCENES = {
  async music({ page, shot, log }) {
    if (!recordings) return log('SKIPPED: needs the recordings, which npm run audio fetches')
    // The buttons in the top right and their keys, in the menu and in play.
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      at = f => page.evaluate(f)
    const spy = () =>
      page.addInitScript(() => {
        const A = window.Audio
        window.players = []
        window.Audio = function () {
          const a = new A()
          players.push(a)
          return a
        }
        const make = AudioContext.prototype.createGain
        window.gains = []
        AudioContext.prototype.createGain = function () {
          const g = make.call(this)
          gains.push(g)
          return g
        }
      })
    const state = () =>
      at(() => ({
        // Without the mark that a kept file has in its name: see `src/kept.ts`.
        song: players[0]?.src
          .split('/')
          .pop()
          .replace(/\.[0-9a-f]{10}(?=\.[^.]+$)/, ''),
        on: !!players[0] && !players[0].paused && players[0].currentTime > 0,
        out: +(gains[0]?.gain.value ?? -1).toFixed(2),
        next: !document.querySelectorAll('.round')[0].hidden,
        label: document.querySelectorAll('.round')[1].title,
        toast:
          document.querySelector('.toast').style.opacity === '1' ? document.querySelector('.toast').textContent : '',
      }))
    await spy()
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    await page.click('.go')
    await wait(900)
    let s = await state()
    say(s.on && s.next && s.song === 'first-light.m4a', 'Green Isle plays as you start', s)
    await shot('green')
    for (const id of ['still-water', 'sea-glass', 'morning-mist', 'low-tide', 'first-light']) {
      if (id === 'first-light') {
        // The last cue leaves the world audible. Ordinary keys must not restart it, but Next skips the rest.
        await at(
          () =>
            new Promise(done => {
              players[0].addEventListener('ended', () => done(), { once: true })
              players[0].currentTime = players[0].duration - 0.3
            }),
        )
        await page.keyboard.press('w')
        await wait(350)
        s = await state()
        say(!s.on && s.song === 'low-tide.m4a', 'after a cue, only the island is heard', s)
      }
      await page.keyboard.press('n')
      await page.waitForFunction(
        id =>
          players[0].src.includes('/' + id + '.') &&
          players[0].readyState >= 2 &&
          players[0].currentTime > 0 &&
          !players[0].paused,
        id,
      )
      s = await state()
      say(s.on && s.song === id + '.m4a', 'Green Isle plays ' + id, s)
    }
    await at(() => game.travel('desert')).catch(() => {})
    const ready = () =>
      page.waitForFunction(
        () => window.game?.sim.terrain.island.id === 'desert' && !document.querySelector('.go').disabled,
      )
    await ready()
    s = await state()
    say(!s.on && s.next, 'quiet until the first click', s)
    await page.click('.round:nth-child(1)')
    await wait(700)
    s = await state()
    // At the main menu no island is heard: the song is chosen there, and named, and begins as you go in.
    say(
      !s.on && s.song === 'long-shadows.m4a' && s.toast === 'Long Shadows',
      'the next song is chosen from the menu',
      s,
    )
    await shot('menu')
    await page.click('.round:nth-child(2)')
    await wait(400)
    s = await state()
    say(!s.on && !s.next && s.out < 0.02, 'off', s)
    await shot('off')
    await page.click('.adjust')
    await wait(150)
    await shot('settings')
    say(
      await at(() => {
        const p = document.querySelector('.pages')
        return p.scrollHeight <= p.clientHeight + 1
      }),
      'settings fit',
    )
    await page.click('.menu-pages .shut')
    await page.click('.round:nth-child(2)')
    await wait(500)
    s = await state()
    say(!s.on && s.next, 'on again, and the menu is still quiet', s)
    await page.click('.go')
    await wait(900)
    s = await state()
    say(s.on && s.song === 'long-shadows.m4a' && s.out > 0.5, 'it plays as you go in', s)
    await page.keyboard.press('n')
    await wait(500)
    s = await state()
    say(s.on && s.song === 'riding-the-hoop.m4a' && (await at(() => game.playing)), 'N in play', s)
    await shot('play')
    await page.keyboard.press('k')
    await wait(400)
    s = await state()
    say(!s.on && s.out < 0.02, 'K turns it off', s)
    await page.keyboard.press('n')
    await wait(150)
    say((await state()).song === 'riding-the-hoop.m4a', 'N does nothing while off')
    await page.keyboard.press('k')
    await wait(300)
    await page.keyboard.press('Tab')
    await page.keyboard.type('mn')
    await wait(200)
    s = await state()
    say(
      s.on &&
        s.song === 'riding-the-hoop.m4a' &&
        (await at(() => document.querySelector('.find input').value === 'mn')),
      'typing in the finder leaves it alone',
      s,
    )
    await page.click('.round:nth-child(1)')
    await wait(400)
    s = await state()
    say(
      s.song === 'blue-hour.m4a' && (await at(() => document.activeElement.matches('.find input'))),
      'button works with the finder open',
      s,
    )
    await page.keyboard.press('Escape')
    await at(() => {
      players[0].currentTime = players[0].duration - 0.3
    })
    await wait(1400)
    s = await state()
    say(s.on && s.song === 'chant-of-the-sands.m4a', 'one song leads to the next', s)
    const wind = () => at(() => gains.map(g => +g.gain.value.toFixed(3)))
    const far = await wind()
    await at(() => {
      const c = game.sim.character,
        p = c.pos.clone()
      p.set(-72, game.sim.terrain.heightAt(-58, -14) + 2, -14)
      p.x = -58
      c.teleport(p)
    })
    await wait(3500)
    const near = await wind()
    say(
      near.some((v, i) => v > 0.6 && far[i] < 0.1),
      'the oasis can be heard from nearby',
      [far, near].map(a => a.slice(-12)),
    )
    await page.keyboard.press('n')
    await wait(150)
    await page.keyboard.press('n')
    await wait(300)
    await page.keyboard.press('k')
    await wait(200)
    await page.reload()
    await ready()
    await page.click('.lead, .title').catch(() => {})
    await wait(400)
    s = await state()
    say(!s.on && s.label.startsWith('Turn sound on'), 'remembered after a reload', s)
    await page.keyboard.press('k')
    await page.click('.go')
    await wait(900)
    s = await state()
    say(s.on && s.song === 'long-shadows.m4a', 'picks up at the same song', s)
  },
  async 'phone-music'({ page, log }) {
    if (!recordings) return log('SKIPPED: needs the recordings, which npm run audio fetches')
    const { p, press, say, shot, done } = await phone(page, log, 'island', TALL)
    // A phone can leave a media element at full volume despite what the game asks.
    await p.evaluate(() => {
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set: () => {} })
      const make = AudioContext.prototype.createMediaElementSource
      AudioContext.prototype.createMediaElementSource = function (player) {
        window.song = player
        const source = make.call(this, player)
        const connect = source.connect
        source.connect = function (to) {
          window.trim = to
          return connect.call(this, to)
        }
        return source
      }
    })
    await p.tap('.go')
    await p.waitForFunction(() => window.song && window.song.currentTime > 0)
    await press('[aria-label="Next song"]')
    await p.waitForFunction(() => window.song.src.includes('/still-water.') && window.song.currentTime > 0)
    say(
      await p.evaluate(() => Math.abs(window.trim.gain.value * window.song.volume - 0.5 * 10 ** (-13 / 20)) < 0.0001),
      'the same quiet level with read-only volume',
    )
    await shot('music-tall')
    await p.evaluate(() => {
      window.song.currentTime = window.song.duration - 0.25
    })
    await p.waitForFunction(() => window.song.ended)
    await p.setViewportSize(WIDE)
    await press('[aria-label="Next song"]')
    await p.waitForFunction(() => !window.song.paused && window.song.currentTime > 0)
    say(await p.evaluate(() => window.song.src.includes('/sea-glass.')), 'a tap starts the next song during the wait')
    await shot('music-wide')
    await done()
  },
  async sound({ page, log }) {
    if (!recordings) return log('SKIPPED: needs the recordings, which npm run audio fetches')
    await page.addInitScript(() => {
      window.playedClips = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...a) {
        if (!this.loop)
          window.playedClips.push({ s: +this.buffer.duration.toFixed(2), rate: +this.playbackRate.value.toFixed(2) })
        return start.apply(this, a)
      }
    })
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    await page.click('.go')
    await wait(800)
    for (const [id, want] of [
      ['brick-1x1', 0.07],
      ['brick-2x4', 0.07],
      ['plate-4x12', 0.07],
    ]) {
      // Clicks that come at once are heard as one, so these come apart.
      await wait(100)
      const got = await page.evaluate(id => {
        window.playedClips.length = 0
        const b = game.sim.build,
          c = game.sim.character.pos,
          S = 0.35,
          p = c.clone().set(-12 * S, 0, 24 * S)
        p.y = game.sim.terrain.heightAt(p.x, p.z)
        const part = b.place(id, 0, { pos: p, quat: game.stage.camera.quaternion.clone().identity() }, null, 'ground')
        b.remove(part)
        return window.playedClips
      }, id)
      log(got[0]?.s === want ? 'ok' : 'WRONG', id, JSON.stringify(got))
    }
  },
}

SCENES['phone-music'].startsItself = true
