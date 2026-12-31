import { RAIDERS } from '../../src/core/heroes.ts'
import { colorIndex } from '../../src/core/catalog.ts'
import { OUTFITS, DESERT_OUTFITS } from '../../src/core/look.ts'
import { travel } from './help.mjs'

// Inspect the real battle rigs and their lower-detail counterparts at repeatable angles.
async function stage(page, island) {
  await travel(page, island)
  await page.click('.go')
  await page.waitForFunction(() => game.playing)
  await page.evaluate(() => {
    const { stage } = game
    stage.renderer.setAnimationLoop(null)
    for (const node of document.body.children) if (node.id !== 'view') node.style.display = 'none'
    stage.scale = 1
    stage.setQuality('high')
    stage.camera.fov = 31
    stage.resize()
  })
}

/** Freeze a frame with the flag in play, a sparring pair or the fifth wave at the gate. */
export async function battleCard(page, id) {
  await page.setViewportSize({ width: 1120, height: 630 })
  await stage(page, id)
  await page.evaluate(() => {
    const { stage, sim, war, figure } = game,
      b = sim.battle,
      camera = stage.camera
    b.phase = b.contest ? 'play' : 'wave'
    b.time = 7.5
    b.foes.length = 0
    const place = (x, z, h = 0) => game.eye.clone().set(x, sim.terrain.heightAt(x, z) + h + 0.015, z)
    const hero = (i, x, z, yaw, speed, wind = 0) => {
      const f = b.heroes[i],
        at = place(x, z)
      f.body.teleport(at)
      f.body.prev.copy(at)
      f.body.grounded = true
      f.pos.copy(at)
      f.body.yaw = f.yaw = yaw
      f.body.vel.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed)
      const blow = f.hero.blows[0]
      if (wind) f.deed = { do: 'swing', n: 0, blow, t: wind * blow.wind, end: blow.end }
    }
    const enemy = (name, x, z, yaw, speed = 0, h = 0) => {
      const at = place(x, z, h)
      b.spawn(name, at)
      const f = b.foes.at(-1)
      f.pos.copy(at)
      f.prev.copy(at)
      f.yaw = yaw
      f.vel.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed)
    }
    const frame = (lens, x, y, z, tx, ty, tz) => {
      camera.fov = lens
      camera.updateProjectionMatrix()
      camera.position.set(x, y, z)
      camera.lookAt(tx, ty, tz)
    }
    if (b.contest) {
      hero(0, 0.91, 30, 0.99, 6.5)
      hero(1, -1.14, 30.55, -0.72, 5.6, 0.71)
      hero(2, 2.91, 33, 0.44, 5.1)
      hero(3, -3.46, 34, -0.22, 6)
      b.contest.by = b.heroes[0]
      frame(36.3, 0, 3.83, 24.3, 0, 4.14, 30)
    } else if (!b.gate) {
      hero(0, 1.9, -9.46, 0.73, 5.35, 1.01)
      hero(1, 0.74, -10, 0.97, 5.83, 0.6)
      hero(2, 10, -5, 1.24, 0)
      hero(3, 3.61, -7.07, 0.71, 0)
      enemy('rider', -1.35, -10, -0.85, 5)
      enemy('bat', -0.77, -5.77, -0.35, 4, 2.86)
      enemy('archer', -2.81, -8.33, -0.2)
      const base = place(0, -10).y
      frame(30.4, 0, base + 1.38, -16.34, 0, base + 1.28, -10)
    } else {
      enemy('giant', 5.46, -52, 0.2, 2.1)
      enemy('bat', 0.42, -54, 0.48, 4, 4.85)
      enemy('bat', -1.76, -50, -0.32, 5, 6.3)
      enemy('brute', -2.49, -55.04, -0.22, 3.5)
      enemy('rider', 0.38, -55.36, -0.85, 5)
      for (let i = 0; i < 16; i++)
        enemy(i % 5 ? 'goblin' : 'archer', -7 + i * 0.65, -45 + Math.sin(i * 13) * 2, 0.16, 4)
      frame(44, -1, 4.97, -64.5, 2, 6.08, -52)
    }
    // They come the last steps to their places, so that their boots are where a walk puts them.
    const marks = b.heroes.map(f => f.body.pos.clone())
    for (let left = b.contest ? 55 : 52; left >= 0; left--) {
      for (const [i, { body, pos }] of b.heroes.entries()) {
        body.pos.copy(marks[i]).addScaledVector(body.vel, -left / 60)
        body.prev.copy(body.pos)
        pos.copy(body.pos)
      }
      figure.update(sim.character, sim, 1 / 60, 0, false, 0)
      war.update(1 / 60, game.effects, camera)
    }
    game.world.update(sim.time, 0, camera)
    stage.render(1 / 60)
  })
}

