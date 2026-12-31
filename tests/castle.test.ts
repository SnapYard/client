import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Fighter } from '../src/core/battle.ts'
import { hides } from '../src/core/battle/space.ts'
import type { HeroId } from '../src/core/heroes.ts'
import type { FoeId } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'

await RAPIER.init()

function castle(id: HeroId = 'ranger') {
  const sim = new Sim(RAPIER, new Terrain('beacon-keep')),
    b = sim.battle!
  b.choose(id)
  b.start()
  const me = b.of(0)!
  return {
    sim,
    b,
    me,
    run: (s: number, each?: () => void) => {
      for (let i = 0; i < s * 120; i++) {
        each?.()
        sim.step()
      }
    },
  }
}
/** Only this foe, and nobody near enough to fight it. */
function lone(id: FoeId, x: number, z: number, ladder = -1) {
  const c = castle(),
    { b, sim } = c
  for (const h of b.heroes) {
    h.down = true
    h.health = 0
    h.body!.teleport(new Vector3(80, 60, h.id * 4))
  }
  b.phase = 'wave'
  b.round = 2
  b.coming = ['goblin']
  Object.assign(b, { spawnIn: 1e9 })
  b.heroes[0].health = 1
  b.heroes[0].down = false
  const f = b.spawn(id, new Vector3(x, sim.terrain.heightAt(x, z), z))
  f.ladder = ladder
  return { ...c, f }
}
const at = (f: Fighter) => `at ${f.pos.toArray().map(v => v.toFixed(1))}`
test('a foe walks up to the gate, breaks through and puts the beacon out', () => {
  const { b, run, f } = lone('ogre', 3, -45)
  let n = 0
  run(20, () => {
    if (b.gate!.health < b.gate!.max) n++
  })
  assert.ok(n > 0, `never struck the gate, ${at(f)}`)
  assert.ok(f.pos.z < b.gate!.pos.z, 'the gate keeps it out')
  b.hurt(b.gate!, f, 1e5)
  assert.ok(b.gate!.down)
  run(30)
  assert.ok(f.pos.y > b.gate!.pos.y + 3, `up the stair to the beacon, ${at(f)}`)
  b.hurt(b.beacon!, f, 1e5)
  assert.equal(b.phase, 'lost')
})
test('foes climb ladders over the wall and find the way to the beacon', () => {
  const { b, run, f } = lone('goblin', -14, -34, 0)
  b.ladders[0].on = true
  let top = 0
  run(12, () => {
    top = Math.max(top, f.pos.y)
  })
  assert.ok(top > b.gate!.pos.y + 4, `as high as ${top.toFixed(1)}`)
  run(28)
  assert.ok(f.pos.z > 0, at(f))
})
test('coins buy defenses, only between waves and only close by, and starting again takes them away', () => {
  const { sim, b, me, run } = castle(),
    s = b.sites.find(s => s.kind === 'ballista')!,
    go = (p: Vector3) => {
      sim.character.teleport(p.clone().add(new Vector3(0.8, 0.1, 0)))
      run(0.05)
    }
  const far = b.sites.find(o => o !== s && o.kind === 'font')!
  me.coins = 1000
  assert.notEqual(b.siteBy(me), far)
  assert.equal(b.buy(me, far), null, 'from the map, wherever you are')
  assert.equal(far.level, 1)
  me.coins = 1000
  go(s.pos)
  assert.equal(b.siteBy(me), s)
  const cost = b.price(s)!
  assert.equal(b.buy(me, s), null)
  assert.equal(s.level, 1)
  assert.equal(me.coins, 1000 - cost)
  assert.ok(b.price(s)! > cost, 'better costs more')
  me.coins = 5
  assert.match(b.buy(me, s)!, /coins/)
  me.coins = 1000
  b.phase = 'wave'
  assert.ok(b.buy(me, s))
  b.phase = 'rest'
  assert.equal(s.level, 1)
  const gate = b.sites.find(s => s.kind === 'gate')!
  go(gate.pos)
  assert.equal(b.price(gate), null, 'nothing to mend')
  b.hurt(b.gate!, null, 1e5)
  assert.ok(b.gate!.down)
  go(gate.pos)
  assert.equal(b.buy(me, gate), null)
  assert.ok(!b.gate!.down && b.gate!.health === b.gate!.max)
  b.end()
  b.start()
  assert.equal(s.level, 0)
})
test('bots spend their own coins before the first wave', () => {
  const { b, run } = castle()
  run(28)
  assert.ok(b.sites.filter(s => s.level).length >= 2)
  assert.ok(b.heroes.filter(h => h.player === null && h.coins < 120).length >= 2)
})
test('bots shop again when a battle that ended in its first wave starts anew', () => {
  const { b, run } = castle()
  run(28)
  b.left = 0
  run(0.1)
  assert.equal(b.phase, 'wave')
  b.end()
  b.start()
  run(28)
  assert.ok(b.sites.filter(s => s.level).length >= 2)
})
test('a foe finds its way around a cottage to a hero behind it', () => {
  for (const [id, hx, hz, x, z] of [
    ['ogre', 22.2, 16.2, 25.2, 9],
    ['goblin', -21.5, 3.3, -29.4, 2.9],
    ['goblin', 25.8, -0.8, 20.2, 4.3],
  ] as const) {
    const { b, me, run, f } = lone(id, x, z)
    b.heal(me)
    me.body!.teleport(new Vector3(hx, b.nav!.at(hx, hz)! + 0.1, hz))
    f.until.hold = f.mind = 1e9
    run(0.3)
    f.until.hold = f.mind = 0
    let struck = false
    run(12, () => {
      me.health = me.max
      for (const n of b.news.splice(0)) if (n.type === 'hit' && n.who === me) struck = true
    })
    assert.ok(struck, `${id} ended ${at(f)}`)
  }
})
test('a castle may have no gate', () => {
  const land = new Terrain('beacon-keep'),
    { gate: _gate, ...battle } = land.island.battle!
  Object.assign(land, { island: { ...land.island, battle: { ...battle, sites: [] } } })
  const b = new Sim(RAPIER, land).battle!
  b.start()
  b.phase = 'wave'
  assert.equal(b.gate, null)
  const me = b.of(0)!,
    f = b.spawn('goblin', me.pos.clone().add(new Vector3(0, 0, -3)))
  b.step(1 / 120)
  f.mind = 0
  b.step(1 / 120)
  assert.ok(f.target?.hero)
})
test('heroes slip through their own gate', () => {
  const { sim, b, run } = castle(),
    c = sim.character,
    z = b.gate!.pos.z
  b.left = 1e9
  c.teleport(new Vector3(b.gate!.pos.x, b.gate!.pos.y + 0.1, z + 4))
  sim.input.z = -1
  run(2.5)
  assert.ok(c.pos.z < z - 2, `at ${c.pos.z.toFixed(1)}, gate at ${z}`)
})
test('the view stops at the gate as at a wall, for as long as it stands', () => {
  const { b, sim } = castle(),
    { gate } = b,
    ball = new RAPIER.Ball(0.16),
    // From a hero just outside, back toward the courtyard.
    room = () =>
      sim.physics.castShape(
        { x: gate!.pos.x, y: gate!.pos.y + 1.5, z: gate!.pos.z - 2.7 },
        { x: 0, y: 0, z: 0, w: 1 },
        { x: 0, y: 0, z: 1 },
        ball,
        0.01,
        4.9,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        c => hides(b, c),
      )?.time_of_impact ?? null
  sim.physics.step()
  const near = room()
  assert.ok(near !== null && near > 2 && near < 2.4, `${near}`)
  b.hurt(gate!, null, 1e9)
  sim.physics.step()
  assert.ok(gate!.down)
  assert.equal(room(), null)
})
test('a bomb goes off at the gate, and among friends when it is shot', () => {
  const { b, run, f } = lone('sapper', 0, -32),
    was = b.gate!.health
  run(6)
  assert.ok(!b.foes.includes(f))
  assert.ok(b.gate!.health < was - 100, `${was} to ${b.gate!.health}`)
  const y = b.gate!.pos.y,
    s = b.spawn('sapper', new Vector3(0, y, -50)),
    g = b.spawn('ogre', new Vector3(1.5, y, -50)),
    hp = b.gate!.health
  b.hurt(s, b.of(0), 999)
  run(0.1)
  assert.ok(g.health < g.max)
  assert.equal(b.gate!.health, hp)
})
test('the first of a wave come as one mass, on the ground and out of the walls', () => {
  const { sim, b, run } = castle()
  b.round = 4
  b.left = 0.01
  run(0.2)
  assert.ok(b.foes.length >= 28, `${b.foes.length}`)
  assert.ok(b.foes.every(f => f.pos.z < -60))
  assert.ok(b.foes.every(f => f.foe!.fly || Math.abs(f.pos.y - sim.terrain.heightAt(f.pos.x, f.pos.z)) < 0.6))
  const from = b.foes.map(f => [f, f.pos.z] as const)
  run(6)
  assert.ok(
    from.every(([f, z]) => !b.foes.includes(f) || f.pos.z > z + 3),
    'none are stuck',
  )
})
test('bots keep their feet on the ground far from the player, and no foe can lead them about for ever', () => {
  const { b, sim, run } = castle()
  b.phase = 'wave'
  b.round = 8
  b.coming = []
  const z = -60,
    f = b.spawn('shaman', new Vector3(0, sim.terrain.heightAt(0, z), z))
  let low = 9
  run(40, () => {
    for (const h of b.heroes) low = Math.min(low, h.pos.y - sim.terrain.heightAt(h.pos.x, h.pos.z))
  })
  assert.ok(low > -0.5, `${low.toFixed(2)} m under the ground`)
  assert.notEqual(b.phase, 'wave', at(f))
})
test('big foes beside the gate towers go around to the gate, and never up or through the stone', () => {
  for (const [id, x] of [
    ['troll', -11.5],
    ['ogre', 9.8],
    ['giant', 14],
  ] as const) {
    const { b, run, f } = lone(id, x, -27.4)
    let top = 0
    run(14, () => {
      if (!b.gate!.down) top = Math.max(top, f.pos.y)
    })
    assert.ok(b.gate!.health < b.gate!.max, `${id} from ${x} ended ${at(f)}`)
    assert.ok(top < b.gate!.pos.y + 1.5, `${id} went up to ${top.toFixed(1)}`)
  }
})
test('a bot caught at the foot of the wall finds the stair to its post', () => {
  const { sim, b, run } = castle('rogue'),
    h = b.heroes.find(h => h.hero!.id === 'ranger')!
  b.phase = 'wave'
  b.coming = ['goblin']
  Object.assign(b, { spawnIn: 1e9 })
  sim.terrain.ensure(-9.7, -20.3, 12)
  h.body!.teleport(new Vector3(-9.7, 2.6, -20.3))
  run(25)
  assert.ok(h.pos.y > b.gate!.pos.y + 5, at(h))
})
test('a last foe that nobody can reach loses heart, and the wave ends', () => {
  const { b, run, f } = lone('shaman', 0, -60)
  b.coming = []
  b.heroes[0].until.safe = 1e9
  b.heroes[0].body!.teleport(new Vector3(60, 60, 0))
  const g = b.gate!
  g.health = g.max
  f.until.stun = 1e9
  run(28)
  assert.equal(b.phase, 'wave')
  run(4)
  assert.equal(b.phase, 'rest')
  assert.equal(b.foes.length, 0)
})
/** A wave that stays open with nobody in it, the bots at their posts, and the player fallen in the yard. */
function fallen(id: HeroId, back: number) {
  const c = castle(id),
    { b, me } = c
  b.phase = 'wave'
  b.round = 2
  b.coming = ['goblin']
  Object.assign(b, { spawnIn: 1e9 })
  c.run(10)
  const gate = b.gate!.pos
  me.body!.teleport(new Vector3(gate.x, gate.y + 0.05, gate.z + back))
  c.run(0.2)
  me.health = 0
  me.down = true
  me.help = 0
  return c
}
test('a bot goes all the way to a fallen friend and helps them up, though its post calls it back', () => {
  const { b, me, run } = fallen('ranger', 10)
  let t = 0
  run(14, () => {
    if (me.down) t += 1 / 120
  })
  const near = b.heroes.filter(h => h !== me).map(h => h.pos.distanceTo(me.pos).toFixed(1))
  assert.ok(!me.down, `still down after 14 s, with the bots ${near} m away`)
  assert.ok(t < 9, `it took ${t.toFixed(1)} s`)
})
test('with only archers and wizards left, one of them comes down from the wall to a fallen friend among foes', () => {
  const { b, me, run, sim } = fallen('berserker', 12)
  for (const h of b.heroes)
    if (h !== me && h.hero!.id === 'rogue') {
      h.down = true
      h.health = 0
      h.body!.teleport(new Vector3(80, 60, 0))
    }
  const gate = b.gate!.pos,
    foe = b.spawn('goblin', new Vector3(gate.x + 2.5, sim.terrain.heightAt(gate.x + 2.5, gate.z + 12), gate.z + 12))
  foe.health = foe.max = 1e6
  run(40)
  assert.ok(
    !me.down,
    `still down, with the bots ${b.heroes.filter(h => !h.down).map(h => h.pos.distanceTo(me.pos).toFixed(1))} m away`,
  )
})
