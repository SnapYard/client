// In the Silent Vault the keeper opens their gate for a Pip who asked for their help at the bridge. The owner plays on an upright
// phone, and a friend looks on from a page of their own.
import assert from 'node:assert/strict'
import { isReady, picture } from './help.mjs'
import { dock, inside, join, launch } from './lost-heart.mjs'
import { slowRelay } from './together-help.mjs'
import { friendGate as spot } from '../../heart/sim/friend-gate.mjs'

/** Notes from every picture what it shows, so that nothing depends on looking at the right time. */
const watch = room =>
  room.evaluate(spot => {
    const seen = (window.seen = { keeper: 99, down: 0, early: false, hidden: [], small: 1, through: false, out: false })
    const near = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
    const look = () => {
      requestAnimationFrame(look)
      const { state: s, view } = window.lab,
        gate = view.world?.path?.friendGate
      if (!gate?.mesh || s.stage !== 4) return
      seen.down = Math.max(seen.down, -gate.mesh.position.y)
      const pip = s.players.find(p => p.id === 0).pet.p
      if (Math.abs(pip.x - spot.x) < spot.w / 2 && Math.abs(pip.z - spot.z) < 0.5) {
        seen.through = true
        if (seen.down < spot.drop - 0.01) seen.early = true
        if (s.key?.holder === 0) seen.out = true
      }
      const busy = gate.busy(s)
      if (!busy) return
      const on = busy.map(corners => {
        const at = corners.map(v => view.world.deck.localToWorld(v).project(view.camera))
        const xs = at.map(v => ((1 + v.x) * innerWidth) / 2),
          ys = at.map(v => ((1 - v.y) * innerHeight) / 2)
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
      })
      const corners = gate.busy(s)[0]
      const middle = corners.reduce((sum, v) => sum + v.x, 0) / corners.length
      const off = Math.abs(middle - gate.plate.x)
      seen.keeper = Math.min(seen.keeper, off)
      // From the jump on, the keeper and the gate have to be in full view.
      if (off > 0.01) return
      for (const r of on)
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
          seen.hidden.push('outside the picture')
      seen.small = Math.min(seen.small, (on[0].right - on[0].left) / innerWidth)
      for (const id of ['thought', 'response', 'assignment', 'tools', 'joystick', 'network']) {
        const e = document.getElementById(id)
        if (e?.offsetWidth && on.some(r => near(r, e.getBoundingClientRect()))) seen.hidden.push('under ' + id)
      }
    }
    look()
  }, spot)
/** The light where the gate is drawn while it is shut, as the mean of each color. */
async function gateColor(page, room) {
  const clip = await room.evaluate(spot => {
    const { view } = window.lab,
      front = spot.z + spot.d / 2
    const at = (x, y) => {
      const v = view.camera.position.clone().set(x, y, front)
      view.world.deck.localToWorld(v).project(view.camera)
      return [((1 + v.x) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2]
    }
    const [x, y] = at(spot.x - 0.5, spot.y + 0.4),
      [right, bottom] = at(spot.x + 0.5, spot.y - 0.4)
    return { x, y, width: right - x, height: bottom - y }
  }, spot)
  assert.ok(clip.width > 8 && clip.height > 8, 'the gate is on the friend’s screen: ' + JSON.stringify(clip))
  const shot = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async shot => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + shot
    await image.decode()
    const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext(
      '2d',
    )
    c.drawImage(image, 0, 0)
    const { data } = c.getImageData(0, 0, image.width, image.height)
    return [0, 1, 2].map(k => data.reduce((sum, v, i) => sum + (i % 4 === k ? v : 0), 0) / (data.length / 4))
  }, shot)
}

async function heartFriend({ page, log, shot }) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const design = creature({ legs: 4 }),
    identity = { name: 'Pip', seed: 713 },
    story = { lessons: [], events: ['keeper'] }
  const save = { progress: 4, active: design, inStep: true, forms: { 0: design }, identity, story }
  const net = await slowRelay(),
    other = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 1080, height: 680 } })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('http://localhost:5191/')
    await page.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
    await page.reload()
    await isReady(page)
    const link = await launch(page),
      two = await other.newPage()
    await join(two, link, log)
    await dock(page)
    await page.keyboard.press('KeyF')
    const [owner, friend] = await Promise.all([inside(page, 0), inside(two, 1)])
    for (const room of [owner, friend]) {
      await room.waitForFunction(() => window.lab.state.stage === 4 && window.lab.view.world.path.friendGate?.mesh)
      await watch(room)
    }
    const before = await gateColor(two, friend)
    await owner.click('#sendCompanion')
    await owner.waitForFunction(() => window.lab.me.mind.prompt || window.lab.state.friendAsked != null, null, {
      timeout: 25000,
    })
    if (await owner.evaluate(() => window.lab.state.friendAsked == null)) await owner.click('[data-example="friendly"]')
    for (const room of [owner, friend])
      await room.waitForFunction(() => window.seen.down > 0.7, null, { timeout: 15000 })
    await Promise.all([shot('gate'), picture(two, 'heartFriend-visitor')])
    for (const room of [owner, friend])
      await room.waitForFunction(() => window.seen.down > 1.6, null, { timeout: 15000 })
    const after = await gateColor(two, friend),
      change = Math.max(...before.map((v, k) => Math.abs(v - after[k])))
    log('the gate on the friend’s screen', before.map(Math.round), after.map(Math.round))
    assert.ok(change > 6, 'the friend sees the gate go: ' + change)
    for (const room of [owner, friend])
      await room.waitForFunction(() => window.seen.through && window.seen.out, null, { timeout: 30000 })
    const [mine, theirs] = await Promise.all([owner, friend].map(room => room.evaluate(() => window.seen)))
    log('ok', JSON.stringify({ ...mine, hidden: [...new Set(mine.hidden)] }), JSON.stringify(theirs.keeper))
    for (const seen of [mine, theirs]) {
      assert.ok(seen.keeper < 0.01, 'the keeper stands on the plate')
      assert.ok(!seen.early, 'Pip waits until the gate is open')
    }
    assert.deepEqual([...new Set(mine.hidden)], [], 'on a phone nothing lies over the keeper and the gate')
    assert.ok(mine.small > 0.2, 'and the keeper is not small: ' + mine.small)
    await owner.waitForFunction(() => window.lab.state.charged, null, { timeout: 20000 })
  } finally {
    await other.close()
    await net.stop()
  }
}
heartFriend.startsItself = heartFriend.online = true
heartFriend.long = 3
export const SCENES = { heartFriend }
