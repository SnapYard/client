import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { PerspectiveCamera, Vector3 } from 'three'
import { BACK, LIES, NEXT } from '../src/core/contest.ts'
import { RAIDERS } from '../src/core/heroes.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import './page.ts'

const { FlagHud } = await import('../src/ui/flag.ts'),
  { device } = await import('../src/ui/device.ts'),
  { el } = await import('../src/ui/dom.ts')
await RAPIER.init()
/** A match under way with nobody moving. */
function match() {
  const sim = new Sim(RAPIER, new Terrain('four-forts')),
    b = sim.battle!,
    c = b.contest!,
    run = (s: number) => {
      for (let i = 0; i < s * 120; i++) sim.step()
    }
  b.start()
  b.left = 0
  run(0.05)
  for (const h of b.heroes) {
    h.until.stun = 1e9
    h.until.safe = 0
  }
  return {
    sim,
    b,
    c,
    run,
    put: (n: number, at: Vector3, x = 0, z = 0) => {
      b.heroes[n].body!.teleport(at.clone().add(new Vector3(x, 0.1, z)))
      run(0.05)
    },
  }
}
test('everybody is exactly alike but for the color, and equally far from the flag', () => {
  const [first, ...rest] = RAIDERS.map(({ name: _n, look: _l, ...same }) => same)
  for (const r of rest) assert.deepEqual(r, first)
  const { b, c } = match(),
    far = c.homes.map(h => h.distanceTo(c.middle))
  assert.equal(b.heroes.length, 4)
  assert.equal(new Set(b.heroes.map(h => h.side)).size, 4)
  for (const d of far) assert.ok(Math.abs(d - far[0]) < 0.01)
  // From every fort the walk to the middle and back is as long as from the others, within a couple of steps.
  const f = b.nav!.field(0, 0),
    walks = c.spec.camps.map(([x, z]) => f[b.nav!.cell(x, z)])
  for (const w of walks) assert.ok(w < 120 && Math.abs(w - walks[0]) < 6, `${walks}`)
  assert.ok((b.nav!.at(0, 17) ?? 0) > 3, 'over the bridge')
  assert.ok(b.nav!.at(12, 12)! < 0, 'water between the bridges')
})
test('a bot hits exactly as hard as a player', () => {
  const { b } = match(),
    lost = (by: number, to: number) => {
      const o = b.heroes[to]
      o.health = o.max
      o.until.safe = 0
      b.hurt(o, b.heroes[by], 20)
      return o.max - o.health
    }
  for (const level of ['easy', 'medium', 'hard'] as const) {
    b.level = level
    assert.equal(lost(0, 1), 20)
    assert.equal(lost(1, 0), 20)
    assert.equal(lost(2, 3), 20)
  }
})
test('a blow can be seen coming, catches in what it hits, and takes a good few to bring anybody down', () => {
  const { b, run, put } = match(),
    [me, o] = b.heroes,
    at = new Vector3(0, b.heroes[0].pos.y, 40)
  me.until.stun = 0
  put(0, at)
  put(1, at, 0, -2)
  run(0.5) // until they stand
  const aim = () => me.intent.aim.copy(o.pos).setY(o.pos.y + 1)
  // One click is one blow, which lands a third of a second later.
  aim()
  me.intent.tap = 0.5
  run(0.25)
  assert.equal(o.health, o.max, 'not yet')
  assert.ok(me.deed?.do === 'swing')
  run(0.12)
  assert.equal(o.max - o.health, me.hero!.blows[0].damage)
  assert.ok(me.deed!.caught! > 0, 'the blade stops in it')
  // A click during the swing brings the second.
  me.intent.tap = 0.5
  run(0.55)
  assert.equal(me.deed?.n, 1)
  run(1.2)
  assert.equal(me.deed, null, 'and no third by itself')
  // Holding the button down against somebody who does nothing at all.
  o.health = o.max
  const from = b.time
  me.intent.attack = true
  while (!o.down && b.time - from < 30) {
    aim()
    put(1, me.pos, 0, -2)
  }
  assert.ok(b.time - from > 5.5 && b.time - from < 12, `down in ${(b.time - from).toFixed(1)} s`)
})
test('a player who strikes from the air comes down harder, and a bot never does', () => {
  const { sim, b, run, put } = match(),
    [me, o] = b.heroes,
    at = new Vector3(0, b.nav!.at(0, 5)!, 5),
    leap = (n: number) => {
      const f = b.heroes[n],
        to = b.heroes[1 - n]
      o.health = o.max
      me.health = me.max
      put(0, at)
      put(1, at, 0, -2)
      run(0.5)
      f.mind = 9 // a bot's own head stays out of it
      f.intent.attack = false
      f.until.stun = 0
      f.intent.aim.copy(to.pos).setY(to.pos.y + 1)
      if (n) f.body!.launch(0, 7, 0, 0)
      else sim.input.jump = true
      run(0.1)
      sim.input.jump = false
      assert.ok(!f.body!.grounded, 'in the air')
      f.intent.tap = 0.5
      run(0.3)
      assert.equal(to.health, to.max, 'it can be seen coming')
      const { blow } = f.deed!
      run(0.3)
      f.until.stun = 1e9
      run(0.1)
      return [blow, to.max - to.health] as const
    }
  const { plunge, blows } = me.hero!
  assert.ok(plunge!.damage > Math.max(...blows.map(x => x.damage)))
  assert.deepEqual(leap(0), [plunge, plunge!.damage])
  assert.deepEqual(leap(1), [blows[0], blows[0].damage])
  // On the ground it is the usual blow.
  put(0, at)
  run(0.5)
  me.until.stun = 0
  me.intent.tap = 0.5
  run(0.1)
  assert.equal(me.deed!.blow, blows[0])
})
test('the flag is taken by touch, scores at your own fort only, and a new one comes', () => {
  const { b, c, run, put } = match(),
    me = b.heroes[0]
  put(0, c.middle, 1)
  assert.equal(c.by?.side, me.side)
  assert.ok(c.bars(me, 'grapple'))
  assert.ok(!c.bars(me, 'snare'))
  put(0, c.homes[1])
  assert.equal(me.flags, 0, 'not at another fort')
  assert.equal(c.by?.side, me.side)
  put(0, c.homes[0])
  assert.equal(me.flags, 1)
  assert.equal(c.by?.side, undefined)
  assert.ok(!c.free, 'none yet')
  put(1, c.middle)
  assert.equal(c.by?.side, undefined)
  run(NEXT + 0.1)
  assert.equal(c.by?.side, 1, 'whoever is there gets the new one')
})
test('nobody can shield with the flag, and one that is up comes down', () => {
  const { b, c, run, put } = match(),
    [me, o] = b.heroes,
    shield = () => {
      me.recharge = 0
      me.intent.shield = true
      run(0.05)
      return b.on(me, 'shield')
    }
  me.until.stun = 0
  assert.ok(shield(), 'it works without the flag')
  me.until.stun = 1e9
  put(0, c.middle)
  run(0.05)
  me.until.stun = 0
  assert.equal(c.by?.side, me.side)
  assert.ok(!b.on(me, 'shield'), 'down once the flag is taken')
  assert.ok(!shield())
  assert.equal(me.recharge, 0, 'a refused shield costs nothing')
  me.until.safe = 0
  assert.ok(b.hurt(me, o, 10) > 0)
  b.hurt(me, o, 999)
  run(BACK + 0.1)
  assert.ok(shield(), 'and again once the flag is gone')
})
test('a runner who falls drops it for anyone, and comes back at their own fort', () => {
  const { b, c, run, put } = match(),
    [me, o] = b.heroes
  put(1, c.middle)
  put(1, new Vector3(20, 2.6, 30))
  b.hurt(o, me, 999)
  assert.ok(o.down)
  assert.ok(c.free && c.lost)
  assert.equal(o.back, BACK)
  put(0, c.pos)
  assert.equal(c.by?.side, me.side)
  run(BACK)
  assert.ok(!o.down)
  assert.ok(o.pos.distanceTo(b.camp(o)!) < 1)
  b.hurt(o, me, 999)
  assert.ok(!o.down, 'safe for a moment')
  b.hurt(me, o, 999)
  b.heroes[0].back = 99
  assert.ok(c.lost)
  o.until.stun = 1e9
  run(LIES + 0.1)
  assert.ok(c.pos.distanceTo(c.middle) < 0.01, 'left lying, it goes back to the middle')
})
test('falling in the moat costs you the flag', () => {
  const { b, c, run, put } = match(),
    me = b.heroes[0]
  put(0, c.middle)
  assert.equal(c.by?.side, me.side)
  me.body!.teleport(new Vector3(12, 1, 12))
  run(1.5)
  assert.ok(me.down)
  assert.equal(c.by?.side, undefined)
  assert.ok(c.pos.distanceTo(c.middle) < 0.01)
})
test('the most flags wins when time is up, and level scores play on for one more', () => {
  const { b, c, run, put } = match()
  b.heroes[2].flags = 2
  c.left = 0.01
  run(0.05)
  assert.equal(b.phase, 'lost')
  assert.equal(c.winner?.side, 2)
  b.start()
  assert.ok(b.heroes.every(h => !h.flags))
  b.left = 0
  run(0.05)
  for (const h of b.heroes) h.until.stun = 1e9
  b.heroes[0].flags = b.heroes[1].flags = 1
  c.left = 0.01
  run(0.05)
  assert.ok(c.sudden)
  put(0, c.middle)
  put(0, c.homes[0])
  assert.equal(b.phase, 'won')
})
test('bots play a whole match by themselves, and nobody gets stuck', () => {
  const { sim, b, c } = match()
  for (const h of b.heroes) h.until.stun = 0
  const still = b.heroes.map(h => ({ p: h.pos.clone(), t: 0 }))
  let worst = 0
  const home = () => b.heroes.reduce((n, h) => n + h.flags, 0)
  // Bots choose by chance, so now and then the first minute and a half sees one flag home, not two.
  for (let i = 0; i < 120 * 90 || (home() < 2 && i < 120 * 180); i++) {
    sim.step()
    b.heroes.forEach((h, n) => {
      if (!n) return
      const s = still[n]
      if (h.down || c.next || s.p.distanceTo(h.pos) > 1.5) {
        s.p.copy(h.pos)
        s.t = b.time
      } else worst = Math.max(worst, b.time - s.t)
    })
  }
  assert.ok(home() >= 2, 'flags are brought home')
  assert.ok(worst < 8, `somebody stood still for ${worst.toFixed(1)} s`)
})
test('taking the flag in passing ends a grapple', () => {
  const { b, c, run } = match(),
    me = b.heroes[0]
  me.until.stun = 0
  me.body!.teleport(new Vector3(0, b.nav!.at(0, -10)! + 0.1, -10))
  run(0.6)
  me.intent.aim.set(0, b.nav!.at(0, 17)! + 0.5, 17)
  me.intent.skill[0] = true
  for (let i = 0; i < 120 && c.by !== me; i++) run(1 / 120)
  assert.equal(c.by?.side, me.side, 'taken on the way')
  const z = me.pos.z
  run(1)
  assert.equal(me.deed, null)
  assert.ok(me.pos.z - z < 2, `flew on for ${(me.pos.z - z).toFixed(1)} m`)
  assert.equal(c.by?.side, me.side)
})
test('level scores play on until somebody leads, and end as a draw after two minutes', () => {
  const { b, c, run, put } = match(),
    [p, q, r] = b.heroes
  p.flags = q.flags = 2
  r.flags = 1
  c.left = 0.01
  run(0.05)
  assert.ok(c.sudden)
  put(2, c.middle)
  put(2, c.homes[2])
  assert.equal(r.flags, 2)
  assert.equal(b.phase, 'play', 'three are level now')
  c.left = 119.9
  run(0.05)
  assert.equal(b.phase, 'play')
  run(0.1)
  assert.equal(b.phase, 'drawn')
  assert.equal(c.winner, null)
})
/** Two of a match with a snare of the first one's under the second. */
function snared() {
  const all = match(),
    { b, run, put } = all,
    [me, o] = b.heroes,
    at = new Vector3(0, b.nav!.at(0, 5)!, 5)
  put(1, at)
  me.body!.teleport(at.clone().add(new Vector3(0, 0.1, -9)))
  run(0.5)
  me.until.stun = 0
  me.intent.aim.copy(o.pos)
  me.intent.skill[1] = true
  run(0.05)
  const z = b.zones.find(z => z.kind === 'snare')!
  assert.ok(z)
  return { ...all, me, o, z }
}
test('a snare waits until whoever stands in it can be hurt', () => {
  const { b, run, o } = snared()
  o.until.safe = b.time + 1
  run(0.8)
  assert.ok(!b.on(o, 'hold'), 'safe')
  run(0.4)
  assert.ok(b.on(o, 'hold'), 'caught once that is over')
})
test('a snare leaves whoever stands high above it alone', () => {
  const { b, run, o, z } = snared(),
    low = b.heroes[2]
  z.at.y -= 2
  for (let i = 0; i < 90 && !z.used; i++) {
    low.body!.teleport(z.at.clone())
    run(1 / 120)
  }
  assert.ok(z.used && b.on(low, 'hold'))
  assert.ok(!b.on(o, 'hold'))
})
test('a shield against a snare does not throw off whoever laid it', () => {
  const { b, run, me, o } = snared()
  for (let i = 0; i < 90 && !b.on(o, 'hold'); i++) {
    o.until.shield = b.time + 1
    o.raised = b.time
    run(1 / 120)
  }
  assert.ok(b.on(o, 'hold'))
  assert.ok(!b.on(me, 'stun'))
})
test('while you are down on a phone, the marker of the flag covers neither you nor the words about it', t => {
  const { innerWidth, innerHeight } = globalThis,
    { touch } = device
  t.after(() => {
    Object.assign(globalThis, { innerWidth, innerHeight })
    device.touch = touch
  })
  device.touch = true
  const { b, c } = match(),
    me = b.heroes[0],
    [wide, high] = [50, 56]
  b.hurt(me, null, 1e4)
  assert.ok(me.down)
  // How the view from above looks at you: src/game/above.ts. The words begin where src/ui/style/touch-match.css puts them.
  for (const [w, h] of [
    [568, 320],
    [844, 390],
    [320, 568],
    [390, 844],
  ]) {
    Object.assign(globalThis, { innerWidth: w, innerHeight: h })
    const upright = w < h,
      top = h * (upright ? 0.52 : 0.74),
      camera = new PerspectiveCamera(46, w / h, 0.1, 500),
      down = Object.assign(el('div', {}, el('span')), { getBoundingClientRect: () => ({ top }) as DOMRect }),
      hud = new FlagHud({ task: el('span'), clock: el('b'), top: el('div'), crew: [], down }),
      root = hud.marks[0].root,
      away = 5.9 / Math.tan((23 * Math.PI) / 180) / Math.min(1, w / h)
    Object.assign(root, { offsetWidth: wide, offsetHeight: high })
    camera.rotation.x = -0.72
    camera.position.set(0, 0, away).applyQuaternion(camera.quaternion).add(me.pos)
    camera.position.z += upright ? 2.4 : -1.6
    camera.position.y += 0.9
    camera.updateMatrixWorld()
    const you = me.pos.clone().project(camera),
      x = ((1 + you.x) * w) / 2,
      y = ((1 - you.y) * h) / 2
    for (const far of [-20, -6, 0, 2, 3, 5, 8, 20]) {
      c.pos.copy(me.pos).add(new Vector3(0, 0, far))
      hud.show(b, me, camera)
      const [u, v] = [...root.style.transform.matchAll(/(-?[\d.]+)px/g)].map(m => Number(m[1])),
        what = `the flag ${far} m down the screen, ${w} by ${h}`
      assert.ok(Math.abs(u - x) > wide / 2 + 12 || Math.abs(v - y) > high / 2 + 12, `over you: ${what}`)
      assert.ok(v + high / 2 < top, `over the words: ${what}`)
      assert.ok(u > wide / 2 && u < w - wide / 2 && v > high / 2, `off the screen: ${what}`)
    }
  }
})
