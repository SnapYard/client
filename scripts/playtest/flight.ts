// A diagnostic for new courses. Fly the real Eagle, with the real course clock deciding which gates count.
import { Vector3 } from 'three'
import { Courses, RING, type Course, type Gate } from '../../src/core/course.ts'
import { Eagle, roostAt, type Roost } from '../../src/core/eagle.ts'
import type { Island } from '../../src/core/island.ts'
import { Terrain } from '../../src/core/terrain.ts'

/** The two arcs have the same ground underneath. The lower one decides clearance.
 * Include both ends and the bottom, plus the slopes a check at three points can miss. */
export function rimGap(ground: Pick<Terrain, 'heightAt'>, gate: Gate) {
  const { at, way } = gate
  let gap = Infinity
  for (let j = -100; j <= 100; j++) {
    const s = j / 100,
      x = at.x + way.z * s * RING,
      z = at.z - way.x * s * RING,
      y = at.y - RING * Math.sqrt(1 - s * s)
    gap = Math.min(gap, y - Math.max(0, ground.heightAt(x, z)))
  }
  return gap
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v))
const delays = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3]
type Path = NonNullable<Island['eagles']>[number]['path']

// Begin on the eagle's own path. Boarding is a separate test for a player.
function fly(t: Terrain, path: Path, index: number, boost: boolean, delay: number) {
  const dt = 1 / 120,
    eagle = new Eagle(t, path),
    clock = new Courses(t),
    course = clock.list[index],
    inputs: Roost = {
      eagle,
      x: 0,
      z: -1.7,
      riding: true,
      since: 0,
      steer: 0,
      dive: 0,
      hurry: false,
      scramble: false,
      heading: 0,
    },
    rider = {
      pos: new Vector3(),
      prev: new Vector3(),
      vel: eagle.vel,
      yaw: 0,
      grounded: true,
      swimming: false,
      flying: false,
      gliding: false,
      nose: 0,
      bank: 0,
      normal: new Vector3(),
      landed: 0,
      seat: null,
      roost: inputs,
      perch: null,
    }
  for (let i = 0; i < 120 * delay; ++i) eagle.step(dt)
  eagle.rider = inputs
  let near = Infinity
  for (let step = 0; step < 180 * 120; ++step) {
    const n = clock.run?.next ?? 0,
      goal = course.gates[n].at,
      pos = eagle.pos,
      yaw = Math.atan2(pos.x - goal.x, pos.z - goal.z) - eagle.yaw,
      turn = Math.atan2(Math.sin(yaw), Math.cos(yaw)),
      distance = Math.hypot(pos.x - goal.x, pos.z - goal.z)
    inputs.steer = clamp(-turn * 2.5)
    inputs.dive = clamp(((pos.y - goal.y) * 2.4) / Math.max(12, distance))
    inputs.hurry = boost && Math.abs(turn) < 0.15
    eagle.step(dt)
    roostAt(inputs, rider.pos, rider.normal)
    clock.step(dt, rider)
    const crossing = clock.news.shift()
    if (crossing) {
      if (crossing.course !== course) return 'entered another course'
      if (crossing.type === 'finish') return crossing.time
      if (crossing.type === 'start' && n) return 'crossed the start again'
      near = Infinity
    } else {
      near = Math.min(near, distance)
      if (distance > near + 28 && step > 120) return 'missed ring ' + (n + 1)
    }
  }
  return 'timed out at ring ' + ((clock.run?.next ?? 0) + 1)
}

function trials(t: Terrain, index: number, path: Path, boost: boolean) {
  const times: number[] = [],
    misses = new Map<string, number>()
  for (const delay of delays) {
    const result = fly(t, path, index, boost, delay)
    if (typeof result === 'number') times.push(result)
    else misses.set(result, (misses.get(result) ?? 0) + 1)
  }
  return {
    boost,
    finishes: times.length,
    attempts: delays.length,
    fastest: times.length ? Math.min(...times) : null,
    misses,
  }
}

function inspect(t: Terrain, course: Course, index: number) {
  const gaps = course.gates.map(g => rimGap(t, g))
  const birds = (t.island.eagles ?? []).map(({ path }) => [trials(t, index, path, false), trials(t, index, path, true)])
  return { name: course.spec.name, gaps, birds }
}

export function flights(island: Island) {
  const t = new Terrain(island)
  return new Courses(t).list.flatMap((course, index) =>
    course.spec.ride === 'eagle' ? [inspect(t, course, index)] : [],
  )
}

/** A miss is evidence about this pilot, never a verdict about everyone who plays. */
export function reportFlights(island: Island, log = console.log) {
  const checks = flights(island)
  if (!checks.length) throw Error('No eagle course on ' + island.name)
  let passed = true
  for (const { name, gaps, birds } of checks) {
    log(name + ' — gap above land or water, in meters (201 samples per ring)')
    gaps.forEach((gap, i) =>
      log('  Ring ' + (i + 1) + '   ' + gap.toFixed(2) + (gap <= 0 ? '   Rim hits the terrain' : '')),
    )
    let finished = false
    for (const [i, runs] of birds.entries()) {
      for (const r of runs) {
        const detail = [...r.misses].map(([why, n]) => n + ' ' + why)
        if (r.fastest !== null) detail.unshift('best ' + r.fastest.toFixed(2) + ' s')
        log(
          '  Eagle ' +
            (i + 1) +
            (r.boost ? ' boost ' : ' cruise ') +
            r.finishes +
            '/' +
            r.attempts +
            '   ' +
            detail.join(', '),
        )
        if (r.finishes) finished = true
      }
    }
    if (!gaps.every(g => g > 0)) {
      log('Move the affected rings up or away from the slope. Check the adjacent rings too.')
      passed = false
    }
    if (!finished) {
      log('No simulated finish. Check the approach to the first missed ring, its height and the room to turn.')
      passed = false
    }
  }
  log('This pilot starts mounted and aims at each center. Try boarding, missing and rejoining in the game.')
  return passed
}
