// Forts that are kept from one siege to another: kept in one match, and brought back in the next on another island.
import { open, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

/** A fort with a front, a back and no two sides alike, put up as if by hand. */
const raise = p =>
    p.evaluate(() => {
      const m = game.sim.match,
        me = game.matching.me,
        put = (id, x, y, z, h, color) =>
          m.act(
            { id: me.id, pos: me.at, seat: null },
            {
              do: 'place',
              def: id,
              color,
              pos: [me.at.x + x * 0.35, me.at.y + y * 0.14, me.at.z + z * 0.35],
              quat: [0, Math.sin((h * Math.PI) / 4), 0, Math.cos((h * Math.PI) / 4)],
              group: 0,
              clip: null,
            },
          ).why
      const said = []
      for (let c = 0; c < 4; c++) {
        for (const x of [-4, 0, 4]) for (const z of [-5, 5]) said.push(put('brick-2x4', x, c * 3, z, 0, z < 0 ? 0 : 3))
        for (const z of [-2, 2]) for (const x of [-5, 5]) said.push(put('brick-2x4', x, c * 3, z, 2, 11))
      }
      said.push(put('plate-6x12', 0, 12, -3, 0, 12), put('plate-6x12', 0, 12, 3, 0, 12))
      // A red tower at the front on the right.
      for (let c = 0; c < 8; c++) said.push(put('brick-2x2', 9, c * 3, -9, 0, 0))
      return said.filter(Boolean)
    }),
  /** Where our pieces are, seen from the middle of our plot as if it faced north. */
  seen = p =>
    p.evaluate(() => {
      const me = game.matching.me,
        [s, c] = [Math.sin(-me.facing), Math.cos(-me.facing)]
      return [...game.sim.build.parts.values()]
        .filter(x => x.by === me.id)
        .map(x => {
          const { pos } = game.sim.build.worldPose(x.links[0]),
            [a, y, b] = [pos.x - me.at.x, pos.y - me.at.y, pos.z - me.at.z]
          return `${x.def.id} ${[a * c + b * s, y, b * c - a * s].map(v => (Math.round(v * 100) || 0) / 100)}`
        })
        .sort()
        .join('\n')
    }),
  /** Gives us another island, before the match begins: alone one always has the first. */
  move = (p, n) =>
    p.evaluate(n => {
      const all = game.sim.match.places,
        [a, b] = [all[0], all[n]]
      for (const k of ['id', 'bot', 'name', 'ready']) [a[k], b[k]] = [b[k], a[k]]
    }, n),
  /** Looks at our island from in front of it and above. */
  view = p =>
    p.evaluate(() => {
      const { at, facing } = game.matching.me,
        turn = facing + Math.PI + 0.5
      game.fly = game.eye.clone().set(at.x + Math.sin(turn) * 9, at.y + 7, at.z + Math.cos(turn) * 9)
      game.yaw = turn
      game.pitch = -0.55
    })

export const SCENES = {
  async 'siege-kept'({ page, shot, log }) {
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      isOpen = () => page.isVisible('.kept-forts'),
      toast = () => page.textContent('.toast'),
      begin = async () => {
        await page.waitForFunction(() => !document.querySelector('.go').disabled)
        await page.click('.go')
        await page.waitForSelector('.siege-setup .main:visible')
        await wait(300)
      }
    await open(page, 'siege-isles')
    await begin()
    await page.keyboard.press('Enter')
    await wait(500)
    await page.keyboard.press('p')
    await wait(500)
    await shot('empty')
    check((await page.locator('.kept-forts .empty').count()) === 3, 'P opens three empty places')
    await page.keyboard.press('Shift+Digit2')
    await wait(200)
    check(!(await isOpen()) && /Build something/.test(await toast()), 'a bare plot is not kept', await toast())
    const said = await raise(page)
    check(!said.length, 'the fort is up', said)
    await view(page)
    await wait(600)
    await shot('built')
    const was = await seen(page)
    await page.keyboard.press('p')
    await page.keyboard.press('Shift+Digit2')
    await wait(200)
    check(!(await isOpen()) && /Kept as Fort 2/.test(await toast()), 'Shift and 2 keep it', await toast())
    await page.keyboard.press('p')
    await wait(500)
    await page.keyboard.press('Shift+Digit2')
    await wait(300)
    await shot('replace')
    check(/Replace Fort 2\?/.test(await page.innerText('.kept-forts')), 'replacing one is asked first')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await wait(200)
    check(!(await isOpen()) && (await page.evaluate(() => game.playing)), 'Escape leaves the window, not the match')

    // The page is loaded again, and the next match is on the island across.
    await page.reload()
    await begin()
    await move(page, 2)
    await page.keyboard.press('Enter')
    await wait(500)
    check(await page.evaluate(() => game.matching.me.n === 2), 'we have another island now')
    await page.keyboard.press('p')
    await wait(500)
    await shot('window')
    await page.keyboard.press('2')
    await wait(300)
    check(/Fort 2 is up/.test(await toast()), 'and 2 brings the fort back', await toast())
    check((await seen(page)) === was, 'piece for piece, turned as the island is')
    await view(page)
    await wait(600)
    await shot('back')
    check((await page.evaluate(() => game.sim.match.rules.frogs.filter(Boolean).length)) === 4, 'with its frog')
    await page.keyboard.press('p')
    await wait(400)
    await page.click('.kept-forts li:nth-child(2) .take')
    await wait(200)
    await shot('question')
    check(
      /Take down what stands there\?/.test(await page.innerText('.kept-forts')),
      'what stands is not taken down unasked',
    )
    await page.keyboard.press('Enter')
    await wait(300)
    check((await seen(page)) === was && !(await isOpen()), 'and Enter says yes')
    check(await page.evaluate(() => game.sim.match.phase === 'build' && !game.matching.me.ready), 'but not Ready')
    await page.evaluate(() => {
      game.fly = null
      game.matching.home()
    })
    await wait(600)
    await shot('hints')
    // Building time runs out while the window is open.
    await page.keyboard.press('p')
    await wait(200)
    await page.evaluate(() => (game.sim.match.left = 0.05))
    await wait(600)
    check(!(await isOpen()) && (await page.evaluate(() => game.sim.match.phase === 'play')), 'the battle shuts it')
    check(
      await page.evaluate(() => [...game.sim.build.parts.values()].every(x => x.loose === undefined || x.def.game)),
      'and the fort stands',
    )
  },
  async 'phone-siege-kept'({ page, log }) {
    const { p, press, shot, say, both, sizes, done } = await phone(page, log, 'siege-isles'),
      into = async () => {
        await p.waitForFunction(() => !document.querySelector('.go').disabled)
        await p.tap('.go')
        await p.waitForSelector('.siege-setup .main:visible')
      },
      start = async () => {
        await p.tap('.siege-setup .main')
        await p.waitForFunction(() => game.board.on, null, { timeout: 9000 })
        await wait(600)
      },
      /** Everything in the window is on the screen, and nothing in it runs out of its button. */
      fits = async what => {
        const bad = await p.evaluate(() =>
          [...document.querySelectorAll('.kept-forts, .kept-forts button, .kept-forts strong, .kept-forts .about span')]
            .filter(e => {
              const r = e.getBoundingClientRect(),
                w = (e.closest('li') ?? document.querySelector('.kept-forts')).getBoundingClientRect(),
                all = document.querySelector('.kept-forts').getBoundingClientRect()
              return (
                r.left < 0 ||
                r.top < 0 ||
                r.right > innerWidth ||
                r.bottom > innerHeight ||
                r.right > w.right + 0.5 ||
                r.bottom > all.bottom + 0.5 ||
                (!e.matches('.kept-forts') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth)
              )
            })
            .map(e => e.textContent),
        )
        say(!bad.length, `the window fits: ${what}`, bad)
      },
      ways = async name => {
        for (const [width, height] of [
          [390, 844],
          [320, 568],
          [568, 320],
          [844, 390],
        ]) {
          await p.setViewportSize({ width, height })
          await wait(200)
          await shot(`${name}-${width}`)
          await fits(`${name}, ${width} by ${height}`)
        }
      }
    await into()
    await start()
    await raise(p)
    await wait(400)
    const was = await seen(p)
    await both('forts-board', 'the button beside the others')
    await sizes('forts-board', 'the button beside the others')
    await press('.board .forts')
    await wait(500)
    await press('.kept-forts li:nth-child(1) .quiet')
    await wait(300)
    say(/Kept as Fort 1/.test(await p.textContent('.toast')), 'a tap keeps the fort')
    await p.reload()
    await into()
    await move(p, 1)
    await start()
    await press('.board .forts')
    await wait(500)
    await ways('forts-window')
    await press('.kept-forts li:nth-child(1) .take')
    await wait(400)
    say((await seen(p)) === was, 'and a tap brings it back on another island')
    await both('forts-back', 'the fort is back')
    await press('.board .forts')
    await wait(500)
    await press('.kept-forts li:nth-child(1) .take')
    await wait(200)
    await ways('forts-question')
    await press('.kept-forts .acts .quiet')
    await wait(200)
    await press('.kept-forts .top .quiet')
    await wait(200)
    say(
      await p.evaluate(() => game.board.on && !document.querySelector('.kept-forts:not([hidden])')),
      'Close goes back',
    )
    await done()
  },
}
for (const scene of Object.values(SCENES)) scene.startsItself = true
SCENES['phone-siege-kept'].long = 2
