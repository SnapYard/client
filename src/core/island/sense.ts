import { lightOf } from '../models.ts'
import { ISLAND } from './form.ts'
import { roadGap } from './road-gap.ts'
import type { Island } from './spec.ts'

type Say = (problem: string) => void
/** Meters from the middle that an eagle can be counted on to reach. It turns back at 250. */
const FLIGHT = 240

/** The ground, the road, what stands on it, the pier and the sand. */
function land(i: Island, say: Say) {
  const last = i.ground.at(-1)!
  if (Object.keys(last).length > 1) say('the last ground rule should only name a ground, so that every place gets one')
  if (roadGap(i.road) < 26) say('road comes closer than 26 m to the middle, where the building yard is')
  if (i.gates?.length && !i.road.length) say('gates need a road to stand over')
  if (!i.battle)
    for (const b of i.buildings ?? [])
      if (Math.max(Math.abs(b.x), Math.abs(b.z)) < 21)
        say(`the ${b.kind} at ${b.x}, ${b.z} stands on the building yard`)
  if (i.sanctuary) {
    if (!i.pier) say('a mountain across the water needs a pier')
    if (Math.max(...i.sanctuary.at.map(Math.abs)) < 370) say('a sanctuary must stand out at sea')
  }
  if (i.pier && (!i.heights.coast || i.battle || i.match || i.football))
    say('a pier needs a building island with a coast')
  if (i.worms && !i.soft) say('worms need soft: say where the deep sand is')
  if ((i.heights.dunes || i.soft?.loose) && !i.heights.loose) say('dunes and soft sand need heights.loose')
  if (!i.heights.coast && !i.colors.beyond)
    say('an island with no coast needs colors.beyond for the land outside the map')
}

/** The runs on eagles and worms, and where eagles fly. */
function rides(i: Island, say: Say) {
  for (const c of i.courses ?? []) {
    if (!(c.ride === 'eagle' ? i.eagles : i.worms))
      say(`the course ${c.name} needs ${c.ride === 'eagle' ? 'eagles' : 'worms'} to ride`)
    if (Math.max(Math.abs(c.board.x), Math.abs(c.board.z)) < 19)
      say(`the board for ${c.name} stands on the building yard`)
    c.gates.forEach(([x, , z], n) => {
      const p = c.gates[n - 1]
      if (p && Math.hypot(x - p[0], z - p[2]) < 30) say(`gates ${n} and ${n + 1} of ${c.name} are closer than 30 m`)
    })
  }
  for (const [x, , z] of [
    ...(i.eagles ?? []).flatMap(e => e.path),
    ...(i.courses ?? []).flatMap(c => (c.ride === 'eagle' ? c.gates : [])),
  ])
    if (Math.hypot(x, z) > FLIGHT) say(`${x}, ${z} is more than ${FLIGHT} m from the middle, where eagles turn back`)
}

/** Landmarks that have baked light, which is made for one place. */
function baked(i: Island, say: Say) {
  const lit = new Set<string>()
  for (const a of i.landmarks ?? []) {
    const light = lightOf(a.kind)
    if (!light) continue
    if (light.at !== i.id || lit.has(a.kind) || (a.scale ?? 1) !== 1)
      say(`${a.kind} has baked light for a single site at full size on ${light.at}`)
    lit.add(a.kind)
  }
}

/** Games that need an island to themselves. */
function games(i: Island, say: Say) {
  if (
    i.engineering &&
    (!i.heights.coast ||
      i.match ||
      i.battle ||
      i.football ||
      i.courses ||
      i.pier ||
      i.worms ||
      i.eagles ||
      i.buildings?.length ||
      i.gates?.length ||
      i.vehicles.pit)
  )
    say('engineering needs a coast and clear sites for the workshops')
  if (i.football) {
    if (i.football.quarter !== undefined && ![0, 180, 300].includes(i.football.quarter))
      say('football quarters last three or five minutes')
    if (!Number.isInteger(i.football.drives)) say('football needs a whole number of drives')
    if (i.match || i.battle || i.courses || i.buildings?.length || i.road.length)
      say('football needs the island to itself')
  }
  if (i.match && i.battle) say('an island can be for a match or a battle, not both')
}

/** A battle, of each kind. */
function battle(i: Island, say: Say) {
  const b = i.battle,
    spots = [...(b?.contest ? [b.contest.flag, ...b.contest.homes, ...b.contest.camps] : [])]
  if (b && !b.contest && !(b.gates && b.waves && b.rest)) say('a battle against a horde needs gates, waves and rest')
  if (b?.gatehouses && (b.beacon || b.contest || !b.gates?.length)) say('gatehouses need horde gates in an open arena')
  if (b?.gatehouses && b.gates?.some(([x, z]) => Math.hypot(x - b.start[0], z - b.start[1]) < 31))
    say('leave at least 31 m from the heroes to each gatehouse')
  if (b?.contest && (b.beacon || b.gates))
    say('a contest is between players, so it has no beacon and no gates for a horde')
  if (b?.contest && b.contest.homes.length !== b.contest.camps.length) say('a contest needs as many camps as homes')
  if (b && (b.gate || b.ladders || b.sites) && !b.beacon)
    say('a battle with a gate, ladders or sites needs a beacon to defend')
  if (b?.beacon || b?.contest || b?.gatehouses) {
    const f = b.field
    if (!f || f[2] - f[0] < 20 || f[3] - f[1] < 20 || f[2] - f[0] > 220 || f[3] - f[1] > 220)
      say('battle.field should be the corners of the battlefield, x, z, x, z, from 20 to 220 m each way')
    else
      for (const [x, z] of [b.start, ...(b.beacon ? [b.beacon] : []), ...(b.gates ?? []), ...spots])
        if (x < f[0] || x > f[2] || z < f[1] || z > f[3]) say(`${x}, ${z} is outside battle.field`)
  }
}

/** Islets, and the plots of a match. */
function plots(i: Island, say: Say) {
  if (i.heights.isles && !i.heights.coast) say('islets need heights.coast, for the sea around them')
  for (const [x, z] of i.match?.plots ?? [])
    if ([x, z].some(v => Math.abs(v / 0.35 - Math.round(v / 0.35)) > 1e-6))
      say(`the plot at ${x}, ${z} is off the stud grid: use whole multiples of 0.35`)
}

/** Everything wrong with an island file, in plain words. Empty when it is fine. Safe to give anything, from anyone. */
export function checkIsland(v: unknown): string[] {
  const out: string[] = []
  ISLAND(v, '', p => out.push(p))
  if (out.length) return out
  const i = v as Island
  for (const rule of [land, rides, baked, games, battle, plots]) rule(i, p => out.push(p))
  return out
}
