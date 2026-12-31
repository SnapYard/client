// Up and down stairs, over curbs and ledges, and along with positions that come late and all at once.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Other } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BRICK, PLATE, STUD } from '../src/core/units.ts'
import { boot } from '../src/render/figure/boot.ts'
import { planSteps } from '../src/render/figure/steps.ts'
import { sole, walker } from './on-foot.ts'

await RAPIER.init()
const START = 4,
  /** The round underside of the body. */
  ROUND = 0.33

/** Goes over `n` steps at a speed, and says how deep a boot got into one, for how long, where boots came down, and how high the hips were. */
function over(rise: number, tread: number, n: number, up: boolean, speed: number) {
  const long = n * Math.min(tread, 2),
    level = (z: number) => {
      const d = up ? -z - START : long + START + z
      return d < 0 ? 0 : Math.min(n, Math.floor(d / tread) + 1) * rise
    },
    feet = (z: number) => {
      let y = 0
      for (let d = -ROUND; d <= ROUND; d += ROUND / 20)
        y = Math.max(y, level(z + d) - ROUND + Math.sqrt(Math.max(0, ROUND * ROUND - d * d)))
      return y
    },
    { f, pos, person, frame } = walker(level),
    { stride } = f['walk'],
    down = [false, false],
    were = [new THREE.Vector3(), new THREE.Vector3()]
  person.vel.z = -speed
  pos.y = feet(0)
  let deep = 0,
    frames = 0,
    off = 0,
    lands = 0,
    slid = 0,
    low = Infinity
  for (let i = 0; i < ((long + 9) / speed) * 60; i++) {
    pos.z -= speed / 60
    pos.y = Math.max(feet(pos.z), pos.y - 0.1)
    frame()
    if (i < 24) continue
    const hips = f.bone.hips.getWorldPosition(new THREE.Vector3())
    low = Math.min(low, hips.y - Math.min(...stride.boots.map(b => b.y)))
    for (const [j, b] of stride.boots.entries()) {
      const into = Math.max(...sole(f, j ? 'R' : 'L').map(p => level(p.z) - p.y))
      deep = Math.max(deep, into)
      if (into > 0.02) frames++
      if (b.down && !down[j] && i > 24) {
        lands++
        if (Math.abs(b.y - level(b.z - 0.04)) > 0.02) off++
      } else if (b.down && down[j]) slid = Math.max(slid, Math.hypot(b.x - were[j].x, b.z - were[j].z))
      down[j] = b.down
      were[j].set(b.x, b.y, b.z)
    }
  }
  return { deep, frames, off, lands, slid, low }
}

test('on stairs, curbs and ledges each boot lands on a tread, stays there, and goes through no step', () => {
  for (const [rise, tread, n] of [
    [0.14, 0.35, 9],
    [0.28, 0.35, 9],
    [0.28, 0.7, 6],
    [0.42, 0.35, 6],
    [0.42, 0.7, 5],
    [0.14, 9, 1],
    [0.42, 9, 1],
  ])
    for (const up of [true, false])
      // A stair slows down whoever runs up it.
      for (const speed of up ? [1.4, 2.5, 5] : [1.4, 4.3, 7.4]) {
        const { deep, frames, off, lands, slid, low } = over(rise, tread, n, up, speed),
          told = `${rise} by ${tread} ${up ? 'up' : 'down'} at ${speed}`
        assert.ok(lands >= 3, `${lands} steps, ${told}`)
        assert.equal(off, 0, `boots came down off a tread, ${told}`)
        assert.ok(slid < 0.001, `a boot on the ground slid by ${slid}, ${told}`)
        assert.ok(deep < 0.055 && frames <= 4, `a boot was ${deep} m inside a step, ${frames} times, ${told}`)
        // Steps a brick high take a deep bend.
        assert.ok(low > (rise > 0.4 ? 0.2 : 0.3), `the hips came down to ${low} m over a boot, ${told}`)
      }
})

