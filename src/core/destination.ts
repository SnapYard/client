/** Checks a destination's file, and says what is wrong with it in plain words. What a file holds is in destination-file.ts. */
import { COLORS, PART_BY_ID, PARTS, type PartDef } from './catalog.ts'
import {
  COLOR,
  each,
  flag,
  list,
  NOISE,
  num,
  one,
  RANGE,
  row,
  said,
  shape,
  text,
  thing,
  WORD,
  type Check,
} from './check.ts'
import { checkPieces } from './destination-builds.ts'
import { REACH, SHORE, type Destination, type FindSpec, type Form } from './destination-file.ts'
import { DESTINATIONS } from './destination-list.ts'
import { isDry, ISLANDS, type Island } from './island.ts'
import { itemOf, paletteOf, slotOf, type SlotId } from './look.ts'
import { findModels, siteKinds } from './models.ts'
import { formerly, provePuzzle } from './puzzles.ts'
import { DOOR } from './terrain/doors.ts'
import { checkHavens, HAVEN } from './terrain/havens.ts'
import { checkRooms, ROOM } from './terrain/rooms.ts'
import { CELL } from './terrain/sand.ts'
import { PLANTED } from './terrain/sites.ts'

export { DESTINATIONS, destinationsOf } from './destination-list.ts'
export * from './destination-file.ts'

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const spot = num(-SHORE, SHORE),
  near = num(-250, 250),
  half = num(1, 100),
  plates = num(-20, 400),
  share = num(0, 1),
  rect = { name: text(20, WORD), x: spot, z: spot, rx: half, rz: half }
const FORMS: Record<Form['shape'], Check> = {
  volcano: shape({
    shape: text(20),
    name: text(20, WORD),
    x: spot,
    z: spot,
    height: num(10, 120),
    rim: num(8, 120),
    crater: num(6, 30),
    foot: num(26, 100),
    'lava?': list(row(num(-7, 7), num(10, 100), num(0.3, 6)), 0, 8),
  }),
  falls: shape({ shape: text(20), name: text(20, WORD), x: spot, z: spot }),
  flat: shape({ shape: text(20), ...rect, blend: num(0.5, 30), plates }),
  ramp: shape({
    shape: text(20),
    ...rect,
    blend: num(0.5, 30),
    from: row(spot, plates),
    to: row(spot, plates),
    'along?': one(['x', 'z']),
  }),
  oval: shape({ shape: text(20), ...rect, plates, 'edge?': row(num(0.5, 3), num(0.1, 2.9)), 'ragged?': num(0, 1) }),
  airstrip: shape({ shape: text(20), ...rect, blend: num(0.5, 30), plates, 'lights?': flag }),
  hill: shape({ shape: text(20), ...rect, height: num(-12, 60) }),
}
const form: Check = (v, at, say) => {
  const kind = thing(v) ? v.shape : undefined
  if (typeof kind !== 'string' || !Object.hasOwn(FORMS, kind))
    say(`${at}.shape should be one of: ${Object.keys(FORMS).join(', ')}`)
  else FORMS[kind as Form['shape']](v, at, say)
}
const either =
  (a: Check, b: Check): Check =>
  (v, at, say) =>
    (thing(v) ? b : a)(v, at, say)