export async function stageCast(page) {
  await stage(page, 'training-ground')
  await page.evaluate(() => {
    const { stage, sim, war } = game,
      b = sim.battle
    window.pose = ({ cast, wide, angle = 0, height = 0.5, target = 0.45, x = 0, away = false, heroDraw, high = 0 }) => {
      const heroes = !cast,
        z = heroes ? b.heroes[0].pos.z : -10,
        y = sim.terrain.heightAt(x, z) + 0.03
      b.foes.length = 0
      b.time = 2.25
      const ranger = b.heroes.find(f => f.hero.id === 'ranger')
      b.phase = heroDraw ? 'wave' : 'lobby'
      ranger.intent.aim.copy(ranger.pos).add(game.eye.clone().set(0, 1.15 + high, -10))
      ranger.deed = heroDraw ? { do: 'draw', t: heroDraw, end: 1e9 } : null
      for (const [i, [id, at, action]] of (cast || []).entries()) {
        b.spawn(id, game.eye.clone().set(at, y, z))
        const f = b.foes.at(-1)
        f.id = 6 + 2 * i
        f.pos.y = id === 'bat' ? y + 0.88 : y
        f.prev.copy(f.pos)
        f.yaw = -0.1
        if (action === 'down') f.until.floor = b.time + 1
        if (action === 'bare') f.until.bare = b.time + 1
        if (action === 'crack') f.until.crack = b.time + 1
        if (action === 'draw') f.deed = { do: 'draw', t: f.foe.wind * 0.92, end: f.foe.wind }
        if (action === 'wind') f.deed = { do: 'swing', t: f.foe.wind * 0.72, end: f.foe.wind + 0.35 }
      }
      const camera = stage.camera,
        distance = wide * 1.804
      camera.position.set(x + Math.sin(angle) * distance, y + height * wide, z - Math.cos(angle) * distance)
      camera.lookAt(x, y + target * wide, z)
      if (away) camera.position.z -= 100
      for (const f of b.heroes) {
        const g = war.figureOf(f)
        if (g === game.figure) g.update(f.body, sim, 0, 0, false, 0)
      }
      war.update(0, game.effects, camera)
      if (!heroes)
        for (const f of b.heroes) {
          const g = war.figureOf(f)
          g.root.visible = false
          g.rest_()
        }
      if (away) camera.position.z += 100
      stage.render(1 / 60)
    }
  })
}