test('positions that come unevenly neither drop the hips nor drag a boot', () => {
  let seed = 7
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    lines: Record<string, (t: number) => number> = {
      jitter: () => 0.05 + 0.2 * chance(),
      bursts: t => 0.4 - (t % 0.35),
      gaps: t => (t % 1.3 < 0.4 ? Infinity : 0.06),
      losses: t => (chance() < 0.3 ? Infinity : 0.05 + 0.4 * chance() * (t % 2 < 1 ? 1 : 0.2)),
    }
  const dt = 1 / 60,
    play = (speed: number, late: (t: number) => number, jump: number) => {
      const sim = new Sim(RAPIER, new Terrain('island', [])),
        other = new Other(sim.build, 3),
        { f, pos, person, frame } = walker(),
        coming: { at: number; sent: number; x: number }[] = [],
        were: (THREE.Vector3 | null)[] = [null, null]
      let sent = 0,
        heard = -1,
        low = Infinity,
        away = 0,
        slid = 0
      for (let i = 0; i < 840; i++) {
        const t = i * dt
        if (t >= sent) {
          coming.push({ at: t + late(sent), sent: t, x: jump * (Math.floor(t / 1.7) % 2) })
          sent += 0.05
        }
        for (const c of coming.filter(c => c.at <= t).sort((a, b) => a.sent - b.sent))
          if (c.sent > heard) {
            heard = c.sent
            other.hear(c.sent, { p: [c.x, 0, -speed * c.sent], v: [0, 0, -speed], yaw: 0, grounded: true } as never)
          }
        for (let n = coming.length - 1; n >= 0; n--) if (coming[n].at <= t) coming.splice(n, 1)
        other.step(dt, sim.worms, sim.eagles)
        pos.copy(other.pos)
        person.vel.copy(other.vel)
        const { stride } = f['walk'],
          far = pos.distanceTo(f.root.position)
        frame()
        const hips = f.bone.hips.getWorldPosition(new THREE.Vector3())
        for (const [j, b] of stride.boots.entries()) {
          const was = were[j]
          // Whoever is put somewhere else altogether stands there.
          if (b.down && was && far < 0.4) slid = Math.max(slid, Math.hypot(b.x - was.x, b.z - was.z))
          were[j] = b.down ? new THREE.Vector3(b.x, b.y, b.z) : null
        }
        if (i < 200) continue
        low = Math.min(low, hips.y)
        away = Math.max(away, Math.hypot(hips.x - pos.x, hips.z - pos.z))
      }
      return { low, away, slid }
    }
  for (const speed of [1.4, 4.3, 7.4]) {
    const usual = play(speed, () => 0.05, 0).low
    for (const [name, late] of [...Object.entries(lines), ['a correction', () => 0.05] as const]) {
      const { low, away, slid } = play(speed, late, name === 'a correction' ? 0.5 : 0),
        told = `${name} at ${speed}`
      assert.ok(low > usual - 0.05, `the hips dropped to ${low} from ${usual}, ${told}`)
      assert.ok(away < 0.17, `drawn ${away} m from where it is, ${told}`)
      assert.ok(slid < 0.02, `a boot on the ground slid by ${slid}, ${told}`)
    }
  }
})

