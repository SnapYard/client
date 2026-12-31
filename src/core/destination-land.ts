/** The second half of checking a destination: its land is made, and everything on it is looked at where it stands. */
import { def } from './catalog.ts'
import type { Destination, FindSpec } from './destination.ts'
import { isDry, ISLANDS } from './island.ts'
import { landOf, type Land } from './land.ts'
import { TALK } from './people.ts'
import { TILE } from './terrain/grid.ts'
import { LANE, Offshore, slip } from './terrain/offshore.ts'
import { FAR } from './terrain/sand.ts'
import { wallOf, type HoistSpec, type WallSpec } from './puzzles.ts'
import { railOf } from './puzzles/hoist.ts'
import { coastSites, siteBounds } from './terrain/sites.ts'
import { PLATE, STUD } from './units.ts'
import { BACK, GIRTH } from './worm-body.ts'

type High = (x: number, z: number) => number
/** How far each way from where its head rests a worm's lane should be level, and be soft enough to leave by. */
const LEVEL = 30,
  LEAVE = 80
const m = (n: number) => `${Math.round(n * 100) / 100} m`

/** How the pier stands in the water. */
function atSea(d: Destination, o: Offshore, high: High, out: string[]) {
  const p = o.pier
  if (p && d.pier) {
    // Past the strip that the pier levels for itself.
    const foot = high(d.pier.at[0] - 30 * p.out, d.pier.at[1])
    if (foot < 0.2) out.push(`pier: there is no land 30 m in from it. Move it, or put a flat there`)
    for (const port of [false, true]) {
      const berth = slip(p, port),
        deep = o.height(berth.x, berth.z)
      if (deep > -1.4)
        out.push(
          `pier: ${deep > 0 ? `beside it is land, ${m(deep)} above the sea` : `the water beside it is only ${m(-deep)} deep`}. A boat needs 1.4 m of water: move the pier out`,
        )
    }
  }
}
/** The floor under a place, in meters: the land, or the top of whatever is built on it there up to `under`. */
function floorAt(d: Destination, high: High, x: number, z: number, under: number) {
  let top = high(x, z)
  for (const s of d.sites ?? []) {
    const { kind, y = high(s.x, s.z), scale = 1, turn = 0 } = s,
      [a, b] = [Math.cos(turn), Math.sin(turn)],
      [dx, dz] = [(x - s.x) / scale, (z - s.z) / scale],
      [u, v] = [dx * a - dz * b, dx * b + dz * a]
    siteBounds({ key: kind, x: s.x, y, z: s.z, scale, yaw: turn }, (bx, by, bz, hx, hy, hz) => {
      const here = y + (by + hy) * scale
      if (Math.abs(u - bx) < hx && Math.abs(v - bz) < hz && here <= under && here > top) top = here
    })
  }
  return top
}
/** Whether a ship that waits in a berth has the water for it, or a build its floor, and lies beside its gangway. */
function inBerth(d: Destination, f: FindSpec, high: High, out: string[]) {
  const { berth, build } = f
  if (!berth || !build) return
  const box = [Infinity, -Infinity, Infinity, -Infinity]
  let deep = 0.6
  for (const [id, , x, , z, turn = 0] of build.pieces) {
    const p = def(id),
      [w, d] = turn % 4 === 2 ? [p.d, p.w] : [p.w, p.d]
    if (p.jack) continue
    deep = Math.max(deep, p.p?.draft ?? 0)
    box[0] = Math.min(box[0], x - w / 2)
    box[1] = Math.max(box[1], x + w / 2)
    box[2] = Math.min(box[2], z - d / 2)
    box[3] = Math.max(box[3], z + d / 2)
  }
  const half = [box[1] - box[0], box[3] - box[2]].map(n => (n * STUD) / 2),
    [hx, hz] = /north|south/.test(berth.bow) ? half : half.reverse(),
    [x, z] = berth.at
  let least = Infinity
  for (let i = -1; i <= 1; i += 0.1)
    for (let j = -1; j <= 1; j += 0.1) least = Math.min(least, -high(x + i * hx, z + j * hz))
  const { floor } = berth
  if (floor !== undefined) {
    // It stands where the file says, so there has to be a floor at that height under the middle of it, and no ground above it.
    const top = floorAt(d, high, x, z, floor + 0.3)
    if (Math.abs(top - floor) > 0.08)
      out.push(`the floor under ${f.id} is ${m(top)} high, and its berth says ${m(floor)}: give it floor ${m(top)}`)
    else if (-least > floor + 0.05)
      out.push(
        `the berth of ${f.id} runs into the ground, which is ${m(-least)} high under ${build.name}: move it, or level it`,
      )
  } else if (least <= 0) out.push(`the berth of ${f.id} runs onto land: move it, or dig it out`)
  else if (least < deep + 0.1)
    out.push(
      `the berth of ${f.id} is ${m(least)} deep, and ${build.name} needs ${m(deep + 0.1)}: move it, or dig it out`,
    )
  const away = Math.hypot(Math.max(0, Math.abs(f.at[0] - x) - hx), Math.max(0, Math.abs(f.at[2] - z) - hz))
  if (away < 0.5 || away > 8)
    out.push(
      floor === undefined
        ? `the find ${f.id} is ${m(away)} from the side of its ship: put it on the quay beside it, up to 8 m away`
        : `the find ${f.id} is ${m(away)} from ${build.name}: put it just clear of it, up to 8 m away`,
    )
}
/** Whether a worm can lie up at the landing and leave again, and whether you can step off it there. */
function inSand(d: Destination, o: Offshore, land: Land, out: string[]) {
  const l = o.landing
  if (!l) return
  const { mark } = l
  const soft = (x: number, z: number) => {
    const k = o.index(x, z)
    if (k >= 0) return o.soft[k] === 1
    return Math.max(Math.abs(x), Math.abs(z)) < FAR - 30 && land.mesa(x, z) < 0.05
  }
  const across = [-GIRTH, -GIRTH / 2, 0, GIRTH / 2, GIRTH]
  /** The first place that is not soft on this stretch of the lane, north to south. */
  const hard = (from: number, to: number) => {
    for (let z = from; z <= to; z += TILE)
      for (const x of across) if (!soft(mark.x + x, mark.z + z)) return [mark.x + x - o.x, mark.z + z - o.z]
    return null
  }
  const spot = hard(-LEVEL, LEVEL)
  if (spot)
    out.push(
      `landing: the lane is not all soft sand: ${m(spot[0])}, ${m(spot[1])} is hard. It is ${LANE - GIRTH} to ${LANE + GIRTH} m out from the edge`,
    )
  for (const [way, from, to] of [
    ['north', -LEAVE, -LEVEL],
    ['south', LEVEL, LEAVE],
  ] as const) {
    const stop = hard(from, to)
    if (stop)
      out.push(
        `landing: a worm cannot leave to the ${way}: ${m(stop[0])}, ${m(stop[1])} is hard. It needs ${LEAVE} m of soft sand each way`,
      )
  }
  const at = (z: number) => {
    const k = o.index(mark.x, mark.z + z)
    return k < 0 ? land.height(mark.x, mark.z + z) : o.height(mark.x, mark.z + z)
  }
  inLane(d, o, (x, z) => (o.index(x, z) < 0 ? land.height(x, z) : o.height(x, z)), out)
  let low = Infinity,
    top = -Infinity
  for (let z = -LEVEL; z <= LEVEL; z += TILE) {
    low = Math.min(low, at(z))
    top = Math.max(top, at(z))
  }
  const middle = (low + top) / 2
  if (top - low > 0.6)
    out.push(
      `landing: the lane is not level: ${m(top - low)} between its highest and lowest. Put a flat there, about ${Math.round(middle / PLATE)} plates high`,
    )
  const deck = d.landing!.deck,
    back = at(0) + BACK,
    over = l.y - back
  if (over < -1.5 || over > 1)
    out.push(
      `landing: the deck is ${m(Math.abs(over))} ${over < 0 ? 'below' : 'above'} a worm’s back. It should be ${Math.round(back / PLATE)} plates`,
    )
  const shelf = o.height(l.x - 1.5 * l.out, l.z)
  if (Math.abs(shelf - l.y) > 0.3)
    out.push(
      `landing: the shelf is ${Math.round(shelf / PLATE)} plates high at its edge, and deck says ${deck}. Put a flat there`,
    )
}

