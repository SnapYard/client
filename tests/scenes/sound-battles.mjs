// What is heard in a battle: in the four forts, the arena and the castle.
import { existsSync } from 'node:fs'
import { ARENA_CUTS } from '../../src/audio/arena-cuts.ts'
import { travel, wait } from './help.mjs'

export const SCENES = {
  async fortSound({ page, log }) {
    // Watch Web Audio at the point of playback. The same checks work without the private recordings.
    await page.addInitScript(() => {
      window.fx = []
      for (const kind of [AudioBufferSourceNode, OscillatorNode]) {
        const start = kind.prototype.start
        kind.prototype.start = function (...args) {
          if (!this.loop) fx.push(this.buffer ? Number(this.buffer.duration.toFixed(3)) : 'tone')
          return start.apply(this, args)
        }
      }
    })
    await travel(page, 'four-forts')
    await page.click('.go')
    await page.waitForFunction(() => game.playing)
    await wait(550)
    const result = await page.evaluate(() => {
      const { sim, stage, news, fighting } = game
      stage.renderer.setAnimationLoop(null)
      const b = sim.battle,
        me = fighting.me,
        other = b.heroes.find(f => f !== me)
      const send = (...events) => {
        fx.length = 0
        game.clock += 0.5
        b.news.push(...events)
        news.update(0)
        return fx.slice()
      }
      b.news.length = 0
      other.pos.copy(me.pos)
      other.pos.x += 75
      const shields = { type: 'skill', skill: 'shield', who: other, at: other.pos }
      const afar = send(shields, { ...shields, skill: 'grapple' }, { type: 'fall', who: other })
      other.pos.x = me.pos.x + 4
      const close = send(shields)
      const meHit = { type: 'hit', who: me, by: other, amount: 0, at: me.pos, how: 'parried' }
      const parry = send(meHit, meHit, meHit)
      const flag = send({ type: 'flag', what: 'taken', who: other, at: me.pos })
      return { afar, close, parry, flag }
    })
    const check = (yes, what) => log(yes ? 'ok' : 'WRONG', what, JSON.stringify(result))
    check(!result.afar.length, 'distant abilities and falls are quiet')
    check(result.close.length === 1, 'nearby shield')
    check(result.parry.length === 2, 'one parry for a pileup of simultaneous blocks')
    check(result.flag.length === 2 && !Object.values(result).flat().includes('tone'), 'foley without alarms')
  },
  async arenaSound({ page, log }) {
    if (!existsSync(new URL('../../public/assets/sounds/arena.mp3', import.meta.url)))
      return log('SKIPPED: needs the recordings, which npm run audio fetches')
    await page.addInitScript(() => {
      window.fx = []
      window.places = []
      for (const kind of [AudioBufferSourceNode, OscillatorNode]) {
        const start = kind.prototype.start
        kind.prototype.start = function (...args) {
          const from = this.buffer?.duration > 40 ? `at ${(args[1] ?? 0).toFixed(2)}` : 'made up'
          if (this.loop) window.places.push(this.buffer.duration)
          else fx.push(from)
          return start.apply(this, args)
        }
      }
    })
    await travel(page, 'training-ground')
    await page.click('.go')
    await page.waitForFunction(() => game.playing)
    await page.waitForFunction(() => window.places.filter(d => d > 18 && d < 20).length === 2)
    await wait(1500)
    await page.keyboard.press('Enter')
    await wait(400)
    const heard = await page.evaluate(async () => {
      const { sim, stage, news, fighting } = game
      stage.renderer.setAnimationLoop(null)
      const b = sim.battle,
        me = fighting.me,
        out = {}
      const send = async (name, ...events) => {
        await new Promise(r => setTimeout(r, 120)) // or there are too many at once
        fx.length = 0
        game.clock += 0.5
        b.news.push(...events)
        news.update(0)
        out[name] = fx.slice()
      }
      b.news.length = 0
      await send('nothing')
      const at = me.pos.clone(),
        foe = id => {
          const f = b.spawn(id, at.clone())
          b.news.length = 0
          return f
        },
        goblin = foe('goblin'),
        giant = foe('giant'),
        shaman = foe('shaman')
      for (const h of b.heroes) {
        h.pos.copy(at)
        await send(`swing ${h.hero.id}`, { type: 'swing', who: h })
        await send(`shoot ${h.hero.id}`, { type: 'shoot', who: h })
        for (const s of h.hero.skills) await send(s.id, { type: 'skill', who: h, skill: s.id, at })
      }
      await send('shield', { type: 'skill', who: me, skill: 'shield', at })
      await send('giant swings', { type: 'swing', who: giant })
      await send('dart', { type: 'shoot', who: goblin })
      await send('hex', { type: 'shoot', who: shaman })
      await send('draw', { type: 'draw', who: me })
      await send('dodge', { type: 'dodge', who: me })
      for (const how of ['hit', 'critical', 'blocked', 'warded', 'stone', 'broke', 'parried'])
        await send(how, { type: 'hit', who: goblin, by: me, at, amount: 20, how })
      await send('heavy', { type: 'hit', who: goblin, by: me, at, amount: 76, how: 'hit' })
      await send('hurt', { type: 'hit', who: me, by: goblin, at, amount: 20, how: 'hit' })
      await send('parried it', { type: 'hit', who: me, by: goblin, at, amount: 0, how: 'parried' })
      await send('crack', { type: 'crack', who: giant })
      await send('goblin falls', { type: 'fall', who: goblin })
      await send('giant falls', { type: 'fall', who: giant })
      await send('hero falls', { type: 'fall', who: b.heroes.find(h => h !== me) })
      await send('rise', { type: 'rise', who: me })
      await send('slam', { type: 'boom', at, r: 4.9 })
      await send('bomb', { type: 'boom', at, r: 5.2 })
      for (const phase of ['wave', 'rest', 'won', 'lost']) {
        b.phase = phase
        b.round = 1
        await send(phase, { type: 'phase' })
      }
      const gate = b.entrances.gates[0]
      gate.set(0, false)
      await send('gates shut')
      gate.set(0.1, true)
      await send('gate')
      return out
    })
    const { nothing, 'gates shut': shut, ...rest } = heard,
      bad = Object.entries(rest).filter(([, x]) => !x.length || x.includes('made up'))
    log(!nothing.length && !shut.length ? 'ok' : 'WRONG', 'quiet when nothing happens')
    log(bad.length ? 'WRONG' : 'ok', `${Object.keys(rest).length} events are all recordings`, JSON.stringify(bad))
    // And a real fight, with real keys.
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    await page.click('.go')
    await page.waitForFunction(() => game.playing)
    await wait(1500)
    await page.keyboard.press('Enter')
    await wait(500)
    await page.evaluate(() => {
      fx.length = 0
      game.sim.battle.left = 0.1
    })
    await page.keyboard.down('KeyW')
    await wait(2000)
    await page.keyboard.up('KeyW')
    await page.mouse.down()
    for (const key of ['Space', 'KeyQ', 'KeyE', 'KeyR', 'ShiftLeft', 'Tab']) {
      await page.keyboard.press(key)
      await wait(1000)
    }
    await page.mouse.up()
    await wait(6000)
    const fight = await page.evaluate(() => fx)
    log(
      fight.length > 40 && !fight.includes('made up') ? 'ok' : 'WRONG',
      'a real fight is made of recordings',
      fight.length,
      new Set(fight).size,
      fight.filter(x => x === 'made up').length,
    )
  },
  /** What only a castle has: each must play the recording made for it, and nothing made up on the spot. */
  async castleSound({ page, log }) {
    if (!existsSync(new URL('../../public/assets/sounds/arena.mp3', import.meta.url)))
      return log('SKIPPED: needs the recordings, which npm run audio fetches')
    await page.addInitScript(() => {
      window.fx = []
      for (const kind of [AudioBufferSourceNode, OscillatorNode]) {
        const start = kind.prototype.start
        kind.prototype.start = function (...args) {
          if (!this.loop) fx.push(this.buffer?.duration > 40 ? args[1] + 0.02 : -1)
          return start.apply(this, args)
        }
      }
    })
    await travel(page, 'beacon-keep')
    await page.click('.go')
    await page.waitForFunction(() => game.playing)
    await wait(2500)
    await page.keyboard.press('Enter')
    await wait(400)
    const heard = await page.evaluate(async () => {
      const { sim, stage, news, fighting } = game
      stage.renderer.setAnimationLoop(null)
      const b = sim.battle,
        { me } = fighting,
        at = me.pos.clone(),
        out = [],
        hit = who => ({ type: 'hit', who, by: null, at, amount: 20, how: 'hit' }),
        send = async (name, event) => {
          await new Promise(r => setTimeout(r, 120)) // or there are too many at once
          fx.length = 0
          game.clock += 0.5
          b.news.length = 0
          b.news.push(event)
          news.update(0)
          out.push([name, fx.slice()])
        },
        cauldron = b.sites.find(s => s.kind === 'cauldron')
      b.maker.pos.copy(at)
      await send('built', { type: 'built', who: me, site: b.sites[0] })
      await send('ladder', { type: 'ladder', at })
      await send('ballista', { type: 'shoot', who: b.maker })
      await send('gate-hit', hit(b.gate))
      await send('beacon-hit', hit(b.beacon))
      await send('gate-down', { type: 'fall', who: b.gate })
      me.pos.copy(cauldron.pos)
      await send('fire-pour', { type: 'boom', at: cauldron.pos.clone(), r: 5.5 })
      await send('bomb', { type: 'boom', at: me.pos.clone().setX(me.pos.x + 9), r: 5.2 })
      for (const [phase, name] of [
        ['wave', 'horn'],
        ['won', 'won'],
      ]) {
        b.phase = phase
        await send(name, { type: 'phase' })
      }
      return out
    })
    for (const [name, got] of heard) {
      const played = got.map(
        from => Object.keys(ARENA_CUTS).find(k => Math.abs(ARENA_CUTS[k][0] - from) < 0.005) ?? 'made up',
      )
      log(played.length === 1 && played[0].startsWith(name) ? 'ok' : 'WRONG', name, JSON.stringify(played))
    }
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
