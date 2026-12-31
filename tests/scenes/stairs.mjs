// Building stairs, climbing them, and the light on their steps.
import { flicker, wait } from './help.mjs'

export const SCENES = {
  async stairs({ page, shot, log }) {
    await page.click('.go')
    await wait(300)
    await page.keyboard.press('Tab')
    await page.fill('.find input', 'stairs')
    await wait(900)
    await shot('find')
    await page.keyboard.press('Enter')
    await wait(300)
    // A straight flight, a railed one turning a corner on a landing, and a spiral, on the platform.
    const made = await page.evaluate(() => {
      const b = game.sim.build,
        S = 0.35,
        P = 0.14,
        q0 = [...b.parts.values()][0].links[0].quat.clone().identity(),
        V = game.eye.clone(),
        Y = V.clone().set(0, 1, 0),
        y = game.sim.terrain.heightAt(-8, 5),
        spin = a => q0.clone().setFromAxisAngle(Y, a),
        bad = []
      const put = (id, color, x, up, z, a = 0) => {
        const p = b.place(id, color, { pos: V.clone().set(x * S, y + up * P, z * S), quat: spin(a) }, null)
        if (!p) bad.push(id + '@' + up)
        return p
      }
      for (let i = 0; i < 3; i++) put('stairs-4x4', 0, -30, i * 6, 6 + i * 3)
      put('stairs-rail-4x4', 12, -22, 0, 6)
      put('landing-4x4', 15, -22, 6, 9 + 0)
      put('stairs-rail-4x4', 12, -19, 8, 9, Math.PI / 2)
      put('landing-4x4', 15, -16, 14, 9)
      for (let i = 0; i < 9; i++) put('stairs-spiral', i % 2 ? 11 : 7, -11.5, i * 4, 8.5, (-i * Math.PI) / 4)
      return bad
    })
    log(made.length ? 'WRONG not placed ' + made.join() : 'ok all placed')
    const see = (x, y, z, tx, ty, tz) =>
      page.evaluate(
        ([x, y, z, tx, ty, tz]) => {
          const h = game.sim.terrain.heightAt(-8, 5)
          if (game.toolbox.held) game.input.press('Escape')
          game.fly = game.eye.clone().set(x, h + y, z)
          game.yaw = Math.atan2(x - tx, z - tz)
          game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
        },
        [x, y, z, tx, ty, tz],
      )
    await see(-1, 4.2, -5.5, -7.2, 1.3, 3)
    await wait(900)
    await shot('front')
    await see(-13.5, 1.5, 7.5, -8, 1.2, 3)
    await wait(700)
    await shot('back')
    await see(-2.2, 3.6, 0.2, -5.4, 1.6, 3.2)
    await wait(700)
    await shot('close')
    await page.evaluate(() => {
      game.fly = null
      const c = game.sim.character,
        p = c.pos.clone()
      p.x = -30 * 0.35
      p.z = 1
      p.y = game.sim.terrain.heightAt(p.x, p.z) + 0.05
      c.teleport(p)
      game.yaw = Math.PI
      game.pitch = -0.1
    })
    await wait(300)
    await page.keyboard.down('KeyW')
    // By height and not by time: whoever walks on over the top falls off.
    const up = await page
      .waitForFunction(
        () => {
          const y = game.sim.character.pos.y - game.sim.terrain.heightAt(-8, 5)
          return y > 2.05 && +y.toFixed(2)
        },
        null,
        { timeout: 5000 },
      )
      .then(h => h.jsonValue())
      .catch(() => 0)
    await page.keyboard.up('KeyW')
    await shot('walk')
    log(up > 2 ? 'ok' : 'WRONG', 'walked up', up)
  },
  async climb({ page, shot, log }) {
    // Real right clicks, all on the first flight, with the held piece turned the wrong way.
    await page.click('.go')
    await wait(300)
    const take = async q => {
      await page.keyboard.press('Tab')
      await page.fill('.find input', q)
      await wait(150)
      await page.keyboard.press('Enter')
      await wait(200)
    }
    await take('stairs 4x4')
    await page.mouse.move(720, 300)
    await wait(150) // the first move turns the view
    await page.evaluate(() => {
      const b = game.sim.build,
        S = 0.35,
        V = game.eye.clone(),
        y = game.sim.terrain.heightAt(-8, 5)
      window.first = b.place(
        'stairs-4x4',
        0,
        { pos: V.clone().set(-22 * S, y, 6 * S), quat: b.parts.values().next().value.links[0].quat.clone().identity() },
        null,
      )
      const e = V.clone().set(-22 * S + 2.6, y + 2.6, 6 * S - 3),
        d = window.first.links[0].pos.clone().sub(e)
      d.y += 0.3
      game.fly = e
      game.yaw = Math.atan2(-d.x, -d.z)
      game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
    })
    await wait(500)
    const n = () =>
      page.evaluate(() => [
        game.sim.build.parts.size,
        game.builder.aim?.link?.part === window.first,
        Math.max(
          ...[...game.sim.build.parts.values()].filter(p => p.def.category === 'Stairs').map(p => p.links[0].pos.y),
        ).toFixed(2),
      ])
    const right = async what => {
      const a = await n()
      await page.mouse.click(720, 300, { button: 'right' })
      await wait(250)
      const b = await n()
      log(b[0] === a[0] + 1 && b[2] > a[2] ? 'ok' : 'WRONG', what, JSON.stringify([a, b]))
    }
    await page.mouse.wheel(0, 60)
    await wait(100)
    await shot('before')
    await right('continues')
    await right('continues again')
    await take('landing 4x4')
    await right('landing')
    await take('railed stairs 4x4')
    await right('goes on from the landing')
    await wait(400)
    await shot('after')
  },
  flicker: flicker({}),
  'flicker-build': flicker({ hold: 'empty' }),
  'flicker-hold': flicker({ hold: 'piece' }),
  async headon({ page, log }) {
    // The highlight on a step seen exactly square on: rounding there must not give an invalid pixel, which the glow spreads into a black screen.
    // Runs the shader without its guard as well, to show that this would notice.
    await page.setViewportSize({ width: 1300, height: 1058 })
    await page.click('.go')
    await wait(400)
    await page.mouse.move(650, 400)
    await wait(100)
    const [old, now] = await page.evaluate(async () => {
      if (!game.building) game.setBuilding(true)
      const b = game.sim.build,
        st = game.stage,
        V = game.eye.clone(),
        Q = b.parts.values().next().value.links[0].quat.clone(),
        stair = V.clone().set(-8.575, game.sim.terrain.heightAt(-8, 5), 2.1)
      b.place('stairs-7x4', 13, { pos: stair, quat: Q.setFromAxisAngle(V.clone().set(0, 1, 0), Math.PI / 2) }, null)
      st.renderer.setPixelRatio(1.66)
      st.composer.setSize(innerWidth, innerHeight)
      st.render = (
        r => () =>
          r(1 / 50)
      )(st.render.bind(st))
      const mat = game.builder.hover.material,
        fixed = mat.fragmentShader,
        bare = fixed.replace(
          'min(abs(dot(normalize(vN), normalize(vV))), 1.0)',
          'abs(dot(normalize(vN), normalize(vV)))',
        )
      if (bare === fixed) throw new Error('the guard has gone')
      const pass = st.composer.passes[0],
        draw = pass.render.bind(pass)
      let buf,
        n = 0,
        on = false,
        t
      const place = () => {
        const e = stair.clone()
        e.x -= 2.2 + ((n * 0.0371) % 1.5)
        e.y += 0.9 + ((n * 0.0533) % 0.9)
        e.z += ((n * 0.0917) % 0.8) - 0.4
        game.fly = e
        game.yaw = -Math.PI / 2
        game.pitch = -0.2
      }
      pass.render = (r, into, ...a) => {
        draw(r, into, ...a)
        if (!on) return
        const w = into.width,
          h = into.height
        if (buf?.length !== w * h * 4) buf = new Uint16Array(w * h * 4)
        r.readRenderTargetPixels(into, 0, 0, w, h, buf)
        let c = 0
        for (let i = 0; i < buf.length; i++) if ((buf[i] & 0x7c00) === 0x7c00) c++
        t.frames++
        if (c) t.bad++
        n++
        place()
      }
      const run = async (src, most, first) => {
        mat.fragmentShader = src
        mat.needsUpdate = true
        n = 0
        place()
        await new Promise(r => setTimeout(r, 200))
        t = { frames: 0, bad: 0 }
        n = 0
        place()
        on = true
        // A bad pixel is rare, so the unguarded one gets longer, and stops at the first.
        for (const end = performance.now() + most; performance.now() < end && !(first && t.bad);)
          await new Promise(r => setTimeout(r, 100))
        on = false
        return t
      }
      return [await run(bare, 24_000, true), await run(fixed, 12_000, false)]
    })
    log(old.bad ? 'ok' : 'WRONG', 'unguarded shader is caught', JSON.stringify(old))
    log(now.bad ? 'WRONG' : 'ok', 'no invalid pixels', JSON.stringify(now))
  },
}
