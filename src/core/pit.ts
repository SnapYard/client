import type { Sim } from './sim.ts'
import { layer, placer } from './starter.ts'
import { def } from './catalog.ts'
import type { Part } from './build.ts'
import { piecesOf, putUp, puzzleKey, standing } from './puzzles.ts'
import { PLATE, STUD } from './units.ts'

export const GARAGE_CENTERS = { rally: [-30, -10], outpost: [-22] }
export const GATE_X = -4
type Put = ReturnType<typeof layer>

/** The same frame holds either one open desert hangar or two racing bays. */
export function garage(put: Put, desert: boolean) {
  const bays = desert ? GARAGE_CENTERS.outpost : GARAGE_CENTERS.rally,
    ends = [bays[0] - 10, ...bays.map(x => x + 10)],
    accent = desert ? 'Orange' : 'Red',
    trim = desert ? 'Teal' : 'Blue'
  // Front and back. The opening is eighteen studs wide and eight bricks high.
  for (const z of [31, 45]) {
    for (const x of ends) put('pit-post', accent, x, 0, z, z === 31 ? 0 : 4)
    for (const x of bays) {
      if (z === 45) {
        for (const offset of [-6, 0, 6]) put('pit-panel', desert ? 'Tan' : 'White', x + offset, 0, z, 4)
      } else if (!desert) {
        put('pit-shutter', x === bays[0] ? trim : 'Dark Gray', x, 0, z)
      }
      put(z === 31 ? 'pit-sign' : 'pit-beam', accent, x, 24, z, z === 31 ? 0 : 4)
    }
  }
  for (const x of [ends[0], ends[ends.length - 1]]) {
    for (const z of [35, 41]) {
      put('pit-panel', desert ? 'Tan' : 'White', x, 0, z, x < bays[0] ? 2 : 6)
      put('brick-2x6', accent, x, 24, z, 2)
      put('plate-2x6', 'Black', x, 27, z, 2)
    }
  }
  const cover = (height: number) => {
    for (const x of bays)
      for (const dx of [-5, 5])
        for (const z of [34, 42]) put('pit-roof', height === 28 ? 'Navy' : trim, x + dx, height, z)
  }
  cover(28)
  if (!desert) {
    for (const z of [33, 43])
      for (const x of [-36, -28, -20, -12, -4]) put('pit-gallery', trim, x, 30, z, z === 33 ? 0 : 4)
    for (const x of [-39, -1]) put('pit-gallery', trim, x, 30, 38, x < bays[0] ? 2 : 6)
    cover(40)
    put('pit-flag', 'Yellow', -36, 42, 33)
    put('pit-flag', 'Yellow', -4, 42, 33, 4)
  }
  for (const x of bays) {
    put('pit-station', accent, x, 0, 43)
    for (const offset of [-6, 6]) {
      put('pit-tools', offset > 0 ? accent : trim, x + offset, 0, 43)
      put('pit-tools', 'Black', x + offset, 7, 43)
    }
  }
  put('pit-tools', accent, desert ? -10 : -20, 0, 27)
}

/**
 * Puts up what each destination's file says stands there: a repair bay, salvage, the walls of its puzzles. Ordinary pieces, so taking
 * the cargo away or extending the hangar is kept just like a player's build. Those in `done` were put up before: a destination by its
 * id, and each puzzle by `destination/puzzle`, so that one which a destination gets later goes up for whoever had been there already.
 * Says which are there now.
 */
export function stock(sim: Sim, done: readonly string[] = []) {
  const now: string[] = []
  clearOld(sim)
  for (const o of sim.terrain.offshore) {
    const { id } = o.spec
    now.push(id)
    if (!done.includes(id))
      for (const b of o.spec.builds ?? []) {
        // A piece that the land does not reach is left out: `surveyDestination` says so to whoever makes the place.
        const put = layer(sim, o.x + b.x, o.z + b.z, b.plates * PLATE)
        if (b.prefab === 'hangar') garage(put, true)
        for (const [id, color, x, y, z, turn, channel, up] of b.pieces ?? []) {
          const part = put(id, color, x, y, z, turn)
          if (!part) continue
          if (up !== undefined) part.up = up
          if (channel) sim.build.setChannel(part, channel)
        }
      }
    for (const p of o.spec.puzzles ?? []) {
      const name = puzzleKey(o.spec, p.id)
      // A save from before puzzles were noted by name says nothing of the one that stands there. A hoist that has been
      // raised has no rail left to put up: it went up with it.
      if (
        done.includes(name) ||
        (p.kind === 'hoist' && sim.terrain.solved.has(name)) ||
        standing(sim.build, p, o.x, o.z) ||
        putUp(sim.build, p, o.x, o.z)
      )
        now.push(name)
    }
  }
  return now
}

/**
 * Takes away what is left of puzzles that no destination has any more: a world that was saved while one stood has its
 * pieces still, and nobody could ever move them. They go with everything that holds on to them. A puzzle that stands
 * is known by any one of its pieces being where its file puts it.
 */