/** What to write in place of the id of a piece that there is not: those with most of its words. */
function likeIt(id: unknown) {
  const words = new Set(
      String(typeof id === 'string' ? id : '')
        .slice(0, 40)
        .toLowerCase()
        .split(/[^a-z0-9]+/),
    ),
    alike = (p: PartDef) => p.id.split('-').filter(w => words.has(w)).length,
    best = PARTS.filter(alike)
      .sort((a, b) => alike(b) - alike(a))
      .slice(0, 12)
  return best.length ? `Like it are: ${best.map(p => p.id).join(', ')}` : 'The ids are in src/core/catalog/'
}
const piece: Check = (v, at, say) => {
  if (!Array.isArray(v) || v.length < 5 || v.length > 8) {
    say(`${at} should be a piece: its id, color, studs east, plates up, studs south, and eighths of a turn`)
    return
  }
  const [id, color, x, y, z, turn = 0, channel, up] = v as unknown[]
  if (channel !== undefined && ![1, 2, 3, 4, 5, 6, 7, 8, 9].includes(channel as number))
    say(`${at}: its channel, ${said(channel)}, should be 1 to 9`)
  if (up !== undefined && typeof up !== 'boolean') say(`${at}: ${said(up)} should be true if it starts switched on`)
  if (typeof id !== 'string' || !PART_BY_ID.has(id)) say(`${at}: there is no piece called ${said(id)}. ${likeIt(id)}`)
  if (typeof color !== 'string' || !COLORS.some(c => c.name === color))
    say(`${at}: there is no color called ${said(color)}. There is: ${COLORS.map(c => c.name).join(', ')}`)
  for (const n of [x, z])
    if (typeof n !== 'number' || Math.abs(n * 2 - Math.round(n * 2)) > 1e-9 || Math.abs(n) > 60)
      say(`${at}: ${said(n)} should be whole or half studs, at most 60`)
  if (!Number.isInteger(y) || (y as number) < 0 || (y as number) > 200) say(`${at}: ${said(y)} should be whole plates`)
  if (![0, 1, 2, 3, 4, 5, 6, 7].includes(turn as number)) say(`${at}: ${said(turn)} should be 0 to 7 eighths of a turn`)
}
/** A note of clothes, `item main second` for each slot. */
export const look: Check = (v, at, say) => {
  if (!thing(v)) {
    say(`${at} should be a group of clothes`)
    return
  }
  for (const [k, words] of Object.entries(v)) {
    const slot = slotOf.get(k as SlotId)
    if (!slot) {
      say(`${at}.${said(k)} is not a part of the figure. There is: ${[...slotOf.keys()].join(', ')}`)
      continue
    }
    const [id, a, b, more] = typeof words === 'string' ? words.split(' ') : []
    if (!id || more !== undefined || !itemOf(slot.id, id)) {
      say(`${at}.${k} should be one of: ${slot.items.map(i => i.id).join(', ')}, then up to two colors`)
      continue
    }
    for (const [dye, second] of [
      [a, false],
      [b, true],
    ] as const)
      if (dye !== undefined && !paletteOf(slot, second).some(d => d.id === dye))
        say(
          `${at}.${k}: there is no color called ${said(dye)} for it. There is: ${paletteOf(slot, second)
            .map(d => d.id)
            .join(', ')}`,
        )
  }
}
const outfit = shape({ name: text(30), look })
const DESTINATION = shape({
  id: text(40, ID),
  name: text(40),
  world: text(40, ID),
  'order?': num(0, 1000),
  at: row(num(-850, 850), num(-850, 850)),
  land: shape({
    base: num(0.5, 20),
    rough: shape({ ...NOISE, height: num(0, 20) }),
    fine: shape({ ...NOISE, height: num(0, 5) }),
    coast: shape({
      radius: num(20, SHORE),
      beach: num(4, 60),
      'stretch?': row(num(0.5, 2), num(0.5, 2)),
      'rough?': num(0, 40),
      'wander?': shape({ ...NOISE, height: num(0, 40) }),
    }),
    'stepped?': num(0, 120),
    forms: list(form, 0, 40),
  }),
  surfaces: each(
    text(20, WORD),
    either(text(7, COLOR), shape({ color: text(7, COLOR), 'glow?': share, 'soft?': flag })),
    2,
    32,
  ),
  ground: list(
    shape({
      ground: text(20, WORD),
      'in?': text(41, /^[a-z][a-zA-Z0-9]*(\.[a-z]+)?$/),
      'over?': share,
      'height?': shape(RANGE),
      'x?': shape(RANGE),
      'z?': shape(RANGE),
      'noise?': list(shape({ ...NOISE, ...RANGE }), 1, 4),
      'wobble?': shape(NOISE),
    }),
    1,
    40,
  ),
  'pier?': shape({ at: row(num(-REACH, REACH), spot), out: num(-1, 1), name: text(30), deck: num(6, 20) }),
  'landing?': shape({ at: row(spot, spot), out: num(-1, 1), name: text(30), deck: plates }),
  'sites?': list(
    shape({
      kind: (v, at, say) => one(siteKinds().filter(k => k !== 'jetty'))(v, at, say),
      x: spot,
      z: spot,
      'y?': num(-8, 120),
      'scale?': num(0.2, 4),
      'turn?': num(-100, 100),
    }),
    0,
    400,
  ),
  'scatter?': shape({
    tries: num(1, 4000),
    height: shape(RANGE),
    'clear?': list(row(spot, spot, half, half), 0, 40),
    plants: list(
      shape({
        on: list(text(20, WORD), 1, 32),
        plant: shape(Object.fromEntries(PLANTED.map(k => [`${k}?`, share]))),
      }),
      1,
      16,
    ),
  }),
  'builds?': list(
    shape({ x: spot, z: spot, plates, 'prefab?': one(['hangar']), 'pieces?': list(piece, 1, 200) }),
    0,
    12,
  ),
  'finds?': list(
    shape({
      id: text(20, WORD),
      at: row(spot, num(-6, 120), spot),
      'model?': (v, at, say) => one(findModels())(v, at, say),
      glow: text(7, COLOR),
      take: text(30),
      guide: text(20),
      'faces?': flag,
      'outfit?': outfit,
      'build?': shape({ name: text(30), pieces: list(piece, 2, 120) }),
      'berth?': shape({
        at: row(spot, spot),
        bow: one(['north', 'east', 'south', 'west']),
        'floor?': num(0.2, 120),
        'after?': text(20),
      }),
    }),
    0,
    8,
  ),
  'people?': list(
    shape({
      id: text(20, WORD),
      name: text(30),
      'short?': text(14),
      look,
      'size?': num(0.8, 1.3),
      walk: list(row(near, near), 1, 12),
      'lift?': num(0, 2),
      'voice?': text(30, ID),
      greeting: text(90),
      'quest?': shape({
        title: text(30),
        offer: text(90),
        helping: text(90),
        'stuck?': text(90),
        finished: text(30),
        ready: text(90),
        'rings?': list(row(near, near, num(-1, 1), num(-1, 1)), 1, 9),
        'solve?': text(20),
        reward: outfit,
      }),
    }),
    0,
    4,
  ),
  'puzzles?': list((v, at, say) => provePuzzle(v, at).forEach(say), 0, 6),
  'doors?': list(DOOR, 0, 12),
  'rooms?': list(ROOM, 0, 12),
  'havens?': list(HAVEN, 0, 4),
  'labels?': list(shape({ text: text(30), x: num(-130, 130), z: num(-130, 130) }), 0, 8),
})