/** Everything solid that stands where a worm lies or leaves: the file's own landmarks, then what grows or comes with a shape. */
function inLane(d: Destination, o: Offshore, floor: High, out: string[]) {
  const { mark } = o.landing!,
    own = d.sites?.length ?? 0,
    // Room for whoever is on its back, too.
    top = BACK + 2
  coastSites([], [o], []).forEach((s, n) => {
    const a = Math.cos(s.yaw),
      b = Math.sin(s.yaw)
    let hit = false
    siteBounds(s, (bx, by, bz, hx, hy, hz) => {
      const k = s.scale,
        // From the middle of the lane to the middle of the block, whose own sides point along (a, -b) and (b, a).
        x = s.x + (bx * a + bz * b) * k - mark.x,
        z = s.z + (bz * a - bx * b) * k - mark.z,
        [w, l] = [hx * k, hz * k],
        [ca, sa] = [Math.abs(a), Math.abs(b)],
        ground = floor(mark.x, mark.z + Math.max(-LEAVE, Math.min(LEAVE, z)))
      hit ||=
        Math.abs(x) < GIRTH + w * ca + l * sa &&
        Math.abs(z) < LEAVE + w * sa + l * ca &&
        Math.abs(x * a - z * b) < w + GIRTH * ca + LEAVE * sa &&
        Math.abs(x * b + z * a) < l + GIRTH * sa + LEAVE * ca &&
        s.y + (by + hy) * k > ground &&
        s.y + (by - hy) * k < ground + top
    })
    if (hit)
      out.push(
        `landing: the ${s.key} at ${m(s.x - o.x)}, ${m(s.z - o.z)} stands in the lane${n < own ? '' : ' (it grows there or comes with a shape)'}. Keep ${LANE - GIRTH} to ${LANE + GIRTH} m out from the edge clear, ${LEAVE} m each way`,
      )
  })
}