export const SCENES = {
  async guard({ page, shot }) {
    await stage(page, 'four-forts')
    for (const pose of ['ready', 'block', 'charge', 'rear']) {
      await page.evaluate(pose => {
        const { stage, sim, war, figure } = game,
          b = sim.battle,
          camera = stage.camera
        b.phase = 'play'
        b.time = 6.3
        const z = pose === 'rear' ? 27 : 31,
          y = sim.terrain.heightAt(0, z)
        for (const [i, h] of b.heroes.entries()) {
          const x = (1.5 - i) * 1.52
          const at = game.eye.clone().set(x, sim.terrain.heightAt(x, z) + 0.02, z)
          h.body.teleport(at)
          h.body.prev.copy(at)
          h.body.grounded = true
          h.pos.copy(at)
          h.body.yaw = h.yaw = pose === 'ready' ? -0.31 : 0
          h.raised = b.time - 0.3
          h.until.shield = pose === 'block' ? h.raised + h.hero.shield.time : 0
          h.deed =
            pose === 'charge' ? { do: 'swing', n: 0, blow: h.hero.blows[0], t: 0.16, end: h.hero.blows[0].end } : null
        }
        camera.position.set(0, y + 1.42, z + (pose === 'rear' ? 6.86 : -7.8))
        camera.lookAt(0, y + 1, z)
        for (let frame = 0; frame < 15; frame++) {
          figure.update(sim.character, sim, 1 / 60, 0, false, 0)
          war.update(1 / 60, game.effects, camera)
          // A short move out of the lineup used to catapult the hem over the helmet.
          if (pose === 'ready' || pose === 'block')
            for (const f of b.heroes) {
              const g = war.figureOf(f),
                cloth = g.cape.mesh.children[0].geometry.getAttribute('position')
              const hem = g.root.worldToLocal(game.eye.clone().fromBufferAttribute(cloth, cloth.count - 6))
              if (!Number.isFinite(hem.y) || hem.y > 1.1) throw Error(f.hero.name + ' cape rose above the shoulders')
            }
        }
        stage.render(1 / 60)
      }, pose)
      await shot(pose)
    }
  },
  async trophy({ page, shot }) {
    await page.click('.go')
    await page.waitForFunction(() => game.playing)
    await page.evaluate(yellow => {
      const { stage, sim } = game
      stage.renderer.setAnimationLoop(null)
      for (const node of document.body.children) if (node.id !== 'view') node.style.display = 'none'
      stage.scale = 1
      stage.setQuality('high')
      stage.camera.fov = 32
      stage.resize()
      const pos = game.eye.clone().set(17, sim.terrain.heightAt(17, 0) + 0.015, -3)
      if (
        !sim.build.place(
          'golden-frog',
          yellow,
          { pos, quat: stage.camera.quaternion.clone().identity() },
          null,
          'ground',
          false,
        )
      )
        throw Error('Could not place the trophy')
      window.trophy = xyz => {
        const c = stage.camera
        c.position.fromArray(xyz).add(pos)
        c.lookAt(pos.x, pos.y + 0.6, pos.z)
        game.parts.update(10, c.position)
        game.world.update(sim.time, 0, c)
        stage.render(1 / 60)
      }
    }, colorIndex('Yellow'))
    for (const [view, xyz] of [
      ['front', [1.31, 1.32, -2.86]],
      ['rear', [-1.83, 1.7, 2.36]],
      ['low', [0.1, 0.58, -2.76]],
    ]) {
      await page.evaluate(xyz => window.trophy(xyz), xyz)
      await shot(view)
    }
  },
  async fittings({ page, shot, log }) {
    await stageCast(page)
    const clothes = [...OUTFITS, ...DESERT_OUTFITS, ...RAIDERS]
    for (let i = 0; i < clothes.length; i += 4) {
      const row = clothes.slice(i, i + 4)
      for (const back of [false, true]) {
        await page.evaluate(
          ({ row, back }) => {
            const { sim, war, stage } = game
            const b = sim.battle
            for (const [i, f] of b.heroes.entries()) {
              const g = war.figureOf(f),
                c = f.body
              g.root.visible = !!row[i]
              if (!row[i]) {
                g.rest_()
                continue
              }
              if (!back) {
                g.wear(row[i].look)
                g.over = null
                g.nextBlink = 20
              }
              c.yaw = (back ? Math.PI : 0) - 0.19
              c.vel.set(0, 0, 0)
              for (let frame = 0; frame < 12; frame++) g.update(c, sim, 1 / 30, 0, false, 0, true)
              if (back && g.cape.mesh.visible) {
                const cloth = g.cape.mesh.children[0].geometry.getAttribute('position')
                const bottom = g.root.worldToLocal(g.root.position.clone().fromBufferAttribute(cloth, cloth.count - 1))
                if (bottom.y > 0.86) throw Error(row[i].name + ' has a cape caught over its head')
              }
            }
            const at = b.heroes[0].pos
            stage.camera.position.set(0, at.y + 1.46, at.z - 7.04)
            stage.camera.lookAt(0, at.y + 1.02, at.z)
            stage.render(1 / 60)
          },
          { row, back },
        )
        await shot((back ? 'back-' : 'front-') + i)
      }
      log(row.map(e => e.name).join(', '))
    }
  },
  async cast({ page, shot, log }) {
    await stageCast(page)
    const picture = async (name, options) => {
      await page.evaluate(opt => window.pose(opt), options)
      await shot(name)
    }
    await picture('party', { wide: 4.54, height: 0.36, target: 0.24 })
    await picture('scouts', { wide: 2.45, height: 0.52, target: 0.41, x: 1.7 })
    await picture('sages', { wide: 2.45, height: 0.52, target: 0.41, x: -1.7 })
    await picture('backs', { wide: 4.54, height: 0.43, target: 0.24, angle: Math.PI })
    await picture('ranger', { wide: 2.42, x: -1.12, height: 0.45, target: 0.42, heroDraw: 0.89, angle: -0.9 })
    await picture('ranger-aim', { wide: 2.42, x: -1.12, height: 0.45, target: 0.42, heroDraw: 0.89, angle: 0.135 })
    await picture('ranger-sky', {
      wide: 2.78,
      x: -1.12,
      height: 0.51,
      target: 0.43,
      heroDraw: 0.89,
      angle: -0.79,
      high: 9,
    })
    await picture('after-hit', {
      wide: 3.85,
      cast: [
        ['brute', 1.69, 'down'],
        ['goblin', 0.09, 'down'],
        ['archer', -1.29, 'down'],
      ],
      angle: -0.26,
      height: 1.19,
      target: 0.18,
    })
    const troops = {
      wide: 2.85,
      cast: [
        ['runt', 1.93],
        ['goblin', 0.89],
        ['archer', -0.36],
        ['shaman', -1.82],
      ],
      height: 0.54,
      target: 0.435,
    }
    await picture('troops', troops)
    await picture('distant', { ...troops, away: true })
    await picture('nock', { wide: 1.97, cast: [['archer', 0, 'draw']], angle: -1.34, height: 0.61, target: 0.454 })
    await picture('charge', {
      wide: 3.12,
      cast: [
        ['archer', 1, 'draw'],
        ['shaman', -0.41, 'draw'],
      ],
      angle: 0.25,
      height: 0.52,
      target: 0.453,
    })
    await picture('powder', {
      wide: 3.7,
      cast: [
        ['sapper', 2.17],
        ['rider', 0.54],
        ['bat', -1.59],
      ],
      height: 0.58,
      target: 0.365,
    })
    await picture('fangs', {
      wide: 2.57,
      cast: [
        ['rider', 0.52],
        ['bat', -1.34],
      ],
      height: 0.86,
      target: 0.44,
      angle: -0.65,
    })
    await picture('heavy', {
      wide: 4.49,
      cast: [
        ['brute', 1.5],
        ['ogre', -1.2],
      ],
      height: 0.59,
      target: 0.427,
      angle: 0.22,
    })
    await picture('guard', {
      wide: 2.84,
      cast: [
        ['brute', 1.04],
        ['brute', -1.06, 'bare'],
      ],
      height: 0.5,
      target: 0.41,
      angle: -0.24,
    })
    await picture('wind', {
      wide: 5.36,
      cast: [
        ['brute', 1.87, 'wind'],
        ['ogre', -1.25, 'wind'],
      ],
      height: 0.575,
      target: 0.44,
      angle: -0.12,
    })
    await picture('troll', { wide: 5.39, cast: [['troll', 0]], height: 0.67, target: 0.399, angle: 0.36 })
    await picture('giant', { wide: 10.62, cast: [['giant', 0]], height: 0.412, target: 0.405, angle: -0.33 })
    await picture('split', { wide: 10.62, cast: [['giant', 0, 'crack']], height: 0.412, target: 0.405, angle: -0.33 })
    log('All four heroes and all eleven kinds of foe')
  },
}

SCENES.guard.startsItself = true
SCENES.fittings.startsItself = true
SCENES.cast.startsItself = true
