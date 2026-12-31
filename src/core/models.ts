/**
 * Every model that a destination's file can name. The first ones are listed here; each pack made since is a JSON file
 * in islands/models/ beside its .glb in public/assets/, so that a new landmark needs no change to the game.
 */
import { models } from '#places'
import { each, list, num, row, shape, text, WORD } from './check.ts'

/** How far off each is drawn in full and at all, and how big it is, in meters. */
export const SITES = {
  jetty: [90, 330, 18],
  buoyRed: [40, 240, 3],
  buoyGreen: [40, 240, 3],
  coconut: [46, 371, 12],
  ginger: [27, 132, 2],
  columns: [46, 310, 4],
  grotto: [78, 300, 15],
  geode: [46, 114, 2],
  castaway: [99, 330, 16],
  windsock: [60, 285, 7],
  taxi: [39, 199, 1],
} satisfies Record<string, [number, number, number]>
/** The models of things to find. */
export const FIND_MODELS = ['cinderPrize', 'boatPlans'] as const

/**
 * A solid box in a model's own frame: its middle, x, y, z, and half its size each way, in meters. One that does not stand square
 * says how far it is turned as well, in degrees as a landmark is, and how far its own +x end is tilted up: for ramps.
 */
export type Block = [x: number, y: number, z: number, hx: number, hy: number, hz: number, turn?: number, tilt?: number]
/** Where smoke comes out, in a model's own frame, and half how wide that is, in meters. The wider, the more smoke and the higher it goes. */
export type Mouth = [x: number, y: number, z: number, radius: number]
/** A lamp that is to be found from far away, in a model's own frame, and its radius in meters. */
export type Lamp = [x: number, y: number, z: number, radius: number]
export interface ModelPack {
  /** The file in public/assets that holds the models, without `.glb`. */
  pack: string
  sites: Record<
    string,
    {
      /** Meters within which it is drawn in full, and beyond which it is not drawn. */
      draw: [number, number]
      /** Half its largest size, in meters. */
      size: number
      blocks: Block[]
      /** Its bounds, for something that one walks into: `draw` is then counted from there, and not from its middle. */
      box?: Room
      /**
       * For the shell of something: while the camera is in `box` it is drawn as from far off, but never while one of `seen`,
       * the parts of it that can be seen from in there, is in view.
       */
      within?: { box: Room; seen: Room[] }
      /** The mouths of its chimneys, which smoke all the time. */
      smoke?: Mouth[]
      /** Its lamps that glow steadily through the haze, as far off as the world is drawn. */
      beacons?: Lamp[]
    }
  >
  /** Things to pick up. */
  finds?: string[]
  /** Doors that sink into the ground: how wide, high and thick each is, and how far it sinks, in meters. */
  doors?: Record<string, { size: [number, number, number]; sinks: number }>
  /** Sets of models that a hoist can be made with. */
  rigs?: Record<string, RigStyle>
  /** Light worked out beforehand for one landmark, of one model or several, by `node blender/build.mjs light:<pack>`. */
  light?: BakedLight
}
/**
 * What a hoist is made with besides its pieces: the names of models, and where they go. The stand is on the foot of the lever with its
 * front to the builder, and `pivot` and `dial` are places in its frame. Meters and degrees.
 */
export interface RigStyle {
  /** The stand of the lever, with the face of a dial on it, and the lever, which swings about `pivot`. */
  lever: string
  arm: string
  pivot: [number, number, number]
  /** The hand of the dial, which is on `dial`: how far to either side of the middle is enough lift, and how far it goes at the most. */
  hand: string
  dial: [number, number, number]
  enough: number
  sweep: number
  /** What runs along the rule of the balance, how high that is over the rail's top and how far out from its back edge, and where it waits while the rail is empty. */
  rider: string
  rule: [up: number, out: number]
  home: number
  /** A stop: its plate, and the finger that swings on it. */
  catch: string
  finger: string
  /** What a stop has besides: the bracket over its finger, and the spring between them, which is `tall` meters when nothing presses it. */
  buffer: string
  spring: string
  tall: number
  /** One link of a chain, and how far apart they are laid. */
  link: string
  long: number
}
export interface BakedLight {
  /** The one island or destination that it is lit for: the sun must come from the same side as in the bake. */
  at: string
  /**
   * The models it is made of, all in one place, and for each the files in public/assets, without `.light`: the light on its big
   * faces, in full and at half the size, and at the points of its ornament.
   */
  of: { site: string; map: [full: string, half: string]; points: string }[]
  /** The file of light in the air around it. */
  air: string
  /** Openings in its roof that the sun comes through, where dust shows it. */
  beams?: Beam[]
  /** Relative amount of dust visible as shafts of light in this building. */
  dust?: number
}
/** A box in a model's own frame, from its lesser to its greater side each way, in meters. */
export type Room = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number]
/** An opening at height `y`, from x0 to x1 and z0 to z1 in the model's own frame, and how far its light goes on, in meters. */
export type Beam = [x0: number, x1: number, y: number, z0: number, z1: number, long: number]