function clearOld(sim: Sim) {
  const { build } = sim,
    kept = [...build.parts.values()].filter(p => p.kept)
  if (!kept.length) return
  const spot = (id: string, { x, y, z }: { x: number; y: number; z: number }) =>
      `${id}:${Math.round(x * 50)}:${Math.round(y * 50)}:${Math.round(z * 50)}`,
    wanted = new Set(
      sim.terrain.offshore.flatMap(o =>
        (o.spec.puzzles ?? []).flatMap(p => {
          const { back, picture } = piecesOf(p, o.x, o.z)
          return [...back, ...picture].map(({ def, pose }) => spot(def.id, pose.pos))
        }),
      ),
    ),
    seen = new Set<Part>(),
    gone: Part[] = []
  for (const p of kept) {
    if (seen.has(p)) continue
    const all = [...build.mechanism(p.links[0])].map(l => l.part)
    for (const q of all) seen.add(q)
    if (!all.some(q => q.kept && wanted.has(spot(q.def.id, build.worldPose(q.links[0]).pos)))) gone.push(...all)
  }
  if (gone.length) build.carryOff(gone)
}

function start(put: Put) {
  for (const s of [-1, 1]) {
    const x = GATE_X + s * 15
    put('brick-4x4', 'Black', x, 0, -34)
    put('pit-post', 'Blue', x, 3, -34, 4)
    put('pit-signal', 'Black', x, 27, -34, 4)
    put('pit-cone', 'Orange', x, 0, -30)
    put('pit-cone', 'Orange', x, 0, -24)
    put('pit-tires', 'Black', GATE_X + s * 18.5, 0, -33.5)
    put('pit-tires', 'Dark Gray', GATE_X + s * 18.5, 0, -36.5)
  }
  put('pit-start', 'Yellow', GATE_X, 35, -34, 4)
}

function edges(put: Put, desert: boolean) {
  // Keep crossings on all four sides, including a straight run out past the start line.
  function line(x: number, z: number, count: number, turn: number) {
    for (let i = 0; i < count; i++)
      put(
        'pit-rail',
        i % 2 ? (desert ? 'Orange' : 'Red') : 'White',
        x + (turn % 4 ? 0 : 4 * i),
        0,
        z + (turn % 4 ? 4 * i : 0),
        turn,
      )
  }
  for (const s of [-1, 1]) {
    line(46 * s, -42, desert ? 4 : 7, s < 0 ? 6 : 2)
    line(46 * s, 10, desert ? 5 : 9, s < 0 ? 6 : 2)
    if (!desert) line(s < 0 ? -42 : 18, -46, 7, 4)
    put('pit-lamp', desert ? 'Orange' : 'Yellow', 40 * s, 0, 5, s < 0 ? 6 : 2)
  }
  line(18, 46, 7, 0)
}

/** Road grading can lower the back edge by a plate or two. Support the workshop on real plates. */
function onPlatform(sim: Sim): Put {
  const put = placer(sim, 0, 0),
    ground = sim.terrain.heightAt(0, 0)
  function floor(x: number, z: number, w: number, d: number) {
    let top = -Infinity
    for (let i = x - w / 2 + 0.5; i < x + w / 2; i++)
      for (let j = z - d / 2 + 0.5; j < z + d / 2; j++) top = Math.max(top, sim.terrain.heightAt(i * STUD, j * STUD))
    return Math.round((top - ground) / PLATE)
  }
  return (id, color, x, y, z, turn = 0) => {
    if (y === 0) {
      const part = def(id),
        across = turn % 4 === 0,
        w = across ? part.w : part.d,
        d = across ? part.d : part.w
      y = floor(x, z, w, d)
      if (y < 0 && z >= 30 && w % 2 === 0 && d % 2 === 0) {
        for (let i = x - w / 2 + 1; i < x + w / 2; i += 2)
          for (let j = z - d / 2 + 1; j < z + d / 2; j += 2)
            for (let k = floor(i, j, 2, 2); k < 0; k++) put('plate-2x2', 'Dark Gray', i, k, j)
        y = 0
      }
    }
    return put(id, color, x, y, z, turn)
  }
}

/** Starter pieces use the ordinary build grid so they can be taken apart or saved as kits. */
export function buildPit(sim: Sim) {
  const kind = sim.terrain.island.vehicles.pit
  if (!kind) return
  const put = onPlatform(sim),
    desert = kind === 'outpost'
  garage(put, desert)
  if (!desert) start(put)
  edges(put, desert)
  for (const x of desert ? [-31.5, -14.5] : [-42.5, -39.5, -1.5, 1.5]) {
    put('pit-tires', 'Black', x, 0, 26.5)
    if (Math.abs(x) > 31 || x === -1.5) put('pit-tires', 'Dark Gray', x, 6, 26.5)
  }
  for (const x of desert ? [-35, -29, -12] : [-43, -20, -15, 0]) put('pit-cone', 'Orange', x, 0, 23)
}
