import assert from 'node:assert/strict'
import { begin, frames, picture, travel, pace } from './help.mjs'
import { fill, solutions } from './works-views.mjs'

async function inspect(p, log, name) {
  await frames(p, 8)
  const result = await p.evaluate(() => {
    const tiers = [0, 0, 0],
      outfits = new Set(),
      seats = new Set(),
      teams = new Set()
    let batches = 0,
      triangles = 0,
      uploads = 0,
      duplicate = false
    game.stage.scene.traverseVisible(m => {
      const match = /^(?:works|bay)Fan(\d)_(\d+)$/.exec(m.name)
      if (!match) return
      const tier = Number(match[1]),
        details = m.geometry.getAttribute('fan')
      outfits.add(match[2])
      batches++
      triangles += m.count * (m.geometry.index.count / 3)
      tiers[tier] += m.count
      uploads += m.instanceMatrix.version
      const a = m.instanceMatrix.array
      for (let i = 0; i < m.count; i++) {
        teams.add(details.getZ(i))
        const key = a[i * 16 + 12] + ',' + a[i * 16 + 13] + ',' + a[i * 16 + 14]
        if (seats.has(key)) duplicate = true
        seats.add(key)
      }
    })
    return { batches, triangles, uploads, tiers, styles: outfits.size, teams: teams.size, duplicate }
  })
  log(name, JSON.stringify(result))
  assert.equal(result.duplicate, false)
  assert.ok(result.batches > 0 && result.batches <= 30)
  assert.equal(result.teams, 2)
  await picture(p, name)
  return result
}

export async function footballCrowd({ page: p, log }) {
  await travel(p, 'blitz-bay')
  await begin(p)
  await p.addStyleTag({ content: '#ui{display:none!important}' })
  await p.evaluate(() => {
    game.stage.setQuality('high')
    const view = game.stadium.view,
      match = game.sim.football
    match.step = () => {}
    view.tour = false
    Object.assign(match.field, { phase: 'live', offense: 0, carrier: 0, down: 3 })
    // At 40% pixel density the wide shot uses only the middle and far tiers.
    // Check the front row as well so every machine renders a detailed face.
    window.fieldView = [29.95, 3.4, -4.6, 33.4, 3.1, -4.8]
    view.shots.update = c => {
      const [x, y, z, tx, ty, tz] = window.fieldView
      c.position.set(x, y + view.height, z)
      c.lookAt(tx, ty + view.height, tz)
      return null
    }
  })
  const front = await inspect(p, log, 'blitz-front-row')
  assert.ok(front.tiers[0] > 0)
  await p.evaluate(() => {
    window.fieldView = [26.3, 5.2, -5.1, 33.5, 4.64, -6]
  })
  const near = await inspect(p, log, 'tides-and-sparks')
  assert.equal(near.styles, 12)
  assert.ok(near.tiers[0] + near.tiers[1] > 0)
  await p.evaluate(() => {
    Object.assign(game.sim.football.field, { phase: 'dead', carrier: 11, result: 'Pick six', left: 5 })
  })
  await p.waitForFunction(() => game.stadium.view.crowd.fans.reaction.play.value.w > 0.88)
  const won = await inspect(p, log, 'sparks-score')
  assert.equal(await p.evaluate(() => game.stadium.view.crowd.fans.reaction.play.value.z), 1)
  assert.equal(near.uploads, won.uploads, 'a celebration reuses the whole seating plan')
  await p.evaluate(() => {
    window.fieldView = [9, 2, -6, 43.3, 10.23, -6]
  })
  await frames(p, 5)
  await picture(p, 'blitz-ribbon')
  const wrongEnd = await p.evaluate(() => {
    const crowd = game.stadium.view.crowd
    const wins = ['Extra point', 'Two points', 'Onside recovered']
    const stops = [
      'Try failed',
      'Defensive two',
      'Kick secured',
      'Wide left',
      'Wide right',
      'Short',
      'Off the post',
      'Blocked kick',
    ]
    for (const offense of [0, 1])
      for (const result of [...wins, ...stops]) {
        const field = { ...game.sim.football.field, offense, result, carrier: offense * 11 }
        crowd.update(0.6, field, false)
        const play = crowd.fans.reaction.play.value
        if (play.z !== (wins.includes(result) ? offense : 1 - offense) || play.w < 0.72 || crowd.confetti.visible)
          return { offense, result, side: play.z, energy: play.w }
      }
    return null
  })
  assert.equal(wrongEnd, null)
  await p.setViewportSize({ width: 852, height: 393 })
  await p.evaluate(() => {
    game.stage.setQuality('low')
    window.fieldView = [0, 5.2, -29, 0, 2, -1]
    Object.assign(game.sim.football.field, { phase: 'live', carrier: 0, result: null, left: 0 })
  })
  const far = await inspect(p, log, 'stands-from-field')
  assert.equal(far.tiers[0], 0)
  assert.ok(far.tiers[2] > 1500 && far.batches <= 6 && far.triangles < 550000)
  await pace(p, log)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await frames(p, 6)
  const clock = () => p.evaluate(() => game.stadium.view.crowd.fans.reaction.clock.value)
  const when = await clock()
  await frames(p, 8)
  assert.equal(await clock(), when)
}
export async function worksCrowd({ page: p, log }) {
  await travel(p, 'rivet-works')
  await begin(p)
  await p.evaluate(() => {
    game.stage.setQuality('high')
    game.workshop.explore()
    game.fly = game.eye.clone().set(91.3, 5.85, -81.5)
    game.yaw = -Math.PI / 2
    game.pitch = Math.atan2(-0.75, 3.32)
  })
  const near = await inspect(p, log, 'track-spectators')
  assert.ok(near.tiers[0] > 20 && near.styles >= 10)
  await p.evaluate(() => {
    game.fly = null
  })
  await fill(p, { derby: solutions.derby })
  await p.evaluate(() => game.workshop.visit('derby'))
  await p.locator('.rw-pitch .rw-primary').click()
  await p.evaluate(() => {
    const sim = game.sim
    const step = sim.step.bind(sim)
    sim.step = () => {
      const r = sim.engineering.at('derby').run
      if (!r || r.done || !r.stage || r.t - r.detail < 0.45) step()
    }
  })
  await p.locator('.rw-actions .rw-primary').click()
  await p.waitForFunction(() => game.works.fair.crowd.fans.reaction.impact.value.x >= 0.45)
  const wave = await p.evaluate(() => game.works.fair.crowd.fans.reaction.impact.value.toArray())
  assert.ok(wave[0] < 0.47 && wave[1] === 16)
  await picture(p, 'first-wall-celebration')
  const cheer = () => p.evaluate(() => game.works.fair.crowd.fans.reaction.play.value.w)
  assert.equal(await cheer(), 0)
  await p.evaluate(() => {
    const lab = game.sim.engineering
    const r = lab.at('derby').run
    game.workshop.shot.orbit(-160, -54, true)
    for (let n = 0; n < 3600 && !r.done && (!r.time || r.t - r.time < 0.2); n++) lab.step()
  })
  await frames(p, 20)
  assert.equal(await cheer(), 1, 'the crowd celebrates the gate crossing while the cart is still rolling')
  await picture(p, 'finish-line-celebration')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await frames(p, 5)
  assert.ok(await p.evaluate(() => game.works.fair.crowd.fans.reaction.reduced.value))
}