const names = (list: { id: string }[] | undefined, what: string, out: string[]) => {
  const ids = (list ?? []).map(x => x.id)
  for (const id of new Set(ids)) if (ids.indexOf(id) !== ids.lastIndexOf(id)) out.push(`two ${what} are called ${id}`)
}
const offGrid = (n: number, grid: number) => Math.abs(n / grid - Math.round(n / grid)) > 1e-6
/** What is asked only of a destination on a dry world. */
function onSand(d: Destination, world: Island, out: string[]) {
  if (world.battle || world.match) {
    out.push(`${world.name} is for a game, so nowhere can be reached from it`)
    return
  }
  if (!world.worms?.length) out.push(`${world.name} has no worms, and nobody can get here without one: give it some`)
  if (d.pier) out.push(`${world.name} is dry: leave out pier, and use a landing`)
  for (const f of d.finds ?? [])
    if (f.berth && f.berth.floor === undefined)
      out.push(
        `${world.name} is dry, and the berth of ${f.id} is for a ship: leave it out, or give it a floor to stand on`,
      )
  if (!d.landing) out.push(`${world.name} is dry, so this needs a landing for worms to lie up at`)
  if (d.at.some(n => offGrid(n, CELL))) {
    const [x, z] = d.at.map(n => Math.round(Math.round(n / CELL) * CELL * 10) / 10)
    out.push(`at is off the grid of the sand: use whole multiples of ${CELL}. The nearest is ${x}, ${z}`)
  }
  const [name, sand] = Object.entries(d.surfaces)[0]
  if (typeof sand === 'string' || !sand.soft)
    out.push(`surfaces.${name} is first, so it is the open sand: give it "soft": true`)
  for (const p of d.people ?? [])
    if (p.quest?.rings) out.push(`${p.name} asks for rings, which are for water: use solve on a dry world`)
}
/** What the puzzles are for: the doors they open and the quests that are about them. */
function riddles(d: Destination, out: string[]) {
  names(d.puzzles, 'puzzles', out)
  names(d.doors, 'doors', out)
  const there = (id: string) => !!d.puzzles?.some(p => p.id === id),
    does = (f: FindSpec, what: (p: PartDef) => boolean) => !!f.build?.pieces.some(([id]) => what(PART_BY_ID.get(id)!))
  for (const f of d.finds ?? []) {
    if (!f.berth) continue
    if (f.berth.floor !== undefined) {
      if (!does(f, p => !!p.seat)) out.push(`the find ${f.id} stands on a floor to be taken, so its build needs a seat`)
    } else if (
      !does(f, p => !!p.seat) ||
      !does(f, p => p.marine === 'motor') ||
      !does(f, p => /^(hull|float)$/.test(p.marine ?? ''))
    )
      out.push(`the find ${f.id} has a berth, so its build needs a seat, a motor and floats or a hull`)
    if (f.berth.after && !there(f.berth.after))
      out.push(`the find ${f.id} waits for ${f.berth.after}, and there is no puzzle called that`)
  }
  for (const o of d.doors ?? [])
    if (!there(o.opens)) out.push(`the door ${o.id} opens with ${o.opens}, and there is no puzzle called that`)
  for (const p of d.puzzles ?? []) {
    // The id of a puzzle that was taken out is never given to another.
    for (const old of formerly(p))
      if (there(old)) out.push(`the puzzle ${p.id} says that it was ${old} once, and there is a puzzle called that`)
    if (p.kind === 'hoist' && !d.doors?.some(o => o.opens === p.id && o.rises))
      out.push(`the hoist ${p.id} raises nothing: give a door "opens": "${p.id}" and "rises"`)
  }
  for (const { name, quest } of d.people ?? []) {
    if (!quest) continue
    if (!quest.rings === !quest.solve) out.push(`the quest of ${name} needs either rings or solve, not both`)
    if (quest.solve && !there(quest.solve))
      out.push(`the quest of ${name} asks for ${quest.solve}, and there is no puzzle called that`)
  }
}
/** The most letters of one message: a list of all the landmarks there are fits, and no text that a file has in place of a name. */
const LONGEST = 1400,
  /** The most messages at once. Whoever has mended these is told the rest. */
  MOST = 200