/** Meters above their feet that somebody can reach the wall of a puzzle at. */
const ARM = 8.5
/** Whether a puzzle can stand where it is, with room for a brick on every stud, and be reached. */
function onWall(d: Destination, o: Offshore, p: WallSpec, out: string[]) {
  const [w, h] = p.size,
    wall = wallOf(p),
    studs = Array.from({ length: w * h }, (_, n) => [(n % w) + 0.5, Math.floor(n / w) + 0.5]),
    points = studs.flatMap(([i, j]) => [0.07, 0.21, 0.5].map(off => wall.spot(i, j, off)))
  const high = (x: number, z: number) => o.height(o.x + x, o.z + z)
  for (const s of d.sites ?? []) {
    const { kind, x, z, y = high(x, z), scale = 1, turn = 0 } = s,
      a = Math.cos(turn),
      b = Math.sin(turn),
      near = points.map(q => {
        const dx = (q.x - x) / scale,
          dz = (q.z - z) / scale
        return [dx * a - dz * b, (q.y - y) / scale, dx * b + dz * a]
      })
    let hit = false
    siteBounds({ key: kind, x, y, z, scale, yaw: turn }, (bx, by, bz, hx, hy, hz) => {
      hit ||= near.some(
        ([u, v, q]) => Math.abs(u - bx) < hx - 0.01 && Math.abs(v - by) < hy - 0.01 && Math.abs(q - bz) < hz - 0.01,
      )
    })
    if (hit) out.push(`the puzzle ${p.id} runs into the ${kind} at ${x}, ${z}`)
  }
  if (points.some(q => high(q.x, q.z) > q.y)) out.push(`the puzzle ${p.id} is partly in the ground`)
  if (p.faces === 'up') {
    // A floor is walked on, so nothing is out of reach. It has to lie on the ground, or it would hang in the air.
    const under = studs.map(([i, j]) => wall.spot(i, j)),
      gap = Math.max(...under.map(q => q.y - high(q.x, q.z))),
      low = Math.min(...under.map(q => high(q.x, q.z)))
    if (gap > 0.05)
      out.push(
        `the puzzle ${p.id} lies ${m(gap)} above the ground. Its plates should be ${Math.round(low / PLATE)}, on a flat of that height`,
      )
    return
  }
  const from = wall.spot(w / 2, 0, 2),
    top = p.plates * PLATE + h * STUD - high(from.x, from.z)
  if (top > ARM)
    out.push(`the puzzle ${p.id} is ${m(top)} high in front of it, and ${ARM} m is as far as anybody reaches`)
}

/** How high above the floor in front of it the rail of a hoist may be: its studs are aimed at from above, and a piece hangs under it. */
const RAIL = [0.6, 1.3]
/** How far a lever keeps from where somebody walks who is spoken to: any nearer, and F at the lever would be theirs. */
const APART = TALK + 0.5
/** How far a place is from the nearest point of a line between two others. */
function fromLine(x: number, z: number, [ax, az]: readonly number[], [bx, bz]: readonly number[]) {
  const dx = bx - ax,
    dz = bz - az,
    k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - k * dx, z - az - k * dz)
}
/** Whether the rail of a hoist can be built on from the floor, and its lever stands on the ground near the thing it raises. */
function onRail(d: Destination, o: Offshore, p: HoistSpec, out: string[]) {
  const rail = railOf(p),
    high = (x: number, z: number) => o.height(o.x + x, o.z + z),
    front = rail.spot(p.rail / 2, 3),
    top = p.plates * PLATE - high(front.x, front.z),
    floor = Math.round((high(front.x, front.z) + 0.98) / PLATE),
    [lx, lz] = [p.at[0] + p.lever[0], p.at[1] + p.lever[1]]
  if (top < RAIL[0] || top > RAIL[1])
    out.push(
      `the rail of the hoist ${p.id} is ${m(top)} above the floor in front of it. Its plates should be about ${floor}: ${RAIL[0]} to ${RAIL[1]} m up`,
    )
  if (Math.abs(high(lx, lz) - high(front.x, front.z)) > 0.5)
    out.push(`the lever of the hoist ${p.id} does not stand on the floor that its rail is built on from`)
  const door = d.doors?.find(q => q.opens === p.id && q.rises)
  if (door && Math.hypot(door.at[0] - front.x, door.at[2] - front.z) > 14)
    out.push(`the hoist ${p.id} is far from the door ${door.id} that it raises: its rail should be on it`)
  for (const who of d.people ?? []) {
    const near = Math.min(...who.walk.map((from, n) => fromLine(lx, lz, from, who.walk[(n + 1) % who.walk.length])))
    if (near < APART)
      out.push(
        `the lever of the hoist ${p.id} stands ${m(near)} from where ${who.name} walks, and F there would speak to them. Keep it ${APART} m away`,
      )
  }
}

