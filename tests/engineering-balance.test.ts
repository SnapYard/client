import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { makeTrial, rating } from '../src/core/engineering.ts'
import { blank, contracts, cost, missing, partsStar, valid } from '../src/core/engineering/contracts.ts'
import { kitJobs, type KitJob as Job } from '../src/core/engineering/sites.ts'
import { STEP } from '../src/core/units.ts'
import type { Run } from '../src/core/engineering/test-rig.ts'
import { ashoreTime, boardingTime, buoys, buoyRadius, landing, raftAt } from '../src/core/engineering/channel.ts'
await R.init()

// RIVET_ALL=1 node --test tests/engineering-balance.test.ts runs every legal design.
// Keep CI short: cover every choice in the design space, then run a repeatable
// permutation sample and representative winners that exercise every fitting on the big rigs.
const full = process.env.RIVET_ALL === '1'
const bands: Record<Job, { legal: number; pass: [number, number]; gold: [number, number]; examples?: string[] }> = {
  jump: {
    legal: 13791,
    pass: [58, 83],
    gold: [1, 4],
    examples: ['11111111', '22224002', '32332020', '23423200', '23412300'],
  },
  bridge: { legal: 576, pass: [10, 16], gold: [1, 4], examples: ['123321', '223221'] },
  climb: {
    legal: 5076,
    pass: [24, 44],
    gold: [2, 6],
    examples: ['3143411', '1211200', '2321300', '1232110', '1142402', '2133420', '2122430'],
  },
  egg: { legal: 232, pass: [11, 18], gold: [3, 7] },
  derby: {
    legal: 5076,
    pass: [28, 47],
    gold: [4, 10],
    examples: ['1113412', '2222301', '3331301', '2141422', '1343100', '2343200', '2113431'],
  },
  lift: { legal: 694, pass: [11, 19], gold: [0.8, 4] },
  rescue: { legal: 136, pass: [61, 71], gold: [8, 17] },
  flood: { legal: 632, pass: [28, 38], gold: [2, 6] },
}

function legalDesigns(j: Job) {
  const d = blank(j),
    out: number[][] = []
  function add(i: number) {
    if (i === d.length) {
      if (!missing(j, d)) out.push(d.slice())
      return
    }
    for (let pick = 0; pick <= contracts[j].tray[i].picks.length; pick++) {
      d[i] = pick
      if (valid(j, d)) add(i + 1)
    }
    d[i] = 0
  }
  add(0)
  return out
}

function sample(all: number[][], examples: string[]) {
  let seed = 317
  for (let i = all.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const other = seed % (i + 1)
    const hold = all[other]
    all[other] = all[i]
    all[i] = hold
  }
  return [...examples.map(d => Array.from(d, Number)), ...all.filter(d => !examples.includes(d.join(''))).slice(0, 40)]
}

// Transform each marker into the moving boat's frame. A clear centerline
// alone misses a broadside or the stern cutting a corner during the turn.
function clearChannel(r: Run, bow: boolean) {
  const yaw = Math.atan2(-2 * (r.qx * r.qz + r.qy * r.qw), 1 - 2 * (r.qx * r.qx + r.qy * r.qy))
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  function clearance(p: { x: number; z: number }) {
    const dx = p.x - r.x,
      dz = p.z - r.z
    const right = dx * c + dz * s,
      back = dz * c - dx * s
    return Math.hypot(Math.max(0, Math.abs(right) - 1.42), Math.max(0, back - 3.05, -back - (bow ? 3.33 : 2.45)))
  }
  for (const p of buoys) assert.ok(clearance(p) > buoyRadius, 'hull crosses a channel marker')
  assert.ok(clearance(raftAt(r.stage ? r.t - r.detail : 0)) > 0.9, 'hull crosses the rescue raft')
  if (!r.stage || !r.time) return
  const front = Math.max(-2.45 * c + 1.4 * Math.abs(s), bow ? -3.325 * c + 0.385 * Math.abs(s) : 0)
  const gap = landing.z - r.z - front
  assert.ok(gap >= 0 && gap < 1 && c < -0.74, 'boat must stop bow first within one meter of the pier')
  assert.ok(Math.abs(r.speed) < 0.6)
}

for (const j of kitJobs)
  test('engineering balance for ' + j, t => {
    const limits = bands[j],
      all = legalDesigns(j)
    assert.equal(all.length, limits.legal, 'Kit changed. Recount the designs and check both bonuses.')
    const designs = full || !limits.examples ? all : sample(all, limits.examples)
    const winners = contracts[j].tray.map(slot => slot.picks.map(() => 0))
    let passed = 0,
      lean = 0,
      gold = 0
    for (const d of designs) {
      const test = makeTrial(R, j, d)
      const r = test.run
      try {
        for (let step = 0; step < 30 / STEP && !r.done; step++) {
          test.step()
          if (j === 'rescue' && (step % 3 === 0 || r.done)) clearChannel(r, !!d[4])
        }
        if (j === 'rescue') {
          assert.equal(r.pass, !!r.stage && r.time <= 16 + STEP * 0.5 && r.peak < 12)
          if (r.stage) {
            assert.ok(r.time > r.detail + boardingTime && r.t - r.time >= ashoreTime)
            assert.equal(r.measure, 0)
          }
        }
        if (j === 'lift' && !r.pass) {
          assert.ok(r.t - r.time > 0.36 && r.t - r.time < 4.5)
          assert.ok(
            r.y < 0.12 && Math.abs(r.speed) < 0.12 && r.detail === 0,
            'the cut-out must bring the pallet to rest',
          )
        }
        if (j === 'flood' && !r.pass) assert.ok(r.measure < -0.017, 'show the flooded rim in the last frame')
        if (j === 'egg' && d[4]) assert.ok(r.detail >= 1.05, 'a deployed canopy must settle before the result')
        if (j === 'egg' && !r.pass) {
          assert.ok(r.t - r.time > 0.4)
          assert.ok(r.y < 1.1 && Math.abs(r.speed) < 0.2)
        }
        assert.ok(
          r.done && Number.isFinite(r.t + r.x + r.y + r.z + r.peak + r.measure),
          j + ' ' + d + ' did not settle',
        )
        if (r.pass) {
          passed++
          if (partsStar(j, cost(j, d))) lean++
        }
        if (rating(j, d, r) === 3) {
          gold++
          for (const [i, pick] of d.entries()) if (pick) winners[i][pick - 1]++
        }
      } finally {
        test.dispose()
      }
    }
    const counts = `${j} • ${passed} pass, ${lean} parts stars, ${gold} three stars • ${designs.length} / ${all.length} legal`
    t.diagnostic(counts)
    assert.ok(gold >= 2 && passed > gold && passed < designs.length, counts)
    if (j !== 'bridge' && j !== 'lift')
      for (const [i, socket] of contracts[j].tray.entries())
        for (const [n, part] of socket.picks.entries())
          assert.ok(winners[i][n], j + ' / ' + socket.name + ' / ' + part.name + ' never earns three stars')
    if (designs === all) {
      // Only the full sweep is representative. The quick sample deliberately includes winners.
      assert.ok(lean >= 0.3 * passed && lean <= 0.75 * passed, counts)
      for (const [n, [low, high]] of [
        [passed, limits.pass],
        [gold, limits.gold],
      ] as const)
        assert.ok(100 * n >= low * designs.length && 100 * n <= high * designs.length, counts)
    } else {
      const [low, high] = limits.pass
      const rate = (100 * passed) / designs.length
      assert.ok(rate >= low - 10 && rate <= high + 10 && gold <= (limits.examples?.length ?? 0) + 7, counts)
    }
  })