/** Everything wrong with a destination file, in plain words. Empty when it is fine. Safe to give anything, from anyone. */
export function checkDestination(v: unknown, islands = ISLANDS, others = DESTINATIONS): string[] {
  const out: string[] = []
  DESTINATION(v, '', p => {
    if (out.length < MOST) out.push(p.length > LONGEST ? `${p.slice(0, LONGEST)}…` : p)
  })
  if (out.length) return out
  const d = v as Destination,
    grounds = Object.keys(d.surfaces),
    forms = new Map(d.land.forms.map(f => [f.name, f]))
  if (forms.size < d.land.forms.length) out.push('two shapes in land.forms have the same name')
  if (d.land.coast.beach >= d.land.coast.radius) out.push('land.coast.beach should be less than land.coast.radius')
  for (const f of d.land.forms) {
    if (f.shape === 'volcano' && f.foot < f.crater + 20)
      out.push(`the foot of ${f.name} should be at least 20 m outside its crater`)
    if (f.shape === 'volcano' && (f.rim > f.height || f.rim < f.height - 6))
      out.push(`the rim of ${f.name} should be up to 6 m below its height`)
    if (f.shape === 'airstrip' && (f.rz < 20 || f.rx < 3)) out.push(`${f.name} is too small for a runway`)
  }
  d.ground.forEach((r, n) => {
    if (!grounds.includes(r.ground)) out.push(`ground[${n}]: ${r.ground} is not in surfaces`)
    if (!r.in) return
    const [name, part] = r.in.split('.'),
      f = forms.get(name)
    if (!f) out.push(`ground[${n}]: there is no shape called ${name} in land.forms`)
    else if (part && !PARTS_OF[f.shape].includes(part))
      out.push(
        `ground[${n}]: ${f.shape === 'flat' ? 'a flat' : `a ${f.shape}`} has ${PARTS_OF[f.shape].length ? `only these parts: ${PARTS_OF[f.shape].join(', ')}` : 'no parts'}`,
      )
  })
  if (Object.keys(d.ground.at(-1)!).length > 1)
    out.push('the last ground rule should only name a ground, so that every place gets one')
  for (const k of ['pier', 'landing'] as const)
    if (d[k] && Math.abs(d[k].out) !== 1) out.push(`${k}.out should be 1, for east, or -1, for west`)
  for (const s of d.scatter?.plants ?? [])
    for (const on of s.on) if (!grounds.includes(on)) out.push(`scatter: ${on} is not in surfaces`)
  d.builds?.forEach((b, n) => {
    if (!b.prefab === !b.pieces) out.push(`builds[${n}]: a build needs either a prefab or pieces, not both`)
    out.push(...checkPieces(b.pieces ?? [], `builds[${n}]`, false))
  })
  for (const f of d.finds ?? []) {
    if (!f.outfit === !f.build) out.push(`the find ${f.id} needs either an outfit or a build, not both`)
    if (f.build && !f.build.pieces.some(p => PART_BY_ID.get(p[0])?.jack))
      out.push(`the build ${f.build.name} needs a jack to stand on`)
    else if (f.build) out.push(...checkPieces(f.build.pieces, `the build ${f.build.name}`, true))
    if (!f.model === !f.berth) out.push(`the find ${f.id} needs either a model or a berth, not both`)
  }
  names(d.finds, 'finds', out)
  names(d.people, 'people', out)
  riddles(d, out)
  names(d.rooms, 'rooms', out)
  checkRooms(d.rooms ?? [], d.doors ?? [], out)
  checkHavens(d.havens ?? [], d.rooms ?? [], out)
  const world = islands.find(i => i.id === d.world)
  if (!world) out.push(`there is no island called ${d.world}`)
  else if (isDry(world)) onSand(d, world, out)
  else {
    if (!world.pier) out.push(`${world.name} needs a pier before anywhere can be reached from it`)
    if (d.landing) out.push(`${world.name} has a sea around it: leave out landing, and use a pier`)
    for (const [name, s] of Object.entries(d.surfaces))
      if (typeof s !== 'string' && s.soft) out.push(`surfaces.${name}: soft is for the sand of a dry world`)
  }
  const [x, z] = d.at
  if (Math.max(Math.abs(x), Math.abs(z)) < 410)
    out.push('at is on the island: go at least 410 m out, east, west, north or south')
  if (!(world && isDry(world)) && [x, z].some(n => offGrid(n, 0.7)))
    out.push('at is off the ground grid: use whole multiples of 0.7')
  for (const o of others)
    if (o.id !== d.id && o.world === d.world && Math.max(Math.abs(o.at[0] - x), Math.abs(o.at[1] - z)) < 2 * REACH + 26)
      out.push(
        `${o.name} is in the way: keep ${2 * REACH + 26} m between their middles, east to west or north to south`,
      )
  return out
}
/** The parts of each shape that a ground rule can name after a dot. */
export const PARTS_OF: Record<Form['shape'], string[]> = {
  volcano: ['fire', 'lava', 'crater'],
  falls: ['pool'],
  flat: [],
  ramp: [],
  oval: [],
  airstrip: ['ends', 'lines'],
  hill: [],
}