/** Every pack: each file in islands/models/. */
export const MODELS = models as ModelPack[]
/** Whether a file of models is one of these packs, and not one of the game's own. */
export const isPack = (file: string) => MODELS.some(m => m.pack === file)
/**
 * The file beside a pack that holds only what its landmarks are seen as from afar: each model called `<name>@1`. A destination
 * starts with this one, and the whole pack comes when somebody is on the way there. `blender/far.py` writes it.
 */
export const farFile = (pack: string) => `${pack}-far`

const siteIn = (kind: string) => MODELS.find(m => Object.hasOwn(m.sites, kind))?.sites[kind]
/** Every landmark that there is a model for, and everything to find. */
export const siteKinds = () => [...Object.keys(SITES), ...MODELS.flatMap(m => Object.keys(m.sites))]
export const findModels = () => [...FIND_MODELS, ...MODELS.flatMap(m => m.finds ?? [])]
/** How far off a landmark is drawn in full and at all, and how big it is, in meters. */
export function drawnAt(kind: string): readonly [near: number, far: number, size: number] {
  if (Object.hasOwn(SITES, kind)) return SITES[kind as keyof typeof SITES]
  const s = siteIn(kind)
  return s ? [...s.draw, s.size] : [0, 0, 0]
}
/** The solid boxes of a landmark that comes from a pack. */
export const blocksOf = (kind: string): readonly Block[] => siteIn(kind)?.blocks ?? []
const doorPack = (kind: string) => MODELS.find(m => m.doors && Object.hasOwn(m.doors, kind))
/** The light that was worked out for a landmark, if any was. */
export const lightOf = (kind: string) => MODELS.find(m => m.light?.of.some(o => o.site === kind))?.light
/** Where the camera has to be for a landmark to be drawn in full, when it is not only a matter of how far off it is. */
export const roomsOf = (kind: string) => siteIn(kind)
/** The mouths of a landmark's chimneys, in its own frame. */
export const smokeOf = (kind: string): readonly Mouth[] => siteIn(kind)?.smoke ?? []
/** The lamps of a landmark that are seen from far away, in its own frame. */
export const beaconsOf = (kind: string): readonly Lamp[] => siteIn(kind)?.beacons ?? []
/** Every door that there is a model for, and how big one is and how far it sinks. */
export const doorKinds = () => MODELS.flatMap(m => Object.keys(m.doors ?? {}))
export const doorIn = (kind: string) => doorPack(kind)?.doors?.[kind]
/** What a hoist can be made with. */
export const rigKinds = () => MODELS.flatMap(m => Object.keys(m.rigs ?? {}))
export const rigIn = (kind: string) => MODELS.find(m => m.rigs && Object.hasOwn(m.rigs, kind))?.rigs?.[kind]
/** The files that hold these models, by the names of landmarks, doors and things to find. */
export function packsOf(names: Iterable<string>) {
  const files = new Set<string>()
  for (const n of names) {
    const m = MODELS.find(p => Object.hasOwn(p.sites, n) || p.finds?.includes(n)) ?? doorPack(n)
    if (m) files.add(m.pack)
    else files.add('voyage')
  }
  return files
}

// ---------------------------------------------------------------- checking
/** The models that a set for hoists is made of. */
const RIG_PARTS = ['lever', 'arm', 'hand', 'rider', 'catch', 'finger', 'buffer', 'spring', 'link'] as const
const NAME = WORD,
  meters = num(-100, 100),
  size = num(0.01, 100),
  name = text(30, NAME),
  file = text(40, /^[a-z0-9]+(-[a-z0-9]+)*$/)
