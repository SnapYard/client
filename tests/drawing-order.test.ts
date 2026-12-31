// The order in which the kinds of island are built, given their light, warmed and drawn. Their renderers are stand-ins that write
// down when they are asked, and the game that asks them is the real one.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Terrain } from '../src/core/terrain.ts'
import { islandOf, ISLANDS } from '../src/core/island.ts'
import { startLook } from '../src/core/look.ts'
import { Sim } from '../src/core/sim.ts'
import RAPIER from './physics.ts'
import './page.ts'

const asked: string[] = [],
  CALLS = new Set(['update', 'draw', 'warm', 'warmFade', 'prewarm', 'render', 'compile', 'frame'])
/** The kinds that are only drawn. What they are given is written down too. */
const KINDS = new Set(['Works', 'WormRenderer', 'Signal', 'Harpoons', 'EagleRenderer', 'CourseRenderer'])
/** The renderer of each kind that was made last. */
const last = new Map<string, { update(...given: unknown[]): unknown }>()
const names = new WeakMap<object, string>(),
  told = (name: string, given: unknown[]) =>
    KINDS.has(name)
      ? `(${given.map(a => (Object(a) === a ? (names.get(a as object) ?? (a as object).constructor.name) : String(typeof a === 'number' ? Math.round(a * 1000) / 1000 : a))).join(' ')})`
      : given[0] === true || given[0] === false
        ? ` ${given[0]}`
        : ''
/** Stands for anything: it can be read, called and counted with, and nothing comes of it. */
function anything(name = '', more: Record<string, unknown> = {}): unknown {
  const kept = new Map<PropertyKey, unknown>(Object.entries(more)),
    self: unknown = new Proxy(function () {}, {
      get(_, k) {
        if (kept.has(k)) return kept.get(k)
        if (k === Symbol.toPrimitive) return () => 0
        if (k === Symbol.iterator) return () => [][Symbol.iterator]()
        if (typeof k === 'symbol' || k === 'then') return undefined
        const v =
          name && CALLS.has(k)
            ? (...given: unknown[]) => void asked.push(`${name}.${k}${told(name, given)}`)
            : anything(name && `${name}/${k}`)
        kept.set(k, v)
        return v
      },
      set: (_, k, v) => (kept.set(k, v), true),
      apply: () => self,
      construct: () => self as object,
    })
  names.set(self as object, name)
  return self
}
Object.assign(globalThis, {
  localStorage: { getItem: () => null, setItem() {} },
  visualViewport: null,
  __BUILD__: 'test',
  __RECORDED__: [],
  ImageData: class {},
  startLook: startLook(),
  anything,
  /** What a renderer's class makes here. */
  drawn: (name: string) =>
    function () {
      asked.push(`new ${name}`)
      const made = anything(name, {
        materials: [name],
        ...(name === 'Stage' && {
          adopt: (all: unknown[]) => asked.push(`adopt ${all.filter(m => typeof m === 'string').join(' ')}`),
        }),
      })
      last.set(name, made as { update(): unknown })
      return made
    },
})
const page = `data:text/javascript,${encodeURIComponent(`
  const any = globalThis.anything()
  export let ISLAND = { id: 'island' }
  export const goTo = i => { ISLAND = i }
  export const WORLD = 'island', here = {}, visit = null, ACCOUNTS = '', RELAY = '', CODE = '', music = null
  export const settings = { quality: 'high', breakage: true }, page = {}, wardrobe = { look: globalThis.startLook, saved: [] }
  export const sound = any, tags = any, map = any, keysWindow = any, friends = any, games = any, together = any, hud = any, fray = any, lap = any
  export const ui = new Proxy({ kits: [], showingBuilds: true }, { get: (o, k) => k in o ? o[k] : any })
`)}`
/** The files of src/render whose classes draw. The rest of that folder is sums, and stays as it is. */
const DRAW =
  /\/src\/render\/(battle|course|cover|eagle|effects|engineering\/yard|figure|football|harpoons|homeward|keeper|lookout|parts(?:\/thumbnails)?|people|portraits|showroom|siege|stage|veil|world|worms)\.ts$/
registerHooks({
  resolve(s, c, next) {
    if (s.endsWith('/page.ts') && !c.parentURL?.includes('/tests/'))
      return { url: page, shortCircuit: true, format: 'module' }
    if (s.endsWith('.css')) return { url: 'data:text/javascript,', shortCircuit: true, format: 'module' }
    if (s.endsWith('/menu.ts'))
      return { url: 'data:text/javascript,export class Menu {}', shortCircuit: true, format: 'module' }
    return next(s, c)
  },
  load(url, c, next) {
    const got = next(url, c)
    if (url.endsWith('/src/asset.ts'))
      return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
    if (!DRAW.test(url)) return got
    const source = String(got.source)
      .replace(/^export (?:abstract )?class (\w+)/gm, 'export const $1 = globalThis.drawn("$1")\nclass _$1')
      .replaceAll('import.meta.env.BASE_URL', "'/'")
    return { ...got, source }
  },
})
Object.assign(document, { fonts: { load: async () => [] }, getElementById: () => anything() })
const { Game } = await import('../src/game/game.ts'),
  { goTo, sound } = (await import(page)) as {
    goTo(i: unknown): void
    sound: { drum(volume: number): void; ride(...given: unknown[]): void }
  }