// The controller stops at a riser before it gets over it. A steady speed along a slope misses both that and the rush over the top.
function climb(rise: number, depth: number, hz: number, fast: boolean, pause = 0, angle = 0) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, build, terrain } = sim,
    { f } = walker(),
    count = depth === STUD ? 9 : 6,
    quat = new THREE.Quaternion()
  terrain.ensure(0, 0, 26)
  const ground = terrain.heightAt(0, 4)
  for (let n = 0; n < count; n++) {
    if (rise === PLATE) {
      const studs = depth / STUD
      for (let i = n * studs + 1; i < count * studs + 8; i += 2) {
        const pos = new THREE.Vector3(0, ground + n * PLATE, i * STUD)
        build.place('plate-2x4', 0, { pos, quat }, null)
      }
    } else if (rise === BRICK) {
      for (let i = depth === STUD ? n : 0; i <= n; i++)
        build.place('brick-2x4', 0, { pos: new THREE.Vector3(0, ground + i * BRICK, n * depth + STUD), quat }, null)
    } else if (n % 3 === 0)
      build.place('stairs-4x4', 0, { pos: new THREE.Vector3(0, ground + n * rise, n * depth + 2 * STUD), quat }, null)
  }
  const start = 0.02 - (2 + ((count - 1) * depth) / 2) * Math.tan(angle)
  c.teleport(new THREE.Vector3(start, ground + 0.05, -2))
  c.yaw = Math.PI + angle
  const plants: number[] = [],
    was = [true, true]
  let frames = 0,
    before = 0,
    dip = 0,
    airborne = 0,
    folded = 0,
    worst = 0,
    last = 0,
    resting = 0,
    held = 0
  for (let i = -hz / 2; i < 5 * hz; i++) {
    if (!i) {
      sim.input.z = Math.cos(angle)
      sim.input.x = Math.sin(angle)
      sim.input.run = fast
    }
    const paused = pause && i >= pause && i < pause + hz
    if (pause && i >= pause) sim.input.z = paused ? 0 : 1
    for (let tick = 0; tick < 120 / hz; tick++) sim.step()
    f.update(c, sim, 1 / hz, 0, false, 0)
    if (c.pos.z < -0.4) continue
    if (c.pos.z > (count - 1) * depth + 0.04) break
    const y = f.bone.hips.getWorldPosition(new THREE.Vector3()).y
    dip += Math.max(0, before - y)
    before = y
    frames++
    const { boots } = f['walk'].stride
    let stands = false
    for (const [j, b] of boots.entries()) {
      const side = j ? 'R' : 'L',
        knee = f.bone[`shin${side}`].quaternion.angleTo(quat)
      if (knee > Math.PI * 0.8) folded++
      if (b.down && !was[j] && b.y > ground + 0.05) {
        plants.push(j)
        last = Math.max(last, Math.round((b.y - ground) / rise))
      }
      was[j] = b.down
      let lowest = Infinity
      for (const p of sole(f, side)) {
        const gap = p.y - ground - Math.max(0, Math.min(count, 1 + Math.floor(p.z / depth))) * rise
        if (b.down && Math.abs(gap) < 0.025) stands = true
        worst = Math.max(worst, -gap)
        lowest = Math.min(lowest, gap)
      }
      if (paused && i >= pause + 0.8 * hz) {
        if (b.down) held++
        resting = Math.max(resting, Math.abs(lowest))
      }
    }
    if (!stands) airborne++
  }
  sim.physics.free()
  return { count, frames, dip, plants, last, airborne, folded, worst, resting, held }
}

test('walking up a real flight, weight passes from boot to boot without hopping or folding the knees shut', () => {
  for (const [rise, depth] of [
    [PLATE, STUD],
    [PLATE, 2 * STUD],
    [2 * PLATE, STUD],
    [BRICK, STUD],
    [BRICK, 2 * STUD],
  ])
    for (const hz of [30, 60])
      for (const fast of [false, true]) {
        const { count, frames, dip, plants, last, airborne, folded, worst } = climb(rise, depth, hz, fast),
          told = `${rise} by ${depth} at ${hz} Hz, fast ${fast}`
        assert.ok(last >= count - 1 && plants.length >= count - 1, `missed treads, ${told}`)
        assert.ok(
          plants.every((j, i) => !i || j !== plants[i - 1]),
          `same boot twice, ${told}`,
        )
        if (rise === PLATE) assert.ok(dip < 0.1, `hips sank ${dip} m in all, ${told}`)
        assert.ok(airborne <= 1, `no supporting sole for ${airborne} of ${frames} frames, ${told}`)
        assert.ok(folded <= 2, `knee folded shut ${folded} times, ${told}`)
        assert.ok(worst < 0.05, `boot inside a step by ${worst} m, ${told}`)
      }
})

