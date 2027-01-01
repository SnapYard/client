// The Heart stands in the room on the very pedestal that it stands on in Build, only larger, so that nobody overlooks it. The pedestal
// goes into the floor once Pip can stand, and Pip comes to its own size.
import assert from 'node:assert/strict'
import { begin, frames, wait } from './help.mjs'
import { dock, inside } from './lost-heart.mjs'
import { scout } from './heart-studs.mjs'
import { phone, TALL } from './phone-help.mjs'
import { showing } from '../../heart/sim/pedestal.mjs'
import { anatomy } from '../../heart/sim/parts.mjs'

/** All that a pedestal is made of: its measures, where each piece of it is, its colors, its model and its materials. */
const pedestals = room =>
  room.evaluate(() => {
    const { view, preview, state, cam } = window.lab
    // Behind the workbench the room is not drawn.
    if (preview) for (let i = 0; i < 12; i++) view.draw(state, cam, 0.08)
    const read = ({ group, platform, stand, shadows, art }, times = 1) => {
      const pieces = b => [
        b.mesh.count,
        [...b.mesh.instanceMatrix.array.slice(0, b.mesh.count * 16)],
        [...(b.mesh.instanceColor?.array.slice(0, b.mesh.count * 3) ?? [])],
        b.mesh.material.type,
        b.mesh.geometry.type,
      ]
      const model = []
      art.set.root.traverse(o => {
        if (o.isMesh) model.push([o.name, o.geometry.attributes.position.count, o.material.fragmentShader?.length])
      })
      return {
        scale: group.scale.toArray().map(v => +(v / times).toFixed(9)),
        plate: [platform.position.toArray(), platform.scale.toArray()],
        spindle: pieces(stand),
        shade: pieces(shadows),
        model,
      }
    }
    const it = view.pedestals.all.get(0),
      { stand } = it,
      p = window.lab.me.pet.p,
      body = view.characters.get(0).group
    stand.group.updateWorldMatrix(true, true)
    let foot = Infinity
    stand.art.set.root.traverse(o => {
      if (!o.isMesh) return
      o.geometry.computeBoundingBox()
      foot = Math.min(foot, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).min.y)
    })
    return {
      room: read(stand, it.times),
      times: it.times,
      shown: body.scale.toArray(),
      design: it.design,
      bench: preview && read(preview.dais),
      out: it.out,
      foot,
      radius: it.size.radius * it.times,
      off: Math.hypot(stand.group.position.x - p.x, stand.group.position.z - p.z),
      over: body.position.distanceTo(stand.group.position),
    }
  })
const risen = room =>
  room.waitForFunction(() => window.lab.view.pedestals?.all.get(0)?.out === 1, null, { timeout: 12000 })
async function same(room, what) {
  await room.waitForFunction(() => window.lab.preview?.dais?.art.set && window.lab.me.pet.sleep)
  const { room: here, bench, foot, off, over, times, shown, design } = await pedestals(room)
  assert.ok(here.model.length && here.model[0][1] > 1000, 'the model is there')
  assert.deepEqual(here, bench, `${what}: the same in the room as on the workbench`)
  assert.ok(Math.abs(foot) < 0.004, `its foot is on the floor: ${foot}`)
  assert.ok(off < 1e-3 && over < 1e-3, 'and it is under the Heart, which sits on it')
  assert.equal(times, showing(anatomy(design), design), `${what}: as much larger as it should be`)
  assert.deepEqual(shown, [times, times, times], 'and the body by as much')
}

/** How many pixels of the screen the rim of it takes, side to side, and whether it leaves the key's label and the player in sight. */
const seen = room =>
  room.evaluate(() => {
    const { view, me } = window.lab,
      it = view.pedestals.all.get(0),
      { x, y, z } = it.stand.group.position,
      base = it.size.base * it.times,
      reach = it.size.radius * it.times,
      px = (x, y, z) => {
        const v = view.camera.position.clone().set(x, y, z)
        view.world.deck.localToWorld(v).project(view.camera)
        return [((v.x + 1) / 2) * view.w, ((1 - v.y) / 2) * view.h]
      },
      top = y - it.size.rise * it.times + base,
      rim = Array.from({ length: 48 }, (_, i) => (i * Math.PI) / 24).map(a =>
        px(x + Math.sin(a) * reach, top, z + Math.cos(a) * reach),
      ),
      left = Math.min(...rim.map(p => p[0])),
      right = Math.max(...rim.map(p => p[0])),
      upper = px(x, y + 0.56 * 0.135 * it.times, z)[1],
      under = Math.max(...rim.map(p => p[1])),
      w = me.walker.p,
      player = px(w.x, w.y + 1, w.z)[0],
      over = [...document.querySelectorAll('button, #assignment, .marker, [id*=marker]')].filter(e => {
        const r = e.getBoundingClientRect()
        return e.checkVisibility() && r.width && r.left < right && r.right > left && r.top < under && r.bottom > upper
      })
    return {
      wide: Math.round(right - left),
      inside: left > 0 && right < view.w && upper > 0 && under < view.h,
      clear: player < left || player > right,
      over: over.map(e => e.id || e.className || e.tagName),
    }
  })
