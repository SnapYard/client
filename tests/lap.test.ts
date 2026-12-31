import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { q4, v3 } from '../src/core/build.ts'
import { Sim } from '../src/core/sim.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Terrain } from '../src/core/terrain.ts'
import { buildRoadster } from '../src/core/starter.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()
for (const world of ISLANDS.filter(i => i.road.length))
  test(`an off-road roadster laps the road on ${world.name} without falling apart`, () => {
    const sim = new Sim(RAPIER, new Terrain(world)),
      car = buildRoadster(sim, 0, -4, { wheel: 'wheel-offroad' }),
      road = sim.terrain.road,
      n = road.length
    sim.build.release(car.seat.links[0])
    const body = car.seat.links[0].group.body,
      p = road[0],
      q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-p.tx, -p.tz))
    body.setRotation(q, true)
    body.setTranslation(
      v3(body.localCom())
        .setY(0)
        .applyQuaternion(q)
        .negate()
        .add(new Vector3(p.x, p.y - 2.6, p.z)),
      true,
    )
    let broken = 0,
      worst = 1,
      top = 0,
      at = 0,
      done = 0,
      off = 0
    sim.build.listeners.push(e => {
      if (e.type === 'break') {
        broken++
        console.log(
          `  lost ${e.part.def.id} at ${sim.time.toFixed(1)} s, ${done} points in, ${e.force?.toFixed(0)} N s`,
        )
      }
    })
    const c = drive(sim, car.seat)
    run(sim, 100, t => {
      if (done >= n) {
        c.throttle = 0
        c.brake = true
        return
      }
      const m = sim.vehicles.machineOf(car.seat)!,
        pos = sim.build.worldPose(car.seat.links[0]).pos
      while (
        Math.hypot(road[(at + 1) % n].x - pos.x, road[(at + 1) % n].z - pos.z) <
        Math.hypot(road[at].x - pos.x, road[at].z - pos.z)
      ) {
        at = (at + 1) % n
        done++
      }
      const look = road[(at + 5 + Math.round(m.speed * 0.45)) % n],
        f = new Vector3(0, 0, -1).applyQuaternion(q4(body.rotation()))
      const want = Math.atan2(look.x - pos.x, -(look.z - pos.z)),
        have = Math.atan2(f.x, -f.z),
        e = Math.atan2(Math.sin(want - have), Math.cos(want - have))
      c.steer = Math.max(-1, Math.min(1, e * 3))
      c.throttle = m.speed < 17 - Math.min(9, Math.abs(e) * 24) ? 1 : 0
      if (t > 2) {
        worst = Math.min(worst, upright(car.seat))
        top = Math.max(top, m.speed)
        off = Math.max(off, Math.hypot(road[at].x - pos.x, road[at].z - pos.z))
      }
    })
    console.log(
      `  ${((done / n) * 100).toFixed(0)}% of a lap, top ${(top * 3.6).toFixed(0)} km/h, widest ${off.toFixed(1)} m from center, min upright ${worst.toFixed(2)}, ${broken} parts lost`,
    )
    assert.ok(
      done >= n * 0.98 && broken === 0 && worst > 0.85,
      `${world.name}: the car should get around the road in 100 seconds, upright and whole. It did ${((done / n) * 100).toFixed(0)}% of the lap, ${broken} parts lost, upright ${worst.toFixed(2)} (more than 0.85 is wanted). Make \`road\` in islands/${world.id}.json shorter, or its bends and hills gentler: the road is ${sim.terrain.roadLength.toFixed(0)} m long`,
    )
  })
