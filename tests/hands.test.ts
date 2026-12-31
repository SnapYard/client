import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Quaternion } from 'three'
import { CATEGORIES, colorIndex, def, PART_BY_ID } from '../src/core/catalog.ts'
import type { Kit } from '../src/core/kit.ts'
import { Orientation } from '../src/core/orientation.ts'
import type { UiEvents } from '../src/ui/ui.ts'
import { click, find, fresh, press } from './page.ts'

// A builder's hands: the slots along the bottom, what C copies, and the window of pieces, on a page of our own.
Object.assign(globalThis, { localStorage: { getItem: () => null, setItem() {} }, __RECORDED__: [] })
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const ISLAND = {}, map = {}, wardrobe = { isOpen: false }, sound = { tick: no, deny: no }
  export const ui = { kits: [] }
`)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { ui, sound } = await import(stub),
  { Finder } = await import('../src/ui/finder.ts'),
  { Toolbox, slots, firstSlots } = await import('../src/game/toolbox.ts'),
  { Builder } = await import('../src/game/builder.ts'),
  { Board } = await import('../src/game/board.ts'),
  { Hints } = await import('../src/game/hints.ts'),
  { SlingHud } = await import('../src/ui/sling.ts'),
  { device } = await import('../src/ui/device.ts')

const [RED, BLUE, BLACK] = ['Red', 'Blue', 'Black'].map(colorIndex),
  car = { id: 'k1', name: 'Red Car', at: 1, parts: [], edges: [] } as unknown as Kit
/** A new bar, nothing in hand, and the window shut. */
function hands() {
  slots.splice(0, slots.length, ...firstSlots.map(s => ({ ...s })))
  const no = () => {},
    game = {
      building: true,
      driver: {},
      board: { on: false, show: no },
      kits: { faceAway: no },
      rigging: { copy: () => false },
      input: { keys: new Set<string>(), releasePointer: no },
      sim: { puzzles: { stoneOf: no } },
      setBuilding: no,
      lock: no,
    },
    toolbox = new Toolbox(game as never),
    // A builder with only what C needs.
    builder: InstanceType<typeof Builder> = Object.assign(Object.create(Builder.prototype), {
      game: { ...game, toolbox },
      orientation: new Orientation(),
      decided: new Set<string>(),
    }),
    finder = new Finder(
      {
        pick: (p, c, stay) => toolbox.pick(p, c, stay),
        comes: (p, c) => toolbox.comes(p, c),
        color: i => toolbox.paint(i),
        closePanel: () => toolbox.togglePanel(false),
      } as UiEvents,
      () => null,
      no,
    )
  fresh(finder.panel)
  Object.assign(ui, {
    kits: [car],
    hotbar: no,
    setColor: (i: number) => finder.setColor(i),
    used: (id: string) => finder.used(id),
    openPanel: (saved: boolean, held: never) => finder.open(saved, held),
    closePanel: () => finder.close(),
  })
  Object.defineProperty(ui, 'panelOpen', { get: () => finder.finding, configurable: true })
  const part = (id: string) => finder.panel.querySelector('.' + id)!,
    tiles = () => [...finder.panel.querySelectorAll<HTMLElement>('.part')]
  return {
    toolbox,
    finder,
    tiles,
    /** What the bar holds, in words. */
    bar: () => slots.map((s: { id: string }) => s.id),
    /** C with the crosshair on a piece like this. */
    copy(id: string, color: number) {
      builder.aim = { link: { part: { def: def(id), color }, quat: new Quaternion() } } as never
      builder.copy()
    },
    /** The piece that the window has ticked, and what its foot says that Enter would give. */
    chosen: () => [
      finder.panel.querySelector('.part.on')?.textContent,
      part('about').querySelector('strong')!.textContent,
    ],
    swatch: (color: number) => click(part('paint').children[color]),
    shelf: (name: string) => click(part('tabs').children[['All', 'My builds', ...CATEGORIES].indexOf(name)]),
    over: (tile: HTMLElement) => tile.onmousemove!(null as never),
    /** The mouse comes to the row of colors. */
    reach: () => (part('paint') as HTMLElement).onmouseenter!(null as never),
    held: () => toolbox.held && `${toolbox.held.id} ${toolbox.held.color}`,
    /** The shelf that is open. */
    open: () => part('tabs').querySelector('[aria-pressed="true"]')!.textContent,
  }
}
const START = firstSlots.map((s: { id: string }) => s.id)

test('a new bar is full, so a piece that is not on it has to take the place of one that is', () => {
  assert.equal(firstSlots.length, 9)
  assert.ok(firstSlots.every((s: { id: string }) => PART_BY_ID.has(s.id)))
})
test('a piece from the window goes to the slot that has it, or to an empty one, and only then replaces the one in hand', () => {
  const { toolbox, bar } = hands()
  // With empty hands, one that is on the bar comes to hand where it is.
  toolbox.pick(def('seat'), BLACK, true)
  assert.equal(toolbox.slot, 7)
  assert.deepEqual(bar(), START, 'nothing was replaced')
  toolbox.choose(0)
  toolbox.pick(def('jack'), RED, true)
  assert.deepEqual([toolbox.slot, bar()], [3, START], 'nor with the first brick in hand')
  // One that is not there goes into a slot with nothing in it: its saved build was deleted in another tab.
  slots[3] = { id: 'gone', color: 0 }
  toolbox.pick(def('propeller'), RED, true)
  assert.equal(toolbox.slot, 3)
  assert.deepEqual(bar(), START.with(3, 'propeller'))
  // With every slot full it takes the place of what is in hand.
  toolbox.pick(def('engine-v8'), RED, true)
  assert.deepEqual([toolbox.slot, bar()], [3, START.with(3, 'engine-v8')])
  // The same piece in another color is another piece.
  toolbox.choose(8)
  toolbox.paint(BLUE)
  toolbox.pick(def('brick-2x4'), BLUE, true)
  assert.deepEqual([toolbox.slot, slots[8]], [8, { id: 'brick-2x4', color: BLUE }])
  assert.deepEqual(slots[0], { id: 'brick-2x4', color: RED })
  // Of two slots that have it, the one in hand stays in hand.
  toolbox.choose(0)
  toolbox.paint(BLUE)
  toolbox.choose(8)
  toolbox.pick(def('brick-2x4'), BLUE, true)
  assert.equal(toolbox.slot, 8)
  // With empty hands and no slot that has it or is empty, it is the first slot, as it was.
  toolbox.putAway()
  toolbox.pick(def('plate-2x2'), RED, true)
  assert.deepEqual([toolbox.slot, slots[0].id], [0, 'plate-2x2'])
})
test('a saved build comes to hand by the same rule, whatever color was chosen', () => {
  const { toolbox, bar } = hands()
  toolbox.choose(4)
  toolbox.pick(car, RED, true)
  assert.deepEqual([toolbox.slot, bar()], [4, START.with(4, 'k1')])
  toolbox.choose(1)
  toolbox.pick(car, BLUE, true)
  assert.deepEqual([toolbox.slot, bar()], [4, START.with(4, 'k1')])
  assert.equal(toolbox.kit, car)
})
test('C on a piece that the bar has brings that slot to hand, and any other takes the place of what is in hand', () => {
  const { toolbox, bar, copy, held } = hands()
  toolbox.choose(0)
  copy('seat', BLACK)
  assert.deepEqual([toolbox.slot, bar()], [7, START])
  copy('seat', BLUE)
  assert.deepEqual([held(), bar()], [`seat ${BLUE}`, START])
  toolbox.putAway()
  copy('engine-v8', RED)
  assert.deepEqual([held(), toolbox.slot, bar()], [`engine-v8 ${RED}`, 0, START.with(0, 'engine-v8')])
})
test('after C the window has the copied piece chosen, a color goes to it and Enter gives it', () => {
  const { toolbox, chosen, copy, swatch, held, bar } = hands()
  // A V8 from the window, as the last piece taken from it.
  toolbox.togglePanel(true)
  toolbox.pick(def('engine-v8'), RED, false)
  assert.equal(held(), `engine-v8 ${RED}`)
  copy('seat', BLACK)
  toolbox.togglePanel(true)
  assert.deepEqual(chosen(), ['Driver Seat', 'Driver Seat'])
  swatch(BLUE)
  assert.deepEqual(chosen(), ['Driver Seat', 'Driver Seat'])
  assert.equal(held(), `seat ${BLUE}`)
  press('Enter')
  assert.equal(ui.panelOpen, false)
  assert.equal(held(), `seat ${BLUE}`)
  assert.deepEqual(bar(), START.with(0, 'engine-v8'), 'and the V8 is where it was')
})
test('from a slot, too, the piece in hand is the one the window has chosen: first of them, or on its shelf', () => {
  const { toolbox, chosen, shelf, tiles, open } = hands()
  toolbox.choose(2)
  toolbox.togglePanel(true)
  assert.deepEqual(chosen(), ['Plate 4×12', 'Plate 4×12'])
  assert.equal(tiles()[0].textContent, 'Plate 4×12', 'where the piece that was used last is')
  // The shelf that was open stays open while it has the piece in hand.
  shelf('Plates')
  toolbox.togglePanel(false)
  toolbox.togglePanel(true)
  assert.equal(chosen()[1], 'Plate 4×12')
  assert.equal(open(), 'Plates')
  // One that does not have it gives way to all of them.
  toolbox.togglePanel(false)
  toolbox.choose(7)
  toolbox.togglePanel(true)
  assert.deepEqual(chosen(), ['Driver Seat', 'Driver Seat'])
  assert.equal(open(), 'All')
  // With empty hands it opens as it was left, at its first piece.
  shelf('Wheels')
  toolbox.togglePanel(false)
  toolbox.putAway()
  toolbox.togglePanel(true)
  assert.equal(open(), 'Wheels')
  assert.equal(chosen()[0], tiles()[0].textContent)
})
test('a mouse that crosses pieces on its way to a color leaves the chosen one chosen', () => {
  const { toolbox, chosen, copy, swatch, held, tiles, over, reach } = hands()
  copy('seat', BLACK)
  toolbox.togglePanel(true)
  over(tiles()[5])
  over(tiles()[2])
  assert.equal(chosen()[1], tiles()[2].textContent, 'while it is over one, that one is shown')
  reach()
  assert.deepEqual(chosen(), ['Driver Seat', 'Driver Seat'])
  swatch(BLUE)
  press('Enter')
  assert.equal(held(), `seat ${BLUE}`)
  // Enter with the mouse still on a piece gives that piece, and one chosen with the arrows stays chosen.
  toolbox.togglePanel(true)
  over(tiles()[3])
  press('ArrowRight')
  const fifth = tiles()[4].textContent
  reach()
  assert.equal(chosen()[1], fifth)
  over(tiles()[6])
  const seventh = tiles()[6].textContent
  press('Enter')
  assert.equal(PART_BY_ID.get(toolbox.held!.id)!.name, seventh)
})
test('a piece taken with Shift stays the chosen one though it is now the first of them', () => {
  const { toolbox, chosen, tiles, swatch, held } = hands()
  toolbox.togglePanel(true)
  for (let i = 0; i < 12; i++) press('ArrowRight')
  const name = chosen()[1]
  assert.notEqual(name, tiles()[0].textContent)
  press('Enter', { shiftKey: true })
  assert.ok(ui.panelOpen)
  assert.equal(PART_BY_ID.get(toolbox.held!.id)!.name, name)
  assert.deepEqual([chosen()[1], tiles()[0].textContent], [name, name])
  swatch(BLUE)
  press('Enter')
  assert.equal(held(), `${toolbox.held!.id} ${BLUE}`)
  assert.equal(PART_BY_ID.get(toolbox.held!.id)!.name, name)
})
test('Turn on a phone is a quarter turn, for a piece and for a saved build', () => {
  const { toolbox } = hands(),
    root = fresh(),
    kits = { kitTurns: 0 },
    builder: InstanceType<typeof Builder> = Object.assign(Object.create(Builder.prototype), {
      game: { toolbox, kits },
      orientation: new Orientation(),
      decided: new Set<string>(),
    })
  ui.add = (e: HTMLElement) => root.append(e)
  new Board({ builder, toolbox } as never)
  const turn = find(root, 'button', 'Turn'),
    four = (now: () => number) => [1, 2, 3, 4].map(() => (click(turn), now()))
  toolbox.pick(car, RED, true)
  assert.deepEqual(
    four(() => kits.kitTurns),
    [3, 2, 1, 0],
  )
  // A piece turns in eighths.
  toolbox.pick(def('seat'), BLACK, true)
  const eighths = four(() => builder.orientation.heading)
  assert.deepEqual(
    eighths.map(h => ((h % 8) + 8) % 8),
    [6, 4, 2, 0],
  )
})

test('a phone says why a piece cannot go there where the hint was, and only once somebody has tried', t => {
  const root = fresh(),
    said: string[] = [],
    no = () => {},
    { toolbox } = hands(),
    game = {
      playing: true,
      building: true,
      dressing: {},
      driver: {},
      toolbox,
      input: { down: no, up: no },
      builder: { snap: null as object | null, release: no, target: no, place: no, turn: no },
      kits: {},
      touch: { drop: no, point: null },
      voyage: { berthed: no },
      rigging: { touchNext: () => '' },
      hints: null as unknown,
      setBuilding: (on: boolean) => said.push(on ? 'building' : 'done'),
      sim: {
        build: { parts: new Map(), revision: 1 },
        garage: { at: no },
        terrain: { heightAt: () => 0 },
        character: { pos: { x: 0, y: 0, z: 0 } },
        puzzles: { list: [] },
      },
    }
  Object.assign(globalThis, { DOMRect: class {} })
  Object.assign(ui, { add: (e: HTMLElement) => root.append(e), hush: () => said.push('hush') })
  Object.assign(sound, { tick: no })
  game.hints = new Hints(game as never)
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  t.after(() => (device.touch = false))
  device.touch = true
  const board = new Board(game as never),
    tell = () => root.querySelector('.tell')! as HTMLElement,
    frame = () => {
      board.update()
      return tell().hidden ? '' : tell().textContent
    }
  assert.equal(frame(), 'Tap where it goes, or slide it and let go')
  // Its first place is where the car stands.
  game.builder.snap = { valid: false, reason: 'Something is in the way' }
  assert.equal(frame(), 'Tap where it goes, or slide it and let go')
  assert.equal(game.touch.point, null, 'and nothing red lies on the car')
  root.querySelector<HTMLElement>('.plot')!.onpointerdown!({
    pointerId: 1,
    clientX: 5,
    clientY: 5,
    preventDefault: no,
  } as never)
  assert.equal(frame(), 'Something is in the way')
  assert.ok(tell().classList.contains('refused'))
  game.builder.snap = null
  assert.equal(frame(), 'Tap where it goes, or slide it and let go')
  assert.ok(!tell().classList.contains('refused'))
  // Done takes along what was said here, such as to press Done.
  said.length = 0
  now += 2000
  click(find(root, 'button', 'Done'))
  assert.deepEqual(said, ['hush', 'done'])
})
test('the number that a catapult is aimed by comes last, and lies on neither the way of the shot nor a message', t => {
  const drawn: { what: string; x: number; y: number }[] = [],
    note = (what: string) => (x: number, y: number) => drawn.push({ what, x, y }),
    pen = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) =>
        k === 'measureText'
          ? () => ({ width: 60 })
          : k === 'arc'
            ? note('dot')
            : k === 'fillText'
              ? (s: string, x: number, y: number) => drawn.push({ what: s, x, y })
              : (o[k] ?? (() => {})),
    })
  t.mock.method(Object.getPrototypeOf(document.createElement('canvas')), 'getContext', () => pen)
  Object.assign(globalThis, { devicePixelRatio: 1 })
  const hud = new SlingHud({} as never),
    toast = Object.assign(document.createElement('div'), {
      className: 'toast',
      checkVisibility: () => true,
      getBoundingClientRect: () => ({ left: 555, right: 645, top: 130, bottom: 170, width: 90, height: 40 }),
    }),
    // Up from the catapult and past where the finger came down.
    path = Array.from({ length: 40 }, (_, i) => ({ x: 600 - i, y: 300 - i * 6, up: 10 }))
  t.mock.method(document, 'querySelectorAll', () => [toast])
  for (const [x, y] of [
    [600, 300],
    [640, 280],
    [560, 300],
  ]) {
    drawn.length = 0
    hud.draw({
      ...{ flights: [], last: [], marks: [], gun: null, aim: { path, struck: false } },
      pull: { from: { x: 600, y: 200 }, to: { x, y }, was: null, power: 0.5 },
    })
    const at = drawn.at(-1)!
    assert.equal(at.what, '50%')
    for (const p of path) assert.ok(Math.abs(p.x - at.x) > 38 || Math.abs(p.y - at.y) > 20, `${at.x}, ${at.y}`)
    assert.ok(at.x - 38 > 645 || at.x + 38 < 555 || at.y - 17 > 170 || at.y + 17 < 130, `${at.x}, ${at.y}`)
  }
})