/** What stands badly on a destination that has passed `checkDestination`: a find in the air, somebody walking
 * into the sea, a ring on dry land, a worm with nowhere to lie. In plain words, with the number to use instead where
 * there is one. A dry one stands in its island's dunes. */
export function surveyDestination(d: Destination, island = ISLANDS.find(i => i.id === d.world)): string[] {
  const out: string[] = [],
    land = island && isDry(island) ? landOf(island.heights) : null,
    o = new Offshore(d, land ? land.height : undefined),
    high = (x: number, z: number) => o.height(o.x + x, o.z + z)
  /** Off the land: in the sea, or on the sand where worms go. */
  const off = (x: number, z: number) => {
    if (!land) return high(x, z) < 0.1
    const k = o.index(o.x + x, o.z + z)
    return k < 0 || o.soft[k] === 1
  }
  if (land) inSand(d, o, land, out)
  else atSea(d, o, high, out)
  for (const f of d.finds ?? []) {
    inBerth(d, f, high, out)
    const [x, y, z] = f.at,
      ground = high(x, z)
    if (off(x, z)) out.push(`the find ${f.id} is ${land ? 'out on the soft sand' : 'in the sea'}`)
    else if (y < ground + 0.2 || y > ground + 1.5)
      out.push(`the find ${f.id} is ${m(y - ground)} above the ground. Its height should be about ${m(ground + 0.4)}`)
  }
  for (const who of d.people ?? []) {
    const at = who.walk.map(([x, z]) => high(x, z))
    who.walk.forEach(([x, z], n) => {
      const next = at[(n + 1) % at.length]
      if (off(x, z))
        out.push(`${who.name} would walk ${land ? 'out onto the soft sand' : 'into the sea'} at ${x}, ${z}`)
      else if (Math.abs(next - at[n]) > 0.45)
        out.push(`${who.name} has a step of ${m(Math.abs(next - at[n]))} after ${x}, ${z}`)
    })
    who.quest?.rings?.forEach(([x, z, dx, dz], n) => {
      if (high(x, z) > -1.4) out.push(`ring ${n + 1} of ${who.quest!.title} is not over deep water`)
      if (Math.abs(Math.hypot(dx, dz) - 1) > 0.01)
        out.push(`ring ${n + 1} of ${who.quest!.title}: its way through should be 1 long`)
    })
  }
  for (const p of d.puzzles ?? [])
    if (p.kind === 'hoist') onRail(d, o, p, out)
    else onWall(d, o, p, out)
  for (const { id, at } of d.doors ?? []) {
    const [x, y, z] = at,
      ground = high(x, z)
    // At sea a door may stand in the water, on its bed: a gate that keeps boats out.
    if (land && off(x, z)) out.push(`the door ${id} is out on the soft sand`)
    else if (Math.abs(y - ground) > 0.5)
      out.push(
        `the door ${id} is ${m(Math.abs(y - ground))} ${y > ground ? 'above' : 'below'} the ground. Its height should be about ${m(ground)}`,
      )
  }
  for (const [n, b] of (d.builds ?? []).entries()) {
    const spots = b.pieces?.filter(q => q[3] === 0).map(q => [b.x + q[2] * STUD, b.z + q[4] * STUD]) ?? [[b.x, b.z]]
    const off = spots.find(([x, z]) => Math.abs(high(x, z) / PLATE - b.plates) > 0.5)
    if (off) {
      const ground = Math.round(high(off[0], off[1]) / PLATE)
      out.push(
        `builds[${n}]: a build is ${b.plates} plates up, and the ground at ${m(off[0])}, ${m(off[1])} is ${ground}. Give it plates ${ground}. What stands on other pieces goes in their entry, after them`,
      )
    }
  }
  return out
}
