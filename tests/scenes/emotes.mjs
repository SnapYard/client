import { readMusic, soundPresent, watchEmotes, guestVoices } from './emote-sound.mjs'
import { travel, begin, closePages, frames, share, wait } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'
import { photo, ready } from './together-help.mjs'

const standing = p =>
  p.waitForFunction(() => game.sim.character.grounded && !document.querySelector('.emote-key').hidden, null, {
    timeout: 5000,
  })
const opened = p => p.waitForSelector('.emote-wheel[open] [data-move=point] + .emote-art canvas', { timeout: 5000 })
const playing = (p, id = 0) => p.evaluate(id => game.sim.emotes.playing.get(id)?.move ?? '-', id)
const key = (page, n) => page.keyboard.press(n)
const choose = async (p, n) => {
  await key(p, 'Period')
  await key(p, String(n))
  await frames(p)
}

export const SCENES = {
  // A close view of each pose. Only the camera and the time are staged.
  async emotePoses({ page, shot, log }) {
    await begin(page)
    await standing(page)
    await page.setViewportSize({ width: 720, height: 720 })
    await frames(page, 6)
    await page.evaluate(() => {
      const g = window.game
      g.stage.renderer.setAnimationLoop(null)
      const camera = g.stage.camera,
        c = g.sim.character
      document.getElementById('ui').style.display = 'none'
      camera.fov = 32
      camera.position.copy(c.pos)
      camera.position.z += 4.12
      camera.position.y += 1.49
      camera.position.x += 0.13
      camera.lookAt(c.pos.x, c.pos.y + 0.99, c.pos.z)
      camera.updateProjectionMatrix()
      g.stage.csm.updateFrustums()
      g.stage.setQuality('high')
      g.parts.update(g.clock + 1, camera.position)
      g.world.update(g.sim.time, 0, camera)
    })
    const poses = { wave: 0.74, cheer: 0.63, dance: 0.25, clap: 1.13, bow: 1, laugh: 0.62, shrug: 0.48, point: 0.82 }
    const posesSeen = new Set()
    for (const [move, t] of Object.entries(poses)) {
      const ok = await page.evaluate(
        ({ move, t }) => {
          const g = window.game,
            s = g.sim
          s.time = Math.ceil(s.time / 4) * 4 + 4
          g.together.do({ do: 'emote', move, yaw: move === 'point' ? 2 : Math.PI })
          s.time += t
          g.figure.update(s.character, s, 1 / 60, 0, false, 0, 'play', 0)
          g.stage.render(1 / 60)
          g.stage.render(1 / 60)
          return g.figure.performance.active
            ? g.figure.bone.armR.quaternion
                .toArray()
                .map(v => v.toFixed(3))
                .join()
            : null
        },
        { move, t },
      )
      log(ok && !posesSeen.has(ok) ? 'ok' : 'WRONG', 'sampled a distinct pose for', move)
      posesSeen.add(ok)
      await shot(move)
    }
  },
  async emotes({ page, shot, log }) {
    const say = (ok, ...v) => log(ok ? 'ok' : 'WRONG', ...v)
    await begin(page)
    await standing(page)
    await shot('hud')
    await key(page, 'Period')
    await opened(page)
    await wait(280)
    await shot('wheel')
    await page.hover('[data-move=cheer]')
    await wait(220)
    await shot('hover')
    await page.click('[data-move=cheer]')
    await wait(495)
    say((await playing(page)) === 'cheer', 'choose by mouse')
    await shot('cheer')
    await page.waitForFunction(() => !game.sim.emotes.playing.size, null, { timeout: 4500 })
    say(
      await page.evaluate(() => game.playing && !!document.pointerLockElement && !game.toolbox.held),
      'ends on time, mouse back, hands free',
    )
    await choose(page, 3)
    await wait(500)
    say((await playing(page)) === 'dance', 'dance by number')
    await shot('dance')
    await key(page, 'Period')
    await opened(page)
    await wait(300)
    await shot('active')
    await page.click('.emote-hub')
    say((await playing(page)) === '-', 'stop at center')
    await key(page, 'Period')
    await key(page, 'ArrowRight')
    await key(page, 'Enter')
    say((await playing(page)) === 'wave', 'choose by arrow and enter')
    await page.keyboard.down('w')
    await frames(page)
    await page.keyboard.up('w')
    say((await playing(page)) === '-', 'walking cancels')
    await key(page, 'Period')
    await key(page, 'Escape')
    say(
      await page.evaluate(() => game.playing && !document.querySelector('.emote-wheel').open),
      'Escape dismisses only the picker',
    )
    await wait(400)
    await page.keyboard.down('Period')
    await opened(page)
    await wait(300)
    await page.hover('[data-move=point]')
    await page.keyboard.up('Period')
    say((await playing(page)) === 'point', 'hold and release')
    await key(page, 'Space')
    say((await playing(page)) === '-', 'jump cancels')
  },
  async emoteBuild({ page, shot, log }) {
    const say = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    await begin(page)
    await standing(page)
    await page.evaluate(() => {
      game.pitch = -0.56
    })
    await key(page, '1')
    await frames(page, 8)
    const held = () => page.evaluate(() => game.toolbox.held?.id)
    const first = await held()
    const before = await page.evaluate(() => game.sim.build.parts.size)
    await key(page, 'Period')
    await opened(page)
    await wait(250)
    const image = await page.locator('[data-move=dance] + .emote-art canvas').elementHandle()
    await page.hover('[data-move=dance]')
    await page.waitForFunction(still => !still.isConnected, image, { timeout: 2000 })
    say((await playing(page)) === '-', 'a live preview stays private')
    await shot('preview')
    await key(page, '3')
    await wait(390)
    await choose(page, 4)
    await wait(380)
    say(
      (await playing(page)) === 'clap' && first && (await held()) === first,
      'change pose without changing the held part',
    )
    await shot('switch')
    await page.mouse.click(720, 300)
    await frames(page, 4)
    const after = await page.evaluate(() => game.sim.build.parts.size)
    say(
      (await playing(page)) === '-' && after === before + 1,
      'the first build click places just one part',
      after - before,
    )
    await choose(page, 3)
    await frames(page, 4)
    await key(page, 'Tab')
    await frames(page)
    say((await playing(page)) === '-' && (await page.isVisible('.find input')), 'pieces take priority')
    await key(page, 'Escape')
    await wait(320)
    await choose(page, 3)
    await wait(310)
    await page.evaluate(() => game.pause())
    await frames(page)
    say((await playing(page)) === '-' && !(await page.isVisible('.emote-key')), 'pausing clears the gesture')
  },
  async emotePhone({ page, log }) {
    const { p, press, say, shot, done, finger } = await phone(page, log, 'island', TALL)
    await p.evaluate(watchEmotes)
    await p.tap('.adjust')
    for (const viewport of [{ width: 320, height: 568 }, TALL]) {
      await p.setViewportSize(viewport)
      await frames(p)
      const clipped = await p.evaluate(() =>
        [...document.querySelectorAll('.options .pair label')]
          .filter(label => {
            const input = label.querySelector('input').getBoundingClientRect()
            const box = label.getBoundingClientRect()
            return label.scrollWidth > label.clientWidth + 1 || input.right > box.right - 3 || input.right > innerWidth
          })
          .map(label => label.textContent),
      )
      say(!clipped.length, 'switches fit at ' + viewport.width, clipped)
      await shot('mix-' + viewport.width)
    }
    await p.tap('.menu-pages .shut')
    await p.tap('.go')
    await standing(p)
    await shot('gestures')
    await press('.emote-key')
    await opened(p)
    await wait(280)
    await shot('gestures-tall')
    await press('[data-move=wave]')
    say((await playing(p)) === 'wave', 'tap a wave')
    await p.setViewportSize(WIDE)
    await wait(410)
    await press('.emote-key')
    await opened(p)
    await wait(300)
    await shot('gestures-wide')
    await press('[data-move=dance]')
    say((await playing(p)) === 'dance', 'tap a dance')
    if (soundPresent) {
      await wait(240)
      const audio = await readMusic(p)
      say(audio.count === 1 && !audio.overlap && audio.drift < 0.09, 'touch starts one synced loop', audio)
    }
    await press('.emote-key')
    await wait(260)
    await press('.emote-hub')
    say((await playing(p)) === '-', 'tap stop')
    if (soundPresent) {
      await wait(160)
      say(!(await readMusic(p)).count, 'tap stops the music')
    }
    await press('.emote-key')
    await opened(p)
    await wait(280)
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [390, 844],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height })
      await wait(170)
      const clipped = await p.evaluate(() =>
        [...document.querySelectorAll('.emote-choice')]
          .filter(b => {
            const label = b.nextElementSibling.querySelector('span').getBoundingClientRect()
            return [label.left + 1, label.right - 1].some(
              x => document.elementFromPoint(x, label.top + label.height / 2) !== b,
            )
          })
          .map(b => b.dataset.move),
      )
      say(!clipped.length, 'each label hits its own button at ' + width, clipped)
    }
    await finger.down(7, ...(await finger.at('.emote-hub')))
    await finger.to(7, ...(await finger.at('[data-move=bow]')))
    await finger.up(7)
    await wait(200)
    say((await playing(p)) === 'bow', 'slide to the move and let go')
    await done()
  },
  async emoteFriends({ page, log, shot }) {
    const say = (ok, ...v) => log(ok ? 'ok' : 'WRONG', ...v)
    await page.evaluate(watchEmotes)
    await share(page)
    await page.click('text=Open my island')
    const link = await page.inputValue('.invite input')
    await closePages(page)
    await begin(page)
    await standing(page)
    await choose(page, 3)
    const two = await page.context().newPage()
    await two.goto(link)
    await ready(two)
    await two.evaluate(watchEmotes)
    await begin(two)
    await standing(two)
    await frames(two, 6)
    say((await playing(two)) === 'dance', 'late arrival sees the dance')
    if (soundPresent) say(!(await readMusic(two)).count, 'another player cannot start music here')
    await choose(two, 3)
    await wait(530)
    const both = await Promise.all(
      [page, two].map(p => p.evaluate(() => [...game.sim.emotes.playing].map(([id, p]) => [id, p.move, p.start]))),
    )
    say(
      both[0].length === 2 && JSON.stringify(both[0]) === JSON.stringify(both[1]),
      'the same dancers and start times',
      both,
    )
    await shot('both')
    if (soundPresent) {
      const ducks = await Promise.all([page, two].map(readMusic))
      say(
        ducks.every(s => s.count === 1 && !s.overlap && s.drift < 0.09),
        'one loop each at the shared dance phase',
        ducks,
      )
      await choose(two, 4)
      await wait(390)
      const [host, guest] = await Promise.all([page, two].map(readMusic))
      say(
        host.count === 1 &&
          !guest.count &&
          host.fx.length === 1 &&
          guest.fx.length === 1 &&
          host.fx[0][1] < guest.fx[0][1],
        'friends hear nearby claps more quietly than their own',
        host,
        guest,
      )
      await guestVoices(page, two, log)
      await choose(two, 3)
      await wait(340)
    }
    await two.keyboard.down('w')
    await wait(380)
    await two.keyboard.up('w')
    say((await playing(page, 1)) === '-' && (await playing(two, 1)) === '-', 'a walking guest stops for everyone')
    await wait(400)
    await choose(two, 3)
    await wait(320)
    await two.close()
    await wait(510)
    say(
      (await playing(page, 1)) === '-' && (await playing(page)) === 'dance',
      'leaving only clears the departing player',
    )
  },
  // Real invite, inputs and replicated figures. Only the way the two cameras look is staged.
  async emoteAim({ page, log, shot }) {
    const say = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    await share(page)
    await page.click('text=Open my island')
    const link = await page.inputValue('.invite input')
    await closePages(page)
    await begin(page)
    await standing(page)
    const two = await page.context().newPage()
    await two.goto(link)
    await ready(two)
    await begin(two)
    await standing(two)
    const both = [page, two]
    await Promise.all(
      both.map(p =>
        p.waitForFunction(() => {
          const sim = game.sim,
            other = sim.others.get(1 - game.together.myId)
          return other && other.pos.distanceTo(sim.character.pos) < 5 && other.pos.distanceTo(sim.character.pos) > 1
        }),
      ),
    )
    const look = async p => {
      const angles = await p.evaluate(() => {
        const a = game.sim.character.pos,
          b = game.sim.others.get(1 - game.together.myId).pos
        const d = Math.hypot(a.x - b.x, a.z - b.z),
          yaw = Math.atan2(a.x - b.x, a.z - b.z)
        // The lens is to the right of the figure. Looking straight at a friend is a different heading.
        game.yaw = yaw + Math.asin(0.55 / d)
        game.pitch = Math.atan2(b.y - a.y - 0.35, Math.sqrt(d * d - 0.55 ** 2))
        return { yaw, aim: game.yaw, pitch: game.pitch }
      })
      await frames(p, 5)
      return angles
    }
    const [host, guest] = await Promise.all(both.map(look))
    const check = async (id, move, expected, pitch = 0) => {
      await Promise.all(
        both.map(p =>
          p.waitForFunction(
            ([id, move]) => {
              const play = game.sim.emotes.playing.get(id)
              return play?.move === move && game.sim.time - play.start > 0.46
            },
            [id, move],
            { timeout: 4000 },
          ),
        ),
      )
      const samples = await Promise.all(
        both.map(p =>
          p.evaluate(id => {
            const f = game.together.myId === id ? game.figure : game.people.all.get(id).figure
            const m = f.body.matrixWorld.elements,
              play = game.sim.emotes.playing.get(id)
            return { yaw: play.yaw, pitch: play.pitch, body: Math.atan2(m[8], m[10]), active: f.performance.active }
          }, id),
        ),
      )
      say(
        samples.every(
          s =>
            s.active &&
            Math.cos(s.yaw - expected) > 0.99999 &&
            Math.abs(s.pitch - pitch) < 0.001 &&
            (move === 'dance' || Math.cos(s.body - expected) > 0.9999),
        ),
        move,
        'from',
        id,
        'on both screens',
        samples,
      )
    }
    say(
      Math.abs(host.aim - host.yaw) > 0.1 && Math.abs(guest.aim - guest.yaw) > 0.1,
      'the cameras are offset from the players',
    )
    await Promise.all(both.map(p => choose(p, 1)))
    await Promise.all([check(0, 'wave', host.yaw), check(1, 'wave', guest.yaw)])
    await Promise.all([shot('wave'), photo(two, 'emoteAim-guest')])
    await choose(two, 5)
    await check(1, 'bow', guest.yaw)
    await shot('bow')
    await choose(page, 8)
    await check(0, 'point', host.aim, host.pitch)
    await choose(two, 3)
    await check(1, 'dance', guest.yaw)
    await two.evaluate(() => {
      game.yaw += 1.3
    })
    await frames(two, 5)
    await check(1, 'dance', guest.yaw)
    // Looking away from the friend, the next moves leave the figure as it stands: it never turns its back on
    // company to face a camera only its own player can see.
    await choose(two, 6)
    await check(1, 'laugh', guest.yaw)
    await choose(two, 3)
    await check(1, 'dance', guest.yaw)
    await two.close()
  },
  async emoteHeroes({ page, log, shot }) {
    await travel(page, 'training-ground')
    await begin(page)
    await frames(page, 5)
    await key(page, 'Enter')
    await standing(page)
    await wait(550)
    await key(page, 'Period')
    await opened(page)
    await wait(230)
    await shot('wheel')
    await key(page, '3')
    await wait(440)
    log((await playing(page)) === 'dance' ? 'ok' : 'WRONG', 'hero can dance')
    await shot('dance')
    await page.mouse.click(660, 430)
    await frames(page)
    log((await playing(page)) === '-' ? 'ok' : 'WRONG', 'attack takes precedence')
  },
}

SCENES.emotePhone.startsItself = true
SCENES.emoteHeroes.startsItself = true