async function inSight(room, log, what, least) {
  const s = await seen(room)
  log('ok', what, JSON.stringify(s))
  assert.ok(s.wide >= least, `${what}: ${s.wide} pixels wide`)
  assert.ok(s.inside && s.clear, `${what}: in the picture, and not behind the player`)
  assert.deepEqual(s.over, [], `${what}: nothing to press lies over it`)
}
async function heartPedestal({ page, log, shot }) {
  await begin(page)
  await page.waitForFunction(() => game.playing)
  await dock(page)
  await page.keyboard.press('f')
  const room = await inside(page, 0)
  await risen(room)
  await frames(page, 6)
  await shot('room')
  await inSight(room, log, 'on a wide screen', 60)
  // Walking straight at it, one is stopped.
  const before = await pedestals(room)
  await page.keyboard.down('w')
  await page.keyboard.down('d')
  const gaps = []
  for (let i = 0; i < 20; i++) {
    await wait(80)
    gaps.push(
      await room.evaluate(() => Math.hypot(...['x', 'z'].map(k => window.lab.me.walker.p[k] - window.lab.me.pet.p[k]))),
    )
  }
  await page.keyboard.up('w')
  await page.keyboard.up('d')
  const near = Math.min(...gaps)
  assert.ok(near < 1.8 && near > before.radius + 0.3, `nobody walks into it: ${near} m from its middle`)
  await room.click('#jack')
  await same(room, 'the bare Heart')
  await shot('build')
  log('ok', 'the bare Heart is on the same pedestal in both')
  await scout(room, 2)
  // Every picture of the room from the moment that Build closes.
  await room.evaluate(() => {
    const { view } = window.lab,
      draw = view.draw.bind(view)
    window.steps = []
    view.draw = (s, c, delta) => {
      draw(s, c, delta)
      const it = view.pedestals.all.get(0),
        { group } = view.characters.get(0)
      window.steps.push({ times: group.scale.x, full: it.times, y: group.position.y, delta })
    }
  })
  await room.click('#fit')
  await room.waitForFunction(() => window.lab.view.pedestals.all.get(0).out === 0, null, { timeout: 5000 })
  const stands = await room.evaluate(() => {
    const { view, me } = window.lab,
      it = view.pedestals.all.get(0)
    return {
      seen: it.stand.group.visible,
      times: view.characters.get(0).group.scale.x,
      lift: view.characters.get(0).group.position.y - me.pet.p.y,
      y: me.pet.p.y,
    }
  })
  const steps = await room.evaluate(() => window.steps)
  assert.ok(steps[0].times > 0.9 * steps[0].full && steps[0].full > 1.4, `still large at first: ${steps[0].times}`)
  for (const [i, now] of steps.entries()) {
    const last = steps[i - 1] ?? now
    assert.ok(now.times <= last.times && last.times - now.times < 2 * now.delta + 0.01, 'smaller bit by bit')
    assert.ok(Math.abs(now.y - last.y) < 2 * now.delta + 0.01, `and down without a jump: ${last.y} to ${now.y}`)
  }
  log('ok', 'Pip steps down in', steps.filter(s => s.times > 1).length, 'pictures')
  assert.equal(stands.seen, false)
  assert.equal(stands.times, 1, 'Pip has its own size')
  assert.ok(Math.abs(stands.lift) < 0.02 && stands.y < 0.4, `Pip stands on the floor: ${JSON.stringify(stands)}`)
  await shot('awake')
  await room.click('#jack')
  await same(room, 'a body with legs')
  await room.click('#cancel')
  await room.waitForFunction(() => window.lab.view.pedestals.all.get(0).out === 0, null, { timeout: 5000 })
  log('ok', 'a body with legs is on it only while it is on the workbench')

  const { p, shot: small, done } = await phone(page, log, 'island', TALL)
  await p.tap('.go')
  await p.waitForFunction(() => game.playing)
  await dock(p)
  await p.keyboard.press('f')
  const pocket = await inside(p, 0)
  await risen(pocket)
  await frames(p, 6)
  await small('room')
  await inSight(pocket, log, 'on a phone held upright', 50)
  await done()
}
heartPedestal.long = 2
export const SCENES = { heartPedestal }
