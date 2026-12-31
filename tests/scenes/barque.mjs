// The Sunbarque on open sand beside the temple: how it looks from every side, how you get in, and what its pilot sees.
// BARQUE=looks,court,board,ride,cost,phone picks what is played. Left out, it is the boarding and the ride.
import { readFileSync } from 'node:fs'
import { colorIndex } from '../../src/core/catalog.ts'
import { frames, travel, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

const { finds } = JSON.parse(
    readFileSync(new URL('../../islands/destinations/sunstone-temple.json', import.meta.url), 'utf8'),
  ),
  PIECES = finds
    .find(f => f.id === 'plans')
    .build.pieces.map(([id, color, ...rest]) => [id, colorIndex(color), ...rest]),
  parts = (process.env.BARQUE ?? 'board,ride').split(',')

/** Sets the barge down on level sand near a place, as if somebody had carried its plans there, prow to the north. */
const deliver = (page, near) =>
  page.evaluate(
    ([pieces, near]) => {
      const { sim } = game,
        { terrain, build } = sim,
        STUD = 0.35,
        PLATE = 0.14
      let best = null
      for (let x = near[0] - 60; x <= near[0] + 60; x += 3)
        for (let z = near[1] - 60; z <= near[1] + 60; z += 3) {
          let low = Infinity,
            high = -Infinity
          for (let a = -7; a <= 7; a += 2)
            for (let b = -8; b <= 8; b += 2) {
              const h = terrain.heightAt(x + a, z + b)
              low = Math.min(low, h)
              high = Math.max(high, h)
            }
          if (!best || high - low < best[3]) best = [x, z, high, high - low]
        }
      const [x, z, y] = best
      terrain.ensure(x, z, 60)
      game.fly = null
      sim.character.teleport(sim.character.pos.clone().set(x + 7, y + 1, z))
      const pos = sim.character.pos.clone(),
        quat = game.stage.camera.quaternion.clone()
      let seat = null
      for (const [id, color, sx, py, sz, turn = 0, channel] of pieces) {
        const p = build.place(
          id,
          color,
          {
            pos: pos.clone().set(x + sx * STUD, y + py * PLATE, z + sz * STUD),
            quat: quat.clone().set(0, Math.sin((turn * Math.PI) / 8), 0, Math.cos((turn * Math.PI) / 8)),
          },
          null,
          id === 'jack' ? 'ground' : null,
          false,
        )
        if (!p) return { why: `${id} at ${sx}, ${py}, ${sz}` }
        if (channel) build.setChannel(p, channel)
        if (p.def.seat) seat = p
      }
      build.release(seat.links[0])
      window.seat = seat
      window.barge = () => sim.vehicles.machineOf(seat)
      return { x, y, z, rough: best[3], pieces: [...window.barge().parts].length }
    },
    [PIECES, near],
  )
/** Looks from a place to another, both in the barge's own meters over the ground under it, as in the pictures it was made from. */
async function from(page, eye, at, wide = 58) {
  await page.evaluate(
    ([eye, at, wide]) => {
      const { sim, stage } = game,
        s = sim.build.worldPose(window.seat.links[0]),
        turn = Math.atan2(2 * (s.quat.w * s.quat.y + s.quat.x * s.quat.z), 1 - 2 * (s.quat.y ** 2 + s.quat.x ** 2)),
        ground = window.level ?? sim.terrain.heightAt(s.pos.x, s.pos.z),
        to = ([x, y, z]) => {
          z -= 0.35
          return [
            s.pos.x + x * Math.cos(turn) + z * Math.sin(turn),
            ground + y,
            s.pos.z - x * Math.sin(turn) + z * Math.cos(turn),
          ]
        },
        [x, y, z] = to(eye),
        [tx, ty, tz] = to(at)
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
      // Those pictures say how wide they are, and the game how tall.
      window.fov = (Math.atan(Math.tan((wide * Math.PI) / 360) / stage.camera.aspect) * 360) / Math.PI
      if (!window.lens) {
        const draw = stage.render
        window.lens = true
        stage.render = dt => {
          if (window.fov && Math.abs(stage.camera.fov - window.fov) > 0.01) {
            stage.camera.fov = window.fov
            stage.camera.updateProjectionMatrix()
            stage.csm.updateFrustums()
          }
          draw.call(stage, dt)
        }
      }
    },
    [eye, at, wide],
  )
  await wait(420)
  await frames(page, 3)
}
const own = page =>
  page.evaluate(() => {
    game.fly = null
    window.fov = 0
    game.view.looked = -9
    // From behind, as after a moment's flight.
    const { quat } = game.sim.build.worldPose(window.seat.links[0])
    game.yaw = 2 * Math.atan2(quat.y, quat.w)
    game.pitch = -0.2
  })
const plainly = (page, on = true) =>
  page.evaluate(on => {
    document.querySelector('#plainly')?.remove()
    if (!on) return
    const s = document.createElement('style')
    s.id = 'plainly'
    s.textContent = 'body > :not(#view) { visibility: hidden !important }'
    document.head.append(s)
  }, on)
const state = page =>
  page.evaluate(() => {
    const m = window.barge(),
      { pos } = game.sim.build.worldPose(window.seat.links[0])
    return {
      speed: +m.speed.toFixed(1),
      hovering: m.hovering,
      parts: [...m.parts].length,
      up: +(pos.y - game.sim.terrain.heightAt(pos.x, pos.z)).toFixed(2),
      far: +game.eye.distanceTo(pos).toFixed(2),
    }
  })
const sit = page => page.evaluate(() => game.driver.enter(window.seat))
/** Eye, what it looks at, and how wide the picture is: the camera of each picture made in Blender. */
const DECK = 0.6 + 9 * 0.14,
  VIEWS = {
    'barge-eye': [[9.4, 1.9, -13.4], [0, 3.75, -0.4], 47],
    'barge-side': [[20, 3.4, 0], [0, 4, 0], 42],
    'barge-front': [[12.5, 4.2, -16], [0, 4, -0.2], 39],
    'barge-rear': [[-10.5, 7.4, 15.5], [0, 3.7, 0.4], 45],
    'barge-top': [[0.01, 21.5, 0.25], [0, 1, 0.25], 42],
    'barge-low': [[4.6, 1.1, -9.6], [0, 3.9, -2], 62],
    'close-stern': [[-5.2, DECK + 2.3, 8.4], [-0.2, DECK + 0.1, 3.6], 46],
    'close-pilot': [[0.35, DECK + 1.75, -2.1], [0, DECK + 1, 0.35], 58],
    'close-skirt-bow': [[4.6, 1.7, -7.4], [0.9, 1.15, -3.4], 36],
    'close-side-drive': [[3.6, DECK + 0.9, -4.4], [1.1, DECK + 0.1, -2.2], 44],
    'close-bow': [[2.6, DECK + 2.2, -7.2], [0, DECK + 0.5, -3], 46],
    'close-deck': [[0, DECK + 3.6, 6.6], [0, DECK + 0.1, 2.4], 52],
    'barge-18m': [[11, 6, -16], [0, 3, 0], 40],
    'barge-24m': [[14, 8, -21], [0, 3, 0], 32],
    'barge-34m': [[20, 11, -29], [0, 3, 0], 24],
    'barge-60m-high': [[38, 16, -46], [0, 3.6, 0], 15],
    'barge-60m': [[38, 4, -46], [0, 3, 0], 30],
    'barge-60m-zoom': [[38, 4, -46], [0, 3.6, 0], 15],
  }

async function looks({ page, shot, say }) {
  await sit(page)
  await wait(4000)
  await plainly(page)
  say((await state(page)).hovering, 'it hovers', await state(page))
  for (const [name, [eye, at, wide]] of Object.entries(VIEWS)) {
    await from(page, eye, at, wide)
    await shot(name)
  }
  // Every drive at once: the two at the stern, and those in the rails.
  await from(page, [-6.5, 3.4, 9], [0, 1.9, 2], 60)
  for (const [name, keys] of Object.entries({ astern: ['KeyW'], turning: ['KeyW', 'KeyA'] })) {
    for (const k of keys) await page.keyboard.down(k)
    await wait(500)
    await from(page, [-6.5, 3.4, 9], [0, 1.9, 2], 60)
    await shot(`fire-${name}`)
    for (const k of keys) await page.keyboard.up(k)
    await wait(3500)
  }
  await page.keyboard.down('KeyD')
  await wait(400)
  await from(page, [4.4, 2.9, -5.6], [1.2, 1.9, -1.6], 60)
  await shot('fire-rail')
  await page.keyboard.up('KeyD')
}
/** Hints as the player reads them. */
const hints = page =>
  page.evaluate(() => game.hints?.last ?? document.querySelector('.hints, .keys')?.textContent ?? '')

async function board({ page, shot, say, log }) {
  if (await page.evaluate(() => !!game.driver.machine)) await page.keyboard.press('KeyF')
  await wait(3500)
  await own(page)
  const at = (x, z, up = 0) =>
    page.evaluate(
      ([x, z, up]) => {
        const { sim } = game,
          { pos } = sim.build.worldPose(window.seat.links[0]),
          c = sim.character
        const to = c.pos.clone().set(pos.x + x, 0, pos.z + z)
        to.y = sim.terrain.heightAt(to.x, to.z) + 0.05 + up
        c.teleport(to)
        c.yaw = game.yaw = Math.atan2(x, z || 0.01)
        game.pitch = -0.15
        game.view.looked = 1e9
      },
      [x, z, up],
    )
  for (const [name, x, z, up] of [
    ['left', -2.6, 0],
    ['right', 2.6, 0],
    ['bow', 0.9, -6.4],
    ['bow-side', 2.4, -4.5],
    ['stern', 0.4, 6.4],
    ['stern-side', -2.9, 4],
    ['deck-bow', 0, -2.6, 1.5],
    ['deck-stern', 0, 3, 1.5],
  ]) {
    await at(x, z, up)
    await wait(700)
    const got = await page.evaluate(() => {
      const s = game.driver.nearSeat(),
        c = game.sim.character,
        tip = document.body.innerText.replace(/\s+/g, ' ')
      return {
        offered: s === window.seat,
        text: tip.match(/F (Pilot|Drive)/)?.[1],
        y: +c.pos.y.toFixed(2),
      }
    })
    say(got.offered && got.text, `the seat is offered: ${name}`, got)
    await shot(`board-${name}`)
  }
  // Not from afar.
  await at(6.5, 0)
  await wait(500)
  say(!(await page.evaluate(() => game.driver.nearSeat())), 'not from five meters off')
  // Walking up to it and getting in, by the keys.
  await page.keyboard.down('KeyW')
  for (let i = 0; i < 20 && !(await page.evaluate(() => game.driver.nearSeat())); i++) await wait(250)
  await page.keyboard.up('KeyW')
  await page.keyboard.press('KeyF')
  await wait(500)
  say(await page.evaluate(() => game.driver.machine?.seat === window.seat), 'F takes the helm')
  await wait(2500)
  await shot('board-seated')
  log('note hints', JSON.stringify(await hints(page)))
  await page.keyboard.press('KeyF')
  await wait(1200)
  const out = await page.evaluate(() => ({
    machine: !!game.driver.machine,
    near: game.driver.nearSeat() === window.seat,
  }))
  say(!out.machine && out.near, 'F gets out, and it can be taken again', out)
  // Up the side by the keys alone: a jump over the rail.
  const up = {}
  for (const [name, x, z] of [
    ['amidships', 1.9, 0.4],
    ['by the bow', 1.9, -2.6],
    ['by the stern', -1.9, 1],
  ]) {
    await at(x, z)
    await wait(400)
    await page.evaluate(x => (game.yaw = Math.sign(x) * (Math.PI / 2)), x)
    await page.keyboard.down('KeyW')
    await page.keyboard.down('Space')
    await wait(300)
    await page.keyboard.up('Space')
    await wait(500)
    await page.keyboard.up('KeyW')
    await wait(600)
    up[name] = await page.evaluate(() => {
      const c = game.sim.character
      return +(c.pos.y - game.sim.terrain.heightAt(c.pos.x, c.pos.z)).toFixed(2)
    })
    await shot(`board-jump-${name.split(' ').at(-1)}`)
  }
  log('note how high a jump at the side takes the feet over the sand', JSON.stringify(up))
}
async function ride({ page, shot, say, log }) {
  await sit(page)
  await own(page)
  await wait(4000)
  const told = async name => {
    await frames(page, 2)
    await shot(`ride-${name}`)
    log('note', name, JSON.stringify(await state(page)))
  }
  await told('rest')
  await page.keyboard.down('KeyW')
  await wait(1000)
  await told('away')
  await wait(3500)
  await told('speed')
  await page.keyboard.down('KeyA')
  await wait(900)
  await told('turn')
  await wait(1200)
  await told('turned')
  await page.keyboard.up('KeyA')
  await wait(1500)
  await page.keyboard.up('KeyW')
  await page.keyboard.down('Space')
  await wait(900)
  await told('brake')
  await wait(3000)
  await page.keyboard.up('Space')
  await told('stopped')
  // On over the dunes, and a picture as it noses over the top of one.
  await page.keyboard.down('KeyW')
  let was = 0,
    crest = false
  for (let i = 0; i < 40 && !crest; i++) {
    await wait(250)
    const rise = await page.evaluate(() => window.barge().seat.links[0].group.body.linvel().y)
    crest = was > 2 && rise < 0.6
    was = Math.max(rise, was * 0.8)
  }
  log('note', crest ? 'over a crest' : 'no crest was met')
  await told('crest')
  await page.keyboard.up('KeyW')
  say((await state(page)).parts === PIECES.length - 1, 'it is whole', await state(page))
}
/** What it costs to draw: by turns with the barge there and with it far away, and nothing else changed. */
async function cost({ page, log }) {
  await sit(page)
  await wait(4000)
  await plainly(page)
  await page.evaluate(() => {
    const { sim } = game
    sim.step = () => {}
  })
  for (const name of ['close-stern', 'barge-eye', 'barge-60m-high']) {
    await from(page, ...VIEWS[name])
    const all = { here: [], away: [] }
    for (let turn = 0; turn < 8; turn++) {
      const away = turn % 2 === 1
      const got = await page.evaluate(async away => {
        const { stage } = game,
          gl = stage.renderer.getContext(),
          dot = new Uint8Array(4),
          ms = []
        for (const g of window.barge().groups) {
          const t = g.body.translation()
          if (away !== !!window.gone) g.body.setTranslation({ x: t.x, y: t.y + (away ? 4000 : -4000), z: t.z }, true)
        }
        window.gone = away
        for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
        for (let i = 0; i < 30; i++) {
          const t = performance.now()
          stage.render(1 / 60)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
          ms.push(performance.now() - t)
        }
        ms.sort((a, b) => a - b)
        const { calls, triangles } = stage.renderer.info.render
        return { ms: ms[15], calls, triangles }
      }, away)
      all[away ? 'away' : 'here'].push(got)
    }
    const mid = (k, list) => list.map(o => o[k]).sort((a, b) => a - b)[1]
    for (const [k, list] of Object.entries(all))
      log(
        'note',
        name,
        k,
        JSON.stringify({
          ms: +mid('ms', list).toFixed(2),
          calls: mid('calls', list),
          triangles: mid('triangles', list),
          all: list.map(o => +o.ms.toFixed(1)),
        }),
      )
  }
}
/** Before the temple, with the whole front of it behind. */
async function court({ page, shot, say }) {
  await sit(page)
  await page.evaluate(() => {
    const { sim } = game,
      { pos } = sim.build.worldPose(window.seat.links[0]),
      [x, z] = [116.2, 543],
      ray = new sim.build.rapier.Ray({ x, y: 60, z }, { x: 0, y: -1, z: 0 })
    sim.terrain.ensure(x, z, 60)
    window.level = 60 - sim.physics.castRay(ray, 80, true).timeOfImpact
    const up = window.level - sim.terrain.heightAt(pos.x, pos.z) + 0.8
    for (const { body } of window.barge().groups) {
      const t = body.translation()
      body.setTranslation({ x: t.x + x - pos.x, y: t.y + up, z: t.z + z - pos.z }, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    }
  })
  await wait(4000)
  await plainly(page)
  say((await state(page)).hovering, 'it hovers', await state(page))
  await from(page, [9, 2.6, -13], [-1.5, 5.5, 3], 66)
  await shot('court')
  await from(page, ...VIEWS['barge-eye'])
  await shot('court-eye')
  await from(page, [-6, 3.4, -15], [1, 5.5, 3], 70)
  await shot('court-wide')
}
const PARTS = { looks, court, board, ride, cost }

export async function barqueShow({ page, shot, log }) {
  if (parts.includes('phone')) {
    const { p, finger, press, shot, say, both, done } = await phone(page, log, 'desert')
    await p.tap('.go')
    await wait(400)
    log('note', JSON.stringify(await deliver(p, [60, 520])))
    await p.evaluate(() => {
      const c = game.sim.character
      c.teleport(c.pos.clone().setX(c.pos.x - 4.6))
    })
    await wait(3500)
    await press('.pad.chip.KeyF')
    await wait(3500)
    say(await p.evaluate(() => game.driver.machine?.seat === window.seat), 'a button takes the helm')
    await p.evaluate(() => {
      game.yaw = 0
      game.pitch = -0.3
    })
    await both('barque', 'at the helm')
    await finger.down(1, ...(await finger.at('.pad.main')))
    await wait(2600)
    await shot('barque-away')
    say((await p.evaluate(() => window.barge().speed)) > 15, 'the gas button drives it')
    await finger.up(1)
    log(
      'note pads',
      JSON.stringify(
        await p.evaluate(() =>
          [...document.querySelectorAll('.pads .pad')].filter(e => e.offsetParent).map(e => e.textContent),
        ),
      ),
    )
    await done()
    return
  }
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
  await travel(page, 'desert')
  await page.click('.go')
  await wait(500)
  await page.evaluate(() => game.setBuilding(false))
  const put = await deliver(page, [60, 520])
  log('note delivered', JSON.stringify(put))
  await wait(1500)
  for (const p of parts) await PARTS[p]({ page, shot, say, log })
}

export const SCENES = { barqueShow }
barqueShow.startsItself = true
