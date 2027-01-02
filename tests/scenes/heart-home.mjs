// A home for a Large companion: it fits, Pip moves in, and stays there while the player goes away and comes back.
import assert from 'node:assert/strict'
import { begin, frames, isReady, wait } from './help.mjs'

/** Where the companion is, what it does, and how far off the player and the bed are. */
const pip = p =>
  p.evaluate(() => {
    const { friend, book } = game.sanctuary.traveler,
      at = friend.position,
      far = o => o && Math.hypot(at.x - o.x, at.z - o.z)
    return {
      shown: !friend.stowed,
      settled: friend.settled,
      doing: friend.status.at,
      bed: book.log.bed,
      fromBed: far(book.log.bed),
      fromMe: far(game.sim.character.pos),
    }
  })
/**
 * The thought above Pip as a player sees it who stands so many meters east of him and looks at him: its words, whether it shows,
 * how plainly, how many meters the eye is from him, and whether he is in the picture at all.
 */
const thoughtFrom = async (p, meters) => {
  await p.evaluate(m => {
    const { sim } = game,
      at = game.sanctuary.traveler.friend.position,
      c = sim.character
    sim.terrain.ensure(at.x + m, at.z, 30)
    c.teleport(c.pos.clone().set(at.x + m, sim.terrain.heightAt(at.x + m, at.z) + 0.05, at.z))
    game.yaw = c.yaw = Math.PI / 2
  }, meters)
  await frames(p, 10)
  await p.evaluate(() => {
    const at = game.sanctuary.traveler.friend.position,
      eye = game.stage.camera.position
    game.pitch = Math.atan2(at.y + 0.8 - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z))
  })
  await frames(p, 10)
  return p.evaluate(() => {
    const t = document.querySelector('.pip-thought'),
      f = game.sanctuary.traveler.friend,
      c = game.stage.camera,
      v = c.position.clone().set(f.position.x, f.position.y + f.height + 0.38, f.position.z),
      eye = v.distanceTo(c.position)
    v.project(c)
    const inView = Math.abs(v.z) < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.75
    return { words: t.textContent, shown: !t.hidden, plain: Number(t.style.opacity), eye, inView }
  })
}
const until = (p, doing) =>
  p.waitForFunction(d => game.sanctuary.traveler.friend.status.at === d, doing, { timeout: 30000 })