test('stopping partway up a flight, both soles settle on the steps and the walk can resume', () => {
  for (const [rise, depth, pause] of [
    [PLATE, STUD, 39],
    [PLATE, 2 * STUD, 53],
    [2 * PLATE, STUD, 55],
    [BRICK, STUD, 47],
    [BRICK, STUD, 69],
    [BRICK, 2 * STUD, 80],
  ]) {
    const { count, last, held, resting, worst } = climb(rise, depth, 60, false, pause)
    const told = `${rise} by ${depth}, stopped at ${pause}`
    assert.ok(worst < 0.05, `boot caught the edge by ${worst} m, ${told}`)
    assert.ok(held === 24, `boots kept moving while stopped, ${told}`)
    assert.ok(resting < 0.025, `sole missed tread by ${resting}, ${told}`)
    assert.ok(last >= count - 1, `could not start again, ${told}`)
  }
})

test('a boot brought up diagonally clears the near corner of a full brick', () => {
  for (const angle of [-0.21, 0.21]) {
    const { count, last, airborne, worst } = climb(BRICK, 2 * STUD, 60, true, 0, angle)
    assert.ok(last >= count - 1 && airborne <= 1, `lost support for ${airborne} frames at ${angle}`)
    assert.ok(worst < 0.05, `toe caught the edge by ${worst} m at ${angle}`)
  }
})

test('a runner puts a boot in a shallow dip before reaching up the far side', () => {
  const moving = boot(),
    carrying = boot(),
    hips = { x: 0, y: 0, z: 0, yaw: 0, robe: false },
    lane = { x: 0, z: 0, wx: 0, wz: -1 },
    ground = (_x: number, z: number) => (z > -0.26 ? 0 : z > -0.96 ? -PLATE : z > -1.66 ? 0 : 2 * PLATE)
  moving.z = 0.45
  assert.ok(planSteps(moving, carrying, hips, lane, ground, 7.4, 2, 1))
  assert.ok(moving.to.z < -0.26 && moving.to.z > -0.96)
  assert.equal(moving.to.y, -PLATE)
})

/** How far a knee is bent, in degrees. Backward is less than nothing. */
function bend(f: ReturnType<typeof walker>['f'], side: 'L' | 'R') {
  const { x, w } = f.bone[`shin${side}`].quaternion
  return THREE.MathUtils.radToDeg(-2 * Math.atan(x / w))
}

// The same figure in the yard, on the hill west of the road, and turning downhill over its edges.
test('the knees stay bent the right way across uneven ground, even through a falling step, and bend freely again on the flat', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain, input } = sim
  for (const route of ['hill', 'turn', 'yard']) {
    const { f } = walker(),
      turn = route === 'turn',
      yard = route === 'yard',
      x = yard ? -11.05 : -158.55,
      z = yard ? 6.65 : 10.85
    terrain.ensure(x, z, 32)
    c.teleport(new THREE.Vector3(x, terrain.heightAt(x, z) + 0.05, z))
    c.yaw = 0
    let least = Infinity,
      most = 0,
      air = 0,
      swing = 0
    for (let i = -48; i < 124; i++) {
      input.x = turn && i >= 49 && i < 99 ? 1 : 0
      input.z = i < 0 || (turn && i >= 66 && i < 86) ? 0 : turn && i >= 86 ? 1 : -1
      if (input.x && input.z) {
        input.x *= Math.SQRT1_2
        input.z *= Math.SQRT1_2
      }
      sim.step()
      sim.step()
      f.update(c, sim, 1 / 60, 0, false, 0)
      if (i < 15) continue
      const { legL, legR } = f.bone,
        bends = [bend(f, 'L'), bend(f, 'R')]
      least = Math.min(least, ...bends)
      most = Math.max(most, ...bends)
      swing = Math.max(swing, legL.quaternion.angleTo(legR.quaternion))
      if (!c.grounded) air++
    }
    assert.ok(swing > 0.5, 'the legs must still swing on the ' + route)
    if (turn) assert.ok(air > 0, 'take at least one step down off the edge')
    if (yard) assert.ok(most > 57, 'the ordinary walk on flat tiles keeps its knees')
    else assert.ok(least > 12 && most < 150, `the knees bent from ${least} to ${most} degrees on the ${route}`)
  }
  sim.physics.free()
})

