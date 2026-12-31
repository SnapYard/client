// The islands' own buildings: whole, with a piece off, and coming down.
import { travel, wait } from './help.mjs'

export const SCENES = {
  async buildings({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    const visit = async (kinds, side) => {
      for (const kind of kinds) {
        const n = await page.evaluate(
          ([kind, side]) => {
            const { terrain, character } = game.sim,
              n = terrain.buildings.findIndex(b => b.kind === kind),
              b = terrain.buildings[n],
              a = (b.turn * Math.PI) / 2,
              away = side[kind],
              at = character.pos.clone().set(b.x - Math.sin(a) * away, 0, b.z - Math.cos(a) * away)
            at.y = Math.max(terrain.heightAt(at.x, at.z), b.y) + 0.1
            game.fly = null
            character.teleport(at)
            game.yaw = Math.atan2(at.x - b.x, at.z - b.z)
            game.pitch = 0.1
            game.setBuilding(true)
            const eye = at.clone()
            const w = { hall: 12, tower: 22, dew: 13, gate: 22, shade: 10, lighthouse: 24 }[kind]
            eye.set(b.x - Math.sin(a - 0.5) * w, b.y + w * 0.45, b.z - Math.cos(a - 0.5) * w)
            const [ox, oy] = {
                hall: [0, 3],
                tower: [0, 7],
                dew: [0, 1],
                gate: [4.9, 4],
                shade: [0, 2.7],
                lighthouse: [0, 6.5],
              }[kind],
              d = eye.clone().sub(eye.clone().set(b.x + Math.cos(a) * ox, b.y + oy, b.z - Math.sin(a) * ox))
            game.fly = eye
            game.yaw = Math.atan2(d.x, d.z)
            game.pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z))
            game.view.looked = 1e9
            return n
          },
          [kind, side],
        )
        await wait(500)
        await shot(`${kind}-whole`)
        const aim = await page.evaluate(() => ({
          chip: game.builder.chip,
          hint: document.querySelector('.prompts').textContent,
          parts: game.sim.build.parts.size,
        }))
        say(aim.chip?.building === n && /XRemove/.test(aim.hint), `${kind}: a block is lit up`, aim)
        const took = await page.evaluate(
          () =>
            new Promise(done => {
              const t = performance.now()
              game.input.press('KeyX')
              const act = performance.now() - t
              requestAnimationFrame(() =>
                requestAnimationFrame(() => done([act, performance.now() - t].map(Math.round))),
              )
            }),
        )
        await wait(350)
        const now = await page.evaluate(
          n => ({
            open: game.sim.terrain.opened.has(n),
            parts: game.sim.build.parts.size,
            loose: [...game.sim.build.parts.values()].filter(p => p.loose !== undefined).length,
          }),
          n,
        )
        say(now.open && now.parts > aim.parts + 20, `${kind}: X takes it off; ms`, [now, took])
        await shot(`${kind}-open`)
        await page.keyboard.press('x')
        await wait(200)
        say((await page.evaluate(() => game.sim.build.parts.size)) === now.parts - 1, `${kind}: and the next one`)
      }
    }
    await page.click('.go')
    await wait(300)
    await visit(['lighthouse'], { lighthouse: 8 })
    await travel(page, 'desert')
    await page.click('.go')
    await wait(300)
    await visit(['hall', 'tower', 'dew', 'shade', 'gate'], { hall: 7, tower: 6, dew: 6, shade: 6, gate: 8 })
    const fps = await page.evaluate(
      () =>
        new Promise(done => {
          let n = 0
          const t = performance.now(),
            f = () => (++n < 60 ? requestAnimationFrame(f) : done(Math.round(60000 / (performance.now() - t))))
          f()
        }),
    )
    say(fps > 45, 'frames a second with five in pieces', fps)
    // Under the tower, away with the ground floor.
    await page.evaluate(() => {
      const { build, terrain } = game.sim,
        b = terrain.buildings.find(b => b.kind === 'tower')
      for (const p of [...build.parts.values()])
        if (p.ground && Math.hypot(p.links[0].pos.x - b.x, p.links[0].pos.z - b.z) < 3) build.remove(p)
      game.fly.set(b.x + 18, b.y + 9, b.z + 14)
      game.yaw = Math.atan2(18, 14)
      game.pitch = -0.15
    })
    await wait(1400)
    await shot('falling')
    const kept = await page.evaluate(() => [game.sim.terrain.opened.size, game.sim.build.parts.size, game.save()])
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    say(
      (await page.evaluate(() => game.sim.terrain.opened.size)) === kept[0],
      'still in pieces after a reload; how many, parts, size of the save in kB',
      [...kept, await page.evaluate(() => Math.round(localStorage.getItem('snapyard-3').length / 1024))],
    )
    const razed = await page.evaluate(async () => {
      const { build, terrain } = game.sim,
        b = terrain.buildings.find(b => b.kind === 'hall'),
        n = terrain.buildings.indexOf(b),
        frame = () => new Promise(requestAnimationFrame),
        count = () => [...build.parts.values()].filter(p => p.of === n).length
      document.querySelector('.go').click()
      await new Promise(done => setTimeout(done, 300))
      game.setBuilding(true)
      game.fly = game.sim.character.pos.clone().set(b.x + 9, b.y + 6, b.z + 9)
      game.yaw = Math.atan2(9, 9)
      game.pitch = -Math.atan2(4, 12.7)
      for (let i = 0; i < 20; i++) await frame()
      const before = count(),
        hint = document.querySelector('.prompts').textContent
      game.input.press('KeyX', { shiftKey: true })
      for (let i = 0; i < 20; i++) await frame()
      return { hint, before, after: count(), toast: document.body.textContent.includes('Building removed') }
    })
    say(
      /Shift XRemove building/.test(razed.hint) && razed.before > 100 && !razed.after && razed.toast,
      'Shift X takes it all',
      razed,
    )
    await shot('razed')
    await page.evaluate(() => game.input.press('KeyZ', {}))
    await wait(400)
    await shot('put-back')
    say(
      (await page.evaluate(() => [...game.sim.build.parts.values()].filter(p => p.of !== undefined).length)) > 800,
      'and Z puts it back',
    )
    await page.evaluate(() => game.yard.reset())
    say((await page.evaluate(() => game.sim.terrain.opened.size)) === 0, 'whole again after a reset')
  },
}