const room = row(meters, meters, meters, meters, meters, meters)
const level = row(meters, meters, meters, size, size, size),
  turned = row(meters, meters, meters, size, size, size, num(-360, 360), num(-60, 60)),
  block: typeof level = (v, at, say) => (Array.isArray(v) && v.length === 8 ? turned : level)(v, at, say)
const PACK = shape({
  pack: file,
  sites: each(
    name,
    shape({
      draw: row(num(1, 2000), num(1, 2000)),
      size,
      blocks: list(block, 0, 1500),
      'box?': room,
      'within?': shape({ box: room, seen: list(room, 0, 20) }),
      'smoke?': list(row(meters, meters, meters, num(0.2, 5)), 0, 12),
      'beacons?': list(row(meters, num(-100, 200), meters, num(0.2, 5)), 0, 4),
    }),
    0,
    60,
  ),
  'finds?': list(name, 0, 20),
  'doors?': each(name, shape({ size: row(size, size, size), sinks: num(0, 100) }), 0, 20),
  'rigs?': each(
    name,
    shape({
      ...Object.fromEntries(RIG_PARTS.map(k => [k, name])),
      pivot: row(meters, meters, meters),
      dial: row(meters, meters, meters),
      enough: num(1, 90),
      sweep: num(10, 170),
      rule: row(meters, meters),
      home: meters,
      long: num(0.03, 1),
      tall: num(0.05, 2),
    }),
    0,
    4,
  ),
  'light?': shape({
    at: file,
    of: list(shape({ site: name, map: row(file, file), points: file }), 1, 4),
    air: file,
    'dust?': num(0, 1),
    'beams?': list(row(meters, meters, meters, meters, meters, size), 0, 6),
  }),
})
const namesIn = (m: ModelPack) => [
  ...Object.keys(m.sites),
  ...(m.finds ?? []),
  ...Object.keys(m.doors ?? {}),
  ...Object.values(m.rigs ?? {}).flatMap(r => RIG_PARTS.map(k => r[k])),
]
/** Everything wrong with a file of models, in plain words. Empty when it is fine. Safe to give anything, from anyone. */
export function checkModels(v: unknown, others: readonly ModelPack[] = MODELS): string[] {
  const out: string[] = []
  PACK(v, '', p => out.push(p))
  if (out.length) return out
  const m = v as ModelPack,
    mine = namesIn(m)
  if (m.pack.endsWith('-far'))
    out.push('pack: a name that ends in -far is taken by the file of far models. Choose another')
  for (const [kind, { draw }] of Object.entries(m.sites))
    if (draw[0] >= draw[1]) out.push(`sites.${kind}.draw should be the nearer distance, then the farther`)
  for (const [kind, { enough, sweep }] of Object.entries(m.rigs ?? {}))
    if (enough >= sweep) out.push(`rigs.${kind}: enough should be less than sweep`)
  for (const [kind, { size, smoke, beacons }] of Object.entries(m.sites))
    for (const [field, places] of Object.entries({ smoke, beacons }))
      places?.forEach(([x, y, z], i) => {
        if (Math.hypot(x, z) > size || Math.abs(y) > size * 2)
          out.push(
            `sites.${kind}.${field}[${i}] is not on the model: it is counted from the model's own origin, not the island's`,
          )
      })
  for (const [kind, { box, within }] of Object.entries(m.sites))
    for (const b of [box, within?.box, ...(within?.seen ?? [])])
      if (b && (b[0] >= b[1] || b[2] >= b[3] || b[4] >= b[5]))
        out.push(`sites.${kind}: a box goes from its lesser to its greater side: x, x, y, y, z, z`)
  if (m.light) {
    const files = m.light.of.flatMap(o => [...o.map, o.points])
    for (const { site } of m.light.of)
      if (!Object.hasOwn(m.sites, site)) out.push(`light.of: there is no landmark called ${site} in this file`)
    if (new Set(files.concat(m.light.air)).size <= files.length)
      out.push('light: each of its files needs a name of its own')
  }
  for (const n of new Set(mine)) {
    if (mine.indexOf(n) !== mine.lastIndexOf(n)) out.push(`two models are called ${n}`)
    if (Object.hasOwn(SITES, n) || (FIND_MODELS as readonly string[]).includes(n))
      out.push(`the game has a model called ${n} already: choose another name`)
    for (const o of others)
      if (o.pack !== m.pack && namesIn(o).includes(n)) out.push(`${o.pack} has a model called ${n} already`)
  }
  return out
}
