import assert from 'node:assert/strict'
export const studPoint = async (p, cell, normal) => {
  const match = await p.evaluate(
    ({ cell, normal }) => {
      const { preview: v } = window.lab
      const el = document.getElementById('preview')
      const r = el.getBoundingClientRect(),
        u = v.model.a.u,
        [x, y, z] = cell
      for (const [i, j] of [
        [0, 0],
        [-0.29, 0.12],
        [0.29, -0.12],
        [0, 0.23],
        [0, -0.23],
        [-0.35, -0.36],
        [0.35, 0.36],
      ]) {
        for (const n of normal
          ? [normal]
          : [
              [0, 0, -1],
              [0, 1, 0],
              [1, 0, 0],
              [-1, 0, 0],
              [0, 0, 1],
              [0, -1, 0],
            ]) {
          const a = v.focus
            .clone()
            .set(
              x + 0.5 * n[0] + i * (1 - Math.abs(n[0])),
              y + 0.5 * n[1] + (n[1] ? 0 : j),
              z + 0.5 * n[2] + (n[1] ? j : 0),
            )
            .multiplyScalar(u)
            .project(v.v.camera)
          const px = (a.x + 1) * innerWidth * 0.5,
            py = (1 - a.y) * innerHeight * 0.5
          const hit = v.hit(px, py)
          if (
            px > r.left + 2 &&
            px < r.right - 2 &&
            py > r.top + 2 &&
            py < r.bottom - 2 &&
            hit &&
            hit.cell.x === x &&
            hit.cell.y === y &&
            hit.cell.z === z &&
            (!normal || hit.normal.join() === normal.join())
          )
            return { px, py }
        }
      }
      return null
    },
    { cell, normal },
  )
  if (!match) throw Error('No visible surface ' + cell + ' ' + normal)
  return match
}
export async function put(p, part, cell = [0, 0, 0], normal) {
  const n = await p.evaluate(() => window.lab.jack.design.cells.length)
  await action(p, '[data-part="' + part + '"]')
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const { px, py } = await studPoint(p, cell, normal)
  const page = p.page()
  if (await p.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(px, py)
  else await page.mouse.click(px, py)
  await p
    .waitForFunction(
      want => window.lab.jack.design.cells.length === want && window.lab.link.info.bench.design.cells.length === want,
      n + 1,
    )
    .catch(async e => {
      const text = await p.evaluate(() => [
        window.lab.jack.design.cells.length,
        window.lab.link.info.bench?.ticket,
        document.querySelector('#toolTip')?.innerText,
      ])
      throw Error(part + ' did not settle on both pages ' + text.join(' / ') + ' ' + e.message)
    })
}
export const action = async (p, selector) =>
  (await p.evaluate(() => navigator.maxTouchPoints > 0)) ? p.tap(selector) : p.click(selector)
// Use the same in-world prompts as the player. These fixtures exercise
// the whole course from an empty jack, including the return through the gears.
export async function helpWithHabits(p, goal = 'cleared', capture) {
  const choices = ['curious', 'bold', 'friendly', 'curious', 'focused', 'close']
  const lessons = []
  for (;;) {
    const result = await p.waitForFunction(
      goal => {
        const complete =
          goal === 'holder' ? window.lab.state.key?.holder === window.lab.me.id : !!window.lab.state[goal]
        return (
          complete ||
          (goal === 'waking' && window.lab.state.locks?.phase === 'ready' && 'path') ||
          window.lab.me.mind.reason ||
          (window.lab.me.mind.prompt && 'ask') ||
          (window.lab.me.mind.cross?.phase === 'lesson' && 'miss')
        )
      },
      goal,
      { timeout: 50000 },
    )
    const status = await result.jsonValue()
    if (status === true) return lessons
    if (status === 'path') {
      const q = await p.evaluate(() => window.lab.state.locks)
      if (capture) await capture('fork-' + q.index + '-' + q.miss)
      await action(p, q.miss ? '#pathTwo' : '#pathOne')
      await p.waitForFunction(() => window.lab.state.locks?.phase !== 'ready')
      continue
    }
    if (status === 'miss') {
      await action(p, '#chooseAgain')
      await p.waitForFunction(() => !!window.lab.me.mind.prompt)
    } else if (status !== 'ask') assert.fail('Physical rebuild needed. ' + status)
    assert.ok(lessons.length < 4)
    const q = await p.evaluate(() => window.lab.me.mind.prompt)
    const choice = q.socket ? 'rings' : choices[q.level]
    await p.waitForSelector('#example:not([hidden])')
    if (capture) {
      await p.waitForTimeout(385)
      await capture('ask-' + q.level)
    }
    await action(p, '[data-example="' + choice + '"]')
    await p.waitForFunction(() => !window.lab.me.mind.prompt)
    if (capture) await capture('answer-' + q.level)
    lessons.push(choice)
  }
}

export const clickStud = async (p, cell, normal, hover = false) => {
  await p.waitForTimeout(72)
  const match = await studPoint(p, cell, normal)
  if (hover) return p.page().mouse.move(match.px, match.py)
  if (await p.evaluate(() => navigator.maxTouchPoints > 0)) await p.page().touchscreen.tap(match.px, match.py)
  else await p.page().mouse.click(match.px, match.py)
}
export async function scout(p, legs = 1) {
  if (legs === 1) await put(p, 'mini', [0, 0, 0])
  else {
    if (await p.evaluate(() => Math.abs(window.lab.preview.yaw - Math.PI) < 0.01)) await action(p, '#under')
    await put(p, 'brick', [0, 0, 0], [1, 0, 0])
    await put(p, 'mini', [1, 0, 0])
    await action(p, '#under')
    await put(p, 'brick', [0, 0, 0], [-1, 0, 0])
    await put(p, 'mini', [-1, 0, 0])
  }
  await put(p, 'eye', [0, 0, 0], [0, 1, 0])
  await put(p, 'jaw', [0, 0, 0])
}
export const progress = async p =>
  p.evaluate(() => ({
    s: window.lab.state.stage,
    t: window.lab.state.t.toFixed(1),
    mode: window.lab.me.mind.mode,
    why: window.lab.me.mind.reason,
    done: window.lab.state.cleared,
    z: window.lab.me.pet.p.z.toFixed(1),
    fps: window.lab.fps,
    p: window.lab.book.progress,
  }))
export const waitGate = async (p, seconds = 61) => {
  await p.waitForFunction(() => window.lab.state.cleared || !!window.lab.me.mind.reason, null, {
    timeout: seconds * 1000,
  })
  const result = await progress(p)
  assert.ok(result.done, JSON.stringify(result))
  return result
}

/** The turtle rests behind the mountain of a finished adventure, to be seen and to stand on. */
export async function turtle(page) {
  await page.waitForFunction(() => game.sanctuary.traveler.listener.root.visible)
  await page.waitForFunction(() => {
    const { sim } = game,
      [x, z] = sim.terrain.island.sanctuary.at,
      down = new sim.build.rapier.Ray({ x: x + 93, y: 60, z }, { x: 0, y: -1, z: 0 })
    return !!sim.physics.castRay(down, 58, true)
  })
}

/** The pedestal of the Heart in the room as this one sees it, once it is up. */
export async function stand(room) {
  await room.waitForFunction(() => {
    const it = window.lab.view.pedestals.all.get(0)
    return it?.out === 1 && !it.fresh && it.stand.ready
  })
  return room.evaluate(() => {
    const it = window.lab.view.pedestals.all.get(0),
      { group } = window.lab.view.characters.get(0)
    return {
      times: it.times,
      shown: group.scale.x,
      at: [...it.stand.group.position.toArray(), ...group.position.toArray()].map(v => +v.toFixed(3)),
    }
  })
}
export async function sameStand(owner, friend, what) {
  const [mine, theirs] = await Promise.all([stand(owner), stand(friend)])
  assert.ok(mine.times > 1.4, `${what} is shown large`)
  assert.deepEqual(theirs, mine, `${what} on its pedestal is the same for a friend`)
}