test('over a slope and a small rock the soles keep to the ground, and neither boots nor hips are thrown about', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain, input } = sim,
    ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  c.pace = 0.33
  // Where it goes, how far the nearer sole is from the ground on average, how deep one gets into it, and the hips' greatest step a frame.
  for (const [name, x, z, dx, dz, long, near, deep, step] of [
    ['up the slope', -158.55, 10.85, 0, -1, 2.2, 0.001, 0.002, 0.03],
    ['down the slope', -158.55, 4, 0, 1, 1.6, 0.001, 0.002, 0.014],
    ['over the rock', -71.65, -62.65, 1, 0, 5, 0.01, 0.002, 0.076],
  ] as const) {
    const { f } = walker()
    input.x = input.z = 0
    terrain.ensure(x, z, 32)
    c.teleport(new THREE.Vector3(x, terrain.heightAt(x, z) + 0.05, z))
    c.vel.set(0, 0, 0)
    c.yaw = Math.atan2(-dx, -dz)
    const were = [new THREE.Vector3(), new THREE.Vector3()],
      gone = [0, 0]
    let frames = 0,
      off = 0,
      into = 0,
      rose = 0,
      slid = 0,
      went = 0,
      high = NaN
    for (let i = -40; Math.abs(c.pos.x - x) + Math.abs(c.pos.z - z) < long; i++) {
      assert.ok(i < 600, 'stuck on the way ' + name)
      if (!i) Object.assign(input, { x: dx, z: dz })
      sim.step()
      sim.step()
      f.update(c, sim, 1 / 60, 0, false, 0)
      f.root.updateMatrixWorld(true)
      const { y } = f.root.position,
        hips = f.bone.hips.getWorldPosition(new THREE.Vector3()).y,
        // Off the rough ground it is the ordinary walk.
        rough = i > 0 && f['walk']['hills']['blend'] === 1,
        gaps = (['L', 'R'] as const).map(side =>
          Math.min(
            ...sole(f, side).map(p => {
              Object.assign(ray.origin, { x: p.x, y: y + 0.7, z: p.z })
              const hit = sim.physics.castRay(ray, 3, true, 8, undefined, undefined, undefined, o => {
                return !sim.build.figures.has(o.handle)
              })
              return p.y - y - 0.7 + (hit?.timeOfImpact ?? 3)
            }),
          ),
        )
      for (const [j, side] of (['L', 'R'] as const).entries()) {
        const at = f.bone[`boot${side}`].getWorldPosition(new THREE.Vector3()),
          ahead = (at.x - f.root.position.x) * dx + (at.z - f.root.position.z) * dz
        // On the ground, and left behind by the hips.
        if (rough && high && ahead < gone[j] && gaps[j] < 0.02) {
          slid += Math.hypot(at.x - were[j].x, at.z - were[j].z)
          went += Math.hypot(c.vel.x, c.vel.z) / 60
        }
        were[j].copy(at)
        gone[j] = ahead
      }
      if (rough) {
        frames++
        off += Math.abs(Math.min(...gaps))
        into = Math.max(into, -Math.min(...gaps))
        if (high) rose = Math.max(rose, Math.abs(hips - high))
      }
      high = rough ? hips : NaN
    }
    assert.ok(frames > 30, 'rough ground ' + name)
    assert.ok(off / frames < near, `the nearer sole was ${off / frames} m from the ground, ${name}`)
    assert.ok(into < deep, `a sole went ${into} m into the ground, ${name}`)
    assert.ok(rose < step, `the hips jumped by ${rose} m, ${name}`)
    // Of a boot that rolls over its toe the ankle still goes on. tests/figure-hills.test.ts looks at the sole.
    assert.ok(slid < 0.4 * went, `the boots slid ${slid} m of ${went} m, ${name}`)
  }
  c.pace = 1
  sim.physics.free()
})
