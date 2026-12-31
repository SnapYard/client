// The Windhover under the roof of the Skyworks, by the keys of somebody who is not careful: Wren lists no key for what is already
// so, whoever stands at the machine is offered it, 2 in the bay leaves her where she stands and says why, and outside on the
// runway 2 takes her up.
import { colorIndex, PART_BY_ID } from '../../src/core/catalog.ts'
import { DESTINATIONS } from '../../src/core/destination.ts'
import { solve } from '../../src/core/puzzles/hoist.ts'
import { makeRig, poseOn } from '../../src/core/puzzles/rig.ts'
import { begin, wait } from './help.mjs'

/** The hall's own 0, 0 in the world, as in skyworks.mjs: x east, y up from the sea, z south, out of the mouth at 2. */
const AT = [469 + 10.5, 0, -357 - 7],
  FLOOR = 5.74,
  SHUTTER = 'great-shutter',
  ROOFED = 'A roof is overhead'

/** Stands the figure somewhere in the hall, looking a way, with the player's own camera behind it. */
const stand = (page, [x, z], yaw, pitch = -0.12) =>
  page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const c = game.sim.character
      game.fly = null
      game.sim.terrain.ensure(x, z, 60)
      c.teleport(c.pos.clone().set(x, y + 0.1, z))
      c.yaw = game.yaw = yaw
      game.pitch = pitch
      game.view.looked = 1e9
    },
    [AT[0] + x, FLOOR, AT[2] + z, yaw, pitch],
  )
/** What the screen says, and where the machine that we sit in is. */
const reads = page =>
  page.evaluate(([ax, , az]) => {
    const m = game.driver.machine,
      seat = m?.seat && game.sim.build.worldPose(m.seat.links[0]).pos,
      text = q => document.querySelector(q)?.innerText.replace(/\s+/g, ' ').trim() ?? ''
    return {
      prompts: text('.prompts'),
      toast: text('.toast:not([hidden])'),
      said: text('dialog.harbor-talk[open]'),
      seat: seat ? [seat.x - ax, seat.y, seat.z - az].map(v => +v.toFixed(2)) : null,
      pieces: m?.parts.size ?? 0,
      lit: m?.balloons.filter(p => p.up).length ?? 0,
      eye: +game.view.distance.toFixed(2),
    }
  }, AT)
const press = async (page, key, ms) => {
  await page.keyboard.press(key)
  await wait(ms)
}

/** Wren's card for somebody who is building already: what her shutter needs, and no key for what is already so. */
async function wren({ page, shot, log }) {
  await page.evaluate(() => game.setBuilding(true))
  await stand(page, [-8.9, -30.4], Math.PI / 2)
  await wait(900)
  await press(page, 'KeyF', 800)
  const offer = (await reads(page)).said
  log(offer && !/Start building/.test(offer) ? 'ok' : 'WRONG', 'Wren offers her shutter to a builder:', offer)
  await press(page, 'KeyF', 2000)
  await press(page, 'KeyF', 800)
  const help = (await reads(page)).said
  await shot('wren')
  log(
    /Enough lift, not too much/.test(help) && !/Start building/.test(help) ? 'ok' : 'WRONG',
    'asked again she says what it needs:',
    help,
  )
  await press(page, 'KeyF', 600)
}

/** Raises the great shutter as a player does: an answer from its own tray on its rail, and its lever. */
async function raise({ page, log }) {
  const rock = DESTINATIONS.find(d => d.id === 'kestrel-rock'),
    spec = rock.puzzles.find(p => p.id === SHUTTER),
    [ax, az] = rock.at,
    rig = makeRig('', spec, ax, az, [], () => 0),
    pieces = (solve(spec).first ?? []).map(({ id, at }) => {
      const { pos, quat } = poseOn(rig, PART_BY_ID.get(id), at)
      return { def: id, color: colorIndex('Red'), pos: pos.toArray(), quat: quat.toArray() }
    }),
    [lx, lz] = [spec.at[0] + spec.lever[0] + ax - AT[0], spec.at[1] + spec.lever[1] + az - AT[2]]
  // Before its rail, and then a stride on the hall's side of its lever.
  await stand(page, [lx - 2.4, lz + 1.2], 0)
  await wait(600)
  const no = await page.evaluate(pieces => {
    const why = []
    for (const piece of pieces) game.together.do({ do: 'place', group: 0, clip: null, ...piece }, w => w && why.push(w))
    return why
  }, pieces)
  await stand(page, [lx, lz + 1], 0)
  await wait(600)
  const pulled = await page.evaluate(key => {
    let why = ''
    game.together.do({ do: 'pull', rig: key }, w => (why = w || ''))
    return why
  }, `kestrel-rock/${SHUTTER}`)
  log(
    pieces.length && !no.length && !pulled ? 'ok' : 'WRONG',
    `an answer of ${pieces.length} pieces on the shutter's rail, and its lever`,
    JSON.stringify([no, pulled]),
  )
  await page.waitForFunction(() => game.sim.terrain.doors.find(d => d.model === 'skyworksShutter').open > 0.999, null, {
    timeout: 60_000,
  })
  // Its lifters let go once it is up.
  await wait(4500)
}

export const SCENES = {
  async skyworksRoof(t) {
    const { page, shot, log } = t
    await begin(page)
    await stand(page, [0, -8], 0)
    await wait(2000)
    await wren(t)
    await raise(t)
    // Beside her turntable, some way from her mark under the shutter.
    await stand(page, [-6, -59], -2.4)
    await page.waitForFunction(() => game.sim.berths.list.some(b => b.ship), null, { timeout: 40_000 })
    await wait(900)
    let now = await reads(page)
    await shot('beside')
    log(/Take the Windhover/.test(now.prompts) ? 'ok' : 'WRONG', 'beside her the keys say:', now.prompts)
    await page.keyboard.press('KeyF')
    await page.waitForFunction(() => game.driver.machine?.seat && game.sim.character.seat, null, { timeout: 15_000 })
    await wait(2500)
    const sat = await reads(page)
    log(sat.pieces === 33 ? 'ok' : 'WRONG', 'in her seat', JSON.stringify(sat))

    await press(page, 'Digit2', 250)
    const said = (await reads(page)).toast
    await shot('refused')
    await wait(4000)
    now = await reads(page)
    const moved = Math.hypot(...now.seat.map((v, i) => v - sat.seat[i]))
    log(said === ROOFED ? 'ok' : 'WRONG', '2 in her bay says:', said || 'nothing')
    log(
      moved < 0.05 && now.pieces === 33 && now.lit === sat.lit && now.eye > 3 ? 'ok' : 'WRONG',
      `after it she has moved ${moved.toFixed(3)} m`,
      JSON.stringify(now),
    )

    // Out of the mouth on her rockets alone.
    await page.keyboard.down('KeyW')
    for (let n = 0; n < 40 && now.seat[2] < 8; n++) {
      await wait(250)
      now = await reads(page)
    }
    await page.keyboard.up('KeyW')
    const out = now
    log(out.seat[2] >= 8 && out.pieces === 33 ? 'ok' : 'WRONG', 'slid out with W', JSON.stringify(out))
    await press(page, 'Digit2', 250)
    const outside = (await reads(page)).toast
    await wait(4000)
    now = await reads(page)
    await shot('climbs')
    log(
      outside !== ROOFED && now.seat[1] - out.seat[1] > 3 && now.pieces === 33 && now.lit > sat.lit ? 'ok' : 'WRONG',
      `2 on the runway takes her up ${(now.seat[1] - out.seat[1]).toFixed(1)} m in four seconds`,
      JSON.stringify(now),
    )
  },
}
