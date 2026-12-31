// Nudging, tipping and lining up a piece with the keys, before and after it is placed.
import { frames, wait } from './help.mjs'

export const SCENES = {
  async nudge({ page, shot, log }) {
    await page.click('.go')
    await frames(page, 30)
    const say = (ok, what, s) => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      key = async k => {
        await page.keyboard.press(k)
        await wait(180)
      },
      click = async () => {
        await page.mouse.down()
        await page.mouse.up()
      }
    await page.mouse.move(720, 300)
    await page.evaluate(() => {
      game.sim.character.teleport(game.sim.character.pos.clone().set(-4, 2.6, 8))
      game.yaw = 0
      game.pitch = -0.6
      if (!game.building) game.setBuilding(true)
    })
    await page.keyboard.press('1')
    await wait(500)
    const ghost = () =>
      page.evaluate(() => {
        const s = game.builder.snap
        return (
          s && {
            x: +(s.world.pos.x / 0.35).toFixed(2),
            z: +(s.world.pos.z / 0.35).toFixed(2),
            ok: s.valid,
            why: s.reason,
            n: game.sim.build.parts.size,
          }
        )
      })
    const a = await ghost()
    await key('ArrowRight')
    let s = await ghost()
    say(s.x === a.x + 1 && s.z === a.z, 'ghost right one', [a, s])
    await key('ArrowUp')
    s = await ghost()
    say(s.x === a.x + 1 && s.z === a.z - 1 && s.ok, 'ghost ahead one', s)
    await shot('ghost')
    await click()
    await wait(200)
    s = await ghost()
    say(s.n === a.n + 1, 'placed', s)
    // It is not left red on the piece it has just become.
    const free = await page.evaluate(() => game.builder.snap !== game.builder.pin?.snap)
    say(free, 'and the ghost follows the crosshair again', s)
    for (let i = 0; i < 4; i++) await key('ArrowRight')
    s = await ghost()
    say(s.x === a.x + 5 && s.ok, 'next one lines up beside it', s)
    await click()
    await wait(200)
    const up = () =>
      page.evaluate(() => {
        const s = game.builder.snap,
          v = game.eye.clone().set(0, 1, 0).applyQuaternion(s.world.quat)
        const long = game.eye.clone().set(1, 0, 0).applyQuaternion(s.world.quat)
        return {
          up:
            v
              .toArray()
              .map(n => Math.round(n))
              .join() +
            ' ' +
            (Math.abs(long.y) > 0.9 ? 4 : Math.abs(v.y) > 0.9 ? 1 : 2),
          ok: s.valid,
          why: s.reason,
        }
      })
    await page.evaluate(() => {
      game.yaw = 0.5
    })
    await wait(200)
    for (const [k, want] of [
      ['t', '0,0,1 4'],
      ['t', '0,0,1 2'],
      ['t', '0,1,0 1'],
      ['Shift+ArrowRight', '1,0,0 4'],
      ['Shift+ArrowLeft', '0,1,0 1'],
      ['t', '0,0,1 4'],
    ]) {
      await key(k)
      s = await up()
      say(s.up === want && s.ok, `${k} tips`, s)
    }
    await shot('tipped')
    const m = (await ghost()).n
    await click()
    await wait(200)
    say((await ghost()).n === m + 1, 'places standing up', '')
    await key('z')
    await key('r')
    await page.evaluate(() => {
      game.yaw = 0
    })
    await wait(500)
    const height = () =>
        page.evaluate(() =>
          Math.round((game.builder.snap.world.pos.y - [...game.sim.build.parts.values()].at(-2).links[0].pos.y) / 0.14),
        ),
      h0 = await height()
    await key('Alt+ArrowUp')
    await key('Alt+ArrowUp')
    say((await height()) === h0 + 2, 'Option up raises by plates', [h0, await height()])
    await key('Alt+ArrowDown')
    say((await height()) === h0 + 1, 'Option down lowers', await height())
    // Right click lines up with the first brick, from its top and from its near side.
    const look = (dy, dz) =>
      page.evaluate(
        ([dy, dz]) => {
          const p = [...game.sim.build.parts.values()].at(-2).links[0].pos,
            e = game.eye,
            d = p.clone()
          d.y += dy
          d.z += dz
          d.sub(e)
          game.yaw = Math.atan2(-d.x, -d.z)
          game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
        },
        [dy, dz],
      )
    const right = async () => {
      await page.mouse.down({ button: 'right' })
      await page.mouse.up({ button: 'right' })
      await wait(200)
    }
    const count = (await ghost()).n
    for (const [name, dy, dz, z] of [
      ['top', 0.42, 0, a.z - 1],
      ['side', 0.2, 0.35, a.z + 1],
    ]) {
      await key('q')
      await key('q')
      const before = await page.evaluate(() => game.builder.orientation.heading)
      for (let i = 0; i < 4; i++) {
        await look(dy, dz)
        await wait(150)
      }
      await right()
      s = await ghost()
      say(
        s.x === a.x + 1 &&
          s.z === z &&
          s.ok &&
          s.n === count &&
          before === (await page.evaluate(() => game.builder.orientation.heading)),
        `right click centers on the ${name} without turning (${before})`,
        s,
      )
      await shot(`align-${name}`)
    }
    await click()
    await wait(200)
    say((await ghost()).n === count + 1, 'and a click places it', '')
    await key('z')
    await page.keyboard.press('Escape')
    await wait(200)
    const part = () =>
      page.evaluate(() => {
        const p = [...game.sim.build.parts.values()].at(-2),
          q = p.links[0].pos
        return {
          x: +(q.x / 0.35).toFixed(2),
          z: +(q.z / 0.35).toFixed(2),
          aim: game.builder.aim?.link?.part === p,
          id: p.id,
        }
      })
    await page.evaluate(() => {
      const p = [...game.sim.build.parts.values()].at(-2).links[0].pos,
        e = game.eye,
        d = p
          .clone()
          .setY(p.y + 0.35)
          .sub(e)
      game.yaw = Math.atan2(-d.x, -d.z)
      game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
    })
    await wait(700)
    const b = await part()
    say(b.aim, 'looking at the placed piece', b)
    for (let i = 0; i < 3; i++) await key('ArrowUp')
    s = await part()
    say(s.z === b.z - 3 && s.x === b.x && s.aim, 'placed piece ahead three, still chosen', s)
    await shot('placed')
    await key('z')
    s = await part()
    say(s.z === b.z - 2, 'undo takes back one', s)
    await page.evaluate(() => {
      game.yaw += 0.3
    })
    await wait(200)
    say(!(await page.evaluate(() => game.builder.pin)), 'looking away lets go', '')
  },
}