async function heartStay({ page: p, log, shot }) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const active = creature({ legs: 4, scale: 2, wing: 5.6 }),
    forms = { 0: creature({ legs: 4 }), 1: creature({ legs: 4, scale: 1, weight: 1, tail: 1 }), 3: active }
  const save = { progress: 5, inStep: true, identity: { name: 'Mochi', seed: 713 }, active, forms }
  await p.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
  const enter = async () => {
    await p.reload()
    await isReady(p)
    await begin(p)
    await p.waitForFunction(() => game.playing && game.sanctuary.traveler.book?.who?.name === 'Mochi')
  }
  await enter()
  const press = name => p.getByRole('button', { name, exact: true }).click({ timeout: 3300 })
  const open = async () => {
    await p.keyboard.press('i')
    await p.waitForSelector('.pip-sheet[open]')
  }
  const close = async () => {
    await p.locator('.pip-sheet').getByRole('button', { name: 'Close', exact: true }).click()
    await p.waitForSelector('.pip-sheet[open]', { state: 'hidden' })
  }
  const line = () => p.locator('.pip-details span').innerText()
  const go = (x, z) =>
    p.evaluate(
      ([x, z]) => {
        const { terrain, character: c } = game.sim
        terrain.ensure(x, z, 30)
        c.teleport(c.pos.clone().set(x, terrain.heightAt(x, z) + 0.05, z))
      },
      [x, z],
    )
  const count = () => p.evaluate(() => game.sim.build.parts.size)

  // A home from before they were built to measure, a row too low.
  await frames(p, 30)
  const before = await count()
  const plot = await p.evaluate(async () => {
    const ask = a =>
      new Promise(done => game.together.do({ do: 'den', style: 'cottage', rows: 4, ...a }, done, () => true))
    const c = game.sim.character,
      sx = Math.round(c.pos.x / 0.35),
      sz = Math.round(c.pos.z / 0.35)
    for (const [x, z, turns] of [
      [0, -16, 0],
      [16, 0, 3],
      [-16, 0, 1],
      [0, 16, 2],
    ]) {
      game.yaw = c.yaw = (turns * Math.PI) / 2
      if (!(await ask({ x: sx + x, z: sz + z, turns }))) return [x, z]
    }
  })
  assert.ok(plot, 'there is room for it near the start')
  await frames(p, 30)
  await open()
  await press('Set home')
  assert.equal(await p.locator('.pip-sheet .pip-issue').innerText(), 'Mochi needs a larger home.')
  await shot('too-small')
  await close()
  await p.evaluate(() => game.together.do({ do: 'undo' }, () => {}))
  await frames(p, 30)
  assert.equal(await count(), before)

  await open()
  // A body that no home can be built for is told so here, and nothing can be built.
  await p.evaluate(() =>
    Object.defineProperty(game.sanctuary.traveler.friend, 'room', {
      value: { height: 3.6, radius: 1 },
      configurable: true,
    }),
  )
  await press('Starter homes')
  assert.equal(await p.locator('.pip-sheet .pip-issue').innerText(), 'Mochi needs a larger home.')
  assert.ok(await p.getByRole('button', { name: 'Build here' }).isDisabled())
  await p.evaluate(() => delete game.sanctuary.traveler.friend.room)
  await close()
  await open()
  await press('Starter homes')
  const pieces = await p.locator('.pip-plans small').allInnerTexts()
  assert.deepEqual(pieces, ['152 pieces', '94 pieces', '86 pieces'])
  await wait(600)
  await shot('picker')
  await press('Build here')
  await p.waitForFunction(() => document.body.innerText.includes('Crown Keep is now home to Mochi.'))
  assert.equal(await count(), before + 152)
  assert.ok((await pip(p)).bed)
  log('ok', 'a Large Pip moved in')

  await open()
  for (const [width, height] of [
    [360, 640],
    [844, 390],
    [1440, 810],
  ]) {
    await p.setViewportSize({ width, height })
    await wait(300)
    const cut = await p.evaluate(() => {
      const { left, right } = document.querySelector('.pip-sheet article').getBoundingClientRect()
      return [...document.querySelectorAll('.pip-bottom button')]
        .filter(b => b.getBoundingClientRect().left < left || b.getBoundingClientRect().right > right)
        .map(b => b.textContent)
    })
    assert.deepEqual(cut, [], `the whole row is in the window at ${width}x${height}`)
    const row = await p.locator('.pip-bottom button').allInnerTexts()
    assert.deepEqual(row, ['Starter homes', 'Stay home', 'Put away'], 'one button for the home, and it keeps him there')
    await shot('offer-' + width)
  }
  await press('Stay home')
  await until(p, 'napping')
  let now = await pip(p)
  assert.ok(now.settled && now.fromBed < 0.6, JSON.stringify(now))
  await open()
  assert.equal(await line(), 'At home · napping')
  await shot('napping')
  await close()

  // His thought is words of one size: it is read beside him and does not hang over a speck far off.
  await p.waitForFunction(() => document.querySelector('.pip-thought').textContent)
  const stood = await p.evaluate(() => game.sim.character.pos.toArray())
  const seen = []
  for (const meters of [9, 20, 38]) {
    const t = await thoughtFrom(p, meters)
    assert.ok(t.words && t.inView, meters + ' m: ' + JSON.stringify(t))
    if (t.eye <= 24) assert.ok(t.shown && t.plain === 1, 'plain beside him: ' + JSON.stringify(t))
    else if (t.eye >= 32) assert.ok(!t.shown, 'gone from far off: ' + JSON.stringify(t))
    else assert.ok(t.shown && t.plain > 0 && t.plain < 1, 'fading between: ' + JSON.stringify(t))
    if (t.eye > 24 && t.eye < 32) await shot('thought-fading')
    seen.push(t.eye)
  }
  assert.ok(seen[0] <= 24 && seen[2] >= 32, 'looked from beside him and from far off: ' + seen.map(Math.round))
  // With him behind the camera there is no thought in the picture: it used to stand mirrored, opposite to where he is.
  await thoughtFrom(p, 9)
  await p.evaluate(() => {
    game.yaw = game.sim.character.yaw = -Math.PI / 2
    game.pitch = 0
  })
  await frames(p, 10)
  const back = await p.evaluate(() => {
    const t = document.querySelector('.pip-thought'),
      f = game.sanctuary.traveler.friend,
      c = game.stage.camera,
      v = c.position.clone().set(f.position.x, f.position.y + f.height + 0.38, f.position.z)
    const behind = v.clone().applyMatrix4(c.matrixWorldInverse).z > 0
    v.project(c)
    return { words: t.textContent, shown: !t.hidden, behind, mirrored: Math.abs(v.x) < 0.86 && Math.abs(v.y) < 0.8 }
  })
  assert.ok(
    back.words && back.behind && back.mirrored,
    'he is behind, and his place mirrored is in the picture: ' + JSON.stringify(back),
  )
  assert.ok(!back.shown, 'no thought opposite to where he is: ' + JSON.stringify(back))
  await p.evaluate(([x, y, z]) => game.sim.character.teleport(game.sim.character.pos.clone().set(x, y, z)), stood)
  await frames(p, 6)
  log('ok', 'the thought fades with the meters and is gone from far off')

  for (const [far, shown] of [
    [32, true],
    [110, false],
  ]) {
    await go(now.bed.x + far, now.bed.z)
    await wait(5000)
    now = await pip(p)
    assert.ok(now.settled, 'still at home')
    assert.equal(now.shown, shown, `${far} m away`)
    await open()
    assert.match(await line(), /^At home · /)
    if (!shown) await shot('from-afar')
    await close()
  }
  await go(now.bed.x + 9, now.bed.z + 9)
  await p.waitForFunction(() => !game.sanctuary.traveler.friend.stowed)
  now = await pip(p)
  assert.ok(now.settled && now.fromBed < 14, JSON.stringify(now))
  await open()
  assert.match(await line(), /^At home · /)
  await shot('back')
  await close()
  log('ok', 'Pip stayed at home while the player was away')

  await p.evaluate(() => game.save())
  await enter()
  await p.waitForFunction(() => !game.sanctuary.traveler.friend.stowed)
  now = await pip(p)
  assert.ok(now.settled && now.fromBed < 14, JSON.stringify(now))
  await go(now.bed.x + 70, now.bed.z)
  await wait(1000)
  assert.equal((await pip(p)).shown, false)
  await open()
  await press('Call over')
  await p.waitForFunction(() => !game.sanctuary.traveler.friend.stowed)
  now = await pip(p)
  assert.ok(!now.settled && now.fromMe < 6, JSON.stringify(now))
  log('ok', 'and came when called, from far away')
}
heartStay.long = 2
export const SCENES = { heartStay }