/** Builds an island, warms it and runs one frame of play. Gives what was asked of whom in each. */
function play(id: string, frames = true) {
  const step = (does: () => void) => {
    asked.length = 0
    does()
    // How many people live at the harbors is no part of this.
    return asked.filter(a => !a.includes('Islander')).join(', ')
  }
  goTo(islandOf(id))
  last.clear()
  let g!: InstanceType<typeof Game>
  const built = step(() => (g = new Game(anything() as never, new Sim(RAPIER, new Terrain(id)), anything() as never)))
  if (!frames) return { built }
  const warmed = step(() => g.bootFrame())
  Object.assign(g, { playing: true, clock: 5 })
  g.sim.time = 7
  // Names, dust, sounds and windows have tests of their own, and so has what comes later over the line.
  const none = () => ({}),
    worms = last.get('WormRenderer'),
    draw = worms?.update
  // What the worms do is heard at once, before the drum.
  if (worms) worms.update = (...given) => (draw!(...given), 'a breach')
  sound.ride = (perch, playing, event) => asked.push(`sound.ride(${perch} ${playing} ${event})`)
  Object.assign(g.arrivals, { update: none })
  if (g.pilots) Object.assign(g.pilots, { faceRun: () => asked.push('SandPilots.faceRun') })
  Object.assign(g.show, {
    names: none,
    trails: none,
    cushions: none,
    notice: none,
    noise: none,
    windows: none,
    steps: none,
  })
  return { built, warmed, drawn: step(() => g.frame(0.5)), g }
}
/** What every island draws, and where in it each kind of island has its place. */
const order = (o: {
  early?: string
  kinds?: string
  late?: string
  light: string
  first?: string
  warm?: string
  cold?: string
  fade?: boolean
  before?: string
  drawn?: string
}) => ({
  built: [
    ...[
      'new Stage',
      'new WorldRenderer',
      o.early,
      'new PartsRenderer',
      o.kinds,
      'new People',
      'new Figure',
      'new Cover',
    ],
    ...['new Veil', 'new Effects', o.late, 'new Columns', `adopt WorldRenderer ${o.light} Figure`],
    ...['new Thumbnails', 'new Portraits'],
  ],
  warmed: [
    ...['PartsRenderer.update', 'WorldRenderer.update', o.first, 'Figure.update', 'Effects.prewarm true', o.warm],
    // Where friends are drawn in their own clothes, and not as heroes.
    !o.fade && 'People.warm',
    ...['Stage.render', 'PartsRenderer.warm', o.fade && 'BattleRenderer.warmFade true', 'Stage.compile'],
    ...[o.fade && 'BattleRenderer.warmFade false', 'Effects.prewarm false', o.cold],
  ],
  drawn: [
    ...[o.before, 'Columns.update', 'Figure.update', 'PartsRenderer.update', 'People.update', 'WorldRenderer.update'],
    ...[o.drawn, 'Effects.update'],
  ],
})
const race = {
    warm: 'CourseRenderer.warm(true), Columns.warm true',
    cold: 'CourseRenderer.warm(false), Columns.warm false',
  },
  battle = {
    late: 'new BattleRenderer',
    light: 'BattleRenderer',
    warm: 'BattleRenderer.update, BattleRenderer.warm true',
    fade: true,
    cold: 'BattleRenderer.warm false',
    drawn: 'BattleRenderer.update',
  }
const ORDERS: Record<string, ReturnType<typeof order>> = {
  desert: order({
    ...race,
    kinds: 'new WormRenderer, new Signal, new Harpoons, new CourseRenderer',
    light: 'WormRenderer Signal Harpoons CourseRenderer',
    before: 'SandPilots.faceRun, CourseRenderer.update(5.5 Character null)',
    first: 'WormRenderer.update(0 Effects), Signal.update(0.008 Vector3 Object)',
    drawn:
      'WormRenderer.update(0.5 Effects Stage/camera), sound.ride(null true a breach), Signal.update(7.058 Vector3 Object), Harpoons.update(Character Sim Figure Effects 0.5)',
  }),
  island: order({
    ...race,
    kinds: 'new EagleRenderer, new CourseRenderer',
    light: 'EagleRenderer CourseRenderer',
    before: 'CourseRenderer.update(5.5 Character null)',
    first: 'EagleRenderer.update()',
    drawn: 'EagleRenderer.update(Stage/camera)',
  }),
  'siege-isles': order({ kinds: 'new SiegeRenderer', light: 'SiegeRenderer', before: 'SiegeRenderer.update' }),
  'beacon-keep': order(battle),
  'four-forts': order(battle),
  'training-ground': order(battle),
  'rivet-works': order({
    early: 'new Works',
    light: 'Works',
    drawn: 'Works.update(5.5 0.5 Vector3 Effects WorldRenderer/groundsVisible)',
  }),
}
for (const [id, want] of Object.entries(ORDERS))
  test(`${id} is built, warmed and drawn in its order`, () => {
    const got = play(id)
    for (const k of ['built', 'warmed', 'drawn'] as const) assert.equal(got[k], want[k].filter(Boolean).join(', '), k)
  })
test('blitz-bay is built in its order, and its stadium draws the rest by itself', () => {
  assert.equal(
    play('blitz-bay', false).built,
    order({ late: 'new Stadium', light: 'Stadium' }).built.filter(Boolean).join(', '),
  )
})
test('the drum is heard when the mallet strikes, softer from afar, and not while nobody plays', () => {
  const { g } = play('desert') as { g: InstanceType<typeof Game> },
    { drum } = g.sim.worms.lookout!,
    heard: number[] = [],
    from = (meters: number) => {
      g.sim.character.pos.copy(drum).x += meters
      g.show.frame(0.5, null)
    }
  sound.drum = volume => heard.push(Math.round(volume * 100) / 100)
  from(0)
  last.get('Signal')!.update = () => true
  from(0)
  from(39)
  from(90)
  g.playing = false
  from(0)
  assert.deepEqual(heard, [1, 0.5])
})
test('no island is left out', () => {
  assert.deepEqual([...Object.keys(ORDERS), 'blitz-bay'].sort(), ISLANDS.map(i => i.id).sort())
})
