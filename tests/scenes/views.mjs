// Pictures of the islands, and what a frame costs to draw.
import { ISLANDS } from '../../src/core/island.ts'
import { travel, begin, look, wait } from './help.mjs'
import { workshopCard } from './works-photo.mjs'
import { footballCard } from './football-photo.mjs'
import { battleCard } from './cast.mjs'

export const SCENES = {
  async start({ page, shot, log }) {
    await begin(page)
    await wait(1500)
    await shot('1')
    const t = await page.evaluate(async () => {
      const a = []
      let l = performance.now()
      for (let i = 0; i < 90; i++) {
        await new Promise(requestAnimationFrame)
        const n = performance.now()
        a.push(n - l)
        l = n
      }
      a.sort((x, y) => x - y)
      const i = game.stage.renderer.info.render
      return { median: a[45], p95: a[85], calls: i.calls, triangles: i.triangles, scale: game.stage.scale }
    })
    log(JSON.stringify(t))
  },
  async views({ page, shot }) {
    await begin(page)
    await look(page, [4.2, 4.6, -2.2], 2.35, -0.22)
    await wait(1200)
    await shot('car')
    await look(page, [3.2, 3.0, 6.2], 0.7, 0.1)
    await wait(500)
    await shot('under')
    await look(page, [30, 24, 60], 0.55, -0.22)
    await wait(900)
    await shot('vista')
    await look(page, [-30, 5, 70], 2.9, -0.12)
    await wait(900)
    await shot('lake')
    await look(page, [1.2, 4.1, 6.8], -0.35 + Math.PI, -0.08)
    await wait(600)
    await shot('figure')
  },
  async cost({ page, log }) {
    await begin(page)
    await wait(600)
    log(
      await page.evaluate(() => {
        const r = {}
        game.stage.scene.traverseVisible(o => {
          if (!o.isMesh || !o.geometry.attributes.position) return
          const g = o.geometry,
            n =
              ((g.index ? g.index.count : g.attributes.position.count) / 3) *
              (o.isInstancedMesh
                ? o.count
                : g.instanceCount === undefined || g.instanceCount === Infinity
                  ? 1
                  : g.instanceCount),
            k = `${o.material.name}${o.isInstancedMesh ? '*' : ''}${o.castShadow ? '+shadow' : ''}`
          r[k] = Math.round((r[k] ?? 0) + n)
        })
        return JSON.stringify(r)
      }),
    )
  },
  async stale({ page, shot, log }) {
    await page.click('.go')
    await wait(400)
    const check = async what => {
      await wait(1000)
      const r = await page.evaluate(() => {
        const live = new Set([...game.sim.build.parts.values()].flatMap(p => p.links)),
          drawn = [...game.parts.entries.keys()]
        return { drawn: drawn.length, live: live.size, stale: drawn.filter(l => !live.has(l)).length }
      })
      log(r.stale || r.drawn !== r.live ? 'WRONG' : 'ok', what, JSON.stringify(r))
    }
    await check('start')
    await page.evaluate(() => {
      const b = game.sim.build,
        s = [...b.parts.values()].find(p => p.def.seat)
      b.release(s.links[0])
    })
    await check('dropped')
    await page.evaluate(() => {
      const b = game.sim.build,
        s = [...b.parts.values()].find(p => p.def.seat)
      b.lift(s.links[0], 2)
    })
    await check('back on the jack')
    await shot('lifted')
    await page.evaluate(() => {
      const b = game.sim.build,
        p = [...b.parts.values()].find(p => p.def.id === 'plate-2x4')
      b.remove(p)
      b.undo()
    })
    await check('removed and undone in one frame')
    await page.evaluate(() => {
      const b = game.sim.build
      b.load(JSON.parse(JSON.stringify(b.save())))
    })
    await check('loaded')
  },
  /** The graphics card can take everything back at any moment, as a phone does from a page in the background. The picture must come back as it was. */
  async lostContext({ page, shot, log }) {
    await begin(page)
    await wait(1200)
    // Every picture counts here, and the browser tells of the loss in its own time.
    await page.evaluate(() => (window.watching = true))
    const seen = () =>
      page.evaluate(() => {
        const { stage } = game,
          small = document.createElement('canvas')
        small.width = 64
        small.height = 36
        const to = small.getContext('2d', { willReadFrequently: true })
        stage.render(1 / 60)
        to.drawImage(stage.renderer.domElement, 0, 0, 64, 36)
        return [...to.getImageData(0, 0, 64, 36).data]
      })
    const before = await seen()
    await shot('before')
    await page.evaluate(() => {
      window.lost = game.stage.renderer.getContext().getExtension('WEBGL_lose_context')
      window.lost.loseContext()
    })
    await wait(700)
    await page.evaluate(() => window.lost.restoreContext())
    await wait(1500)
    const after = await seen()
    await shot('after')
    const light = d => d.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) / (d.length * 0.75),
      apart = before.reduce((s, v, i) => s + Math.abs(v - after[i]), 0) / before.length
    log(
      Math.abs(light(after) / light(before) - 1) < 0.06 && apart < 8 ? 'ok' : 'WRONG',
      'the picture is the same after the graphics card took it all back',
      `light ${light(before).toFixed(1)} then ${light(after).toFixed(1)}, ${apart.toFixed(1)} apart`,
    )
  },
  async postcards({ page, log }) {
    const { writeFileSync } = await import('node:fs'),
      save = async (name, quality = 82) =>
        writeFileSync(
          new URL(`../../public/assets/ui/world-${name}.jpg`, import.meta.url),
          await page.screenshot({ type: 'jpeg', quality }),
        ),
      snap = async name => {
        await page.addStyleTag({ content: '#ui { display: none }' })
        await page.setViewportSize({ width: 1120, height: 630 })
        await wait(900)
        await save(name)
      }
    const fly = (...v) =>
      page.evaluate(([x, y, z, tx, ty, tz]) => {
        game.start()
        game.setBuilding(false)
        game.fly = game.eye.clone().set(x, y, z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      }, v)
    // ISLAND=its-id takes only that one.
    const only = process.env.ISLAND,
      wanted = id => !only || only === id
    if (wanted('island')) {
      await page.evaluate(() => game.stage.setQuality('high'))
      await fly(13.23, 7.29, -7.43, 6.62, 4.55, -0.96)
      // This one is also shown wherever somebody shares the link: the builder stands near and looks up at the camera, eyes open.
      const home = await page.evaluate(() => {
        const { figure, sim } = game,
          b = sim.character,
          home = b.pos.toArray(),
          update = figure.update
        b.teleport(game.eye.clone().set(4.4, 2.54, -5.86))
        b.yaw = -1.2
        figure.nextBlink = 9
        figure.update = (body, sim, dt, pitch, ...more) => update.call(figure, body, sim, dt, 0.3, ...more)
        return home
      })
      await snap('island')
      await page.evaluate(at => {
        delete game.figure.update
        game.sim.character.teleport(game.eye.clone().fromArray(at))
        game.sim.character.yaw = Math.atan2(-0.92, -0.39)
      }, home)
      // The project page looks across the same starting yard from behind the builder.
      await page.setViewportSize({ width: 1600, height: 900 })
      await fly(-9.35, 6.4, -6.28, 0, 3.5, 3.4)
      await wait(900)
      writeFileSync(
        new URL('../../docs/pictures/yard.jpg', import.meta.url),
        await page.screenshot({ type: 'jpeg', quality: 91 }),
      )
    }
    if (wanted('desert')) {
      await travel(page, 'desert')
      await page.setViewportSize({ width: 1440, height: 810 })
      await page.evaluate(() => {
        const s = game.sim,
          w = s.worms.list[0]
        let n = 0
        while (w.out < 70 && n++ < 40000) s.worms.step(1 / 120, [], s.character)
        w.s0 = w.s
      })
      const v = await page.evaluate(() => {
        const w = game.sim.worms.list[0],
          h = w.head,
          fx = -Math.sin(w.yaw),
          fz = -Math.cos(w.yaw),
          x = h.x + fx * 34 - fz * 24,
          z = h.z + fz * 34 + fx * 24,
          g = game.sim.terrain.heightAt(x, z)
        return [x, g + 9, z, h.x - fx * 12, h.y + 1, h.z - fz * 12]
      })
      await fly(...v)
      await snap('desert')
    }
    // Any other island: from beside the yard, looking across it. Move the camera here for a better view.
    for (const { id, football, engineering } of ISLANDS.filter(
      i => !['island', 'desert'].includes(i.id) && wanted(i.id),
    )) {
      if (engineering) {
        await workshopCard(page, id)
        continue
      }
      if (football) {
        await footballCard(page, id)
        continue
      }
      if (['four-forts', 'training-ground', 'beacon-keep'].includes(id)) {
        await battleCard(page, id)
        await save(id, 89)
        continue
      }
      await page.evaluate(id => game.travel(id), id).catch(() => {})
      await page.waitForFunction(
        id => window.game?.sim.terrain.island.id === id && !document.querySelector('.go').disabled,
        id,
      )
      // Where there is a match, wait for the bots to have built.
      // A battle is best in the thick of it, from in front of the gate if there is one.
      const gate = await page.evaluate(() => {
        const b = game.sim.battle
        if (!b) return null
        game.start()
        b.start()
        for (const s of b.sites) if (s.kind !== 'gate' && s.kind !== 'beacon') s.level = 2
        b.round = 4
        b.left = 0.01
        for (let i = 0; i < (b.gate ? 10 : 7) * 120; i++) game.sim.step()
        return b.gate?.pos.toArray() ?? []
      })
      if (gate)
        await (gate.length
          ? fly(gate[0] - 20, gate[1] + 8, gate[2] - 33, gate[0] + 5, gate[1] + 7.5, gate[2])
          : fly(-9, 6, 13, 2, 3, -8))
      else if (
        await page.evaluate(() => {
          const m = game.sim.match
          if (m) {
            m.ready(0)
            for (let i = 0; i < 40 * 120; i++) game.sim.step()
          }
          return !!m
        })
      )
        await fly(-13, 8, -39, 14, 0, -8)
      else await fly(-8, 14, 40, 20, 6, -60)
      await snap(id)
    }
    log('ok taken')
  },
}
