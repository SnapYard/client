import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

// What every key does, and what the page is asked to listen for. A game that only writes down what it is told stands in for the real one.
const told: string[] = [],
  words = (a: unknown[]) =>
    a.map(x => (typeof x === 'function' ? 'then' : typeof x === 'object' ? JSON.stringify(x) : String(x))),
  /** Has what is given. Whatever else is asked for is a function that writes down its name and what it was given. */
  writer = (path: string, has: object): object =>
    new Proxy(has, {
      get(t, k) {
        if (k in t) return t[k as keyof typeof t]
        return (...a: unknown[]) => void told.push([path + String(k), ...words(a)].join(' '))
      },
    })
const map = { isOpen: false },
  keysWindow = writer('keysWindow.', { isOpen: false, key: null }) as { isOpen: boolean; key: string | null },
  view = {},
  listen =
    (on: string) =>
    (type: string, _: unknown, options: unknown = '') =>
      told.push(`${on} ${type} ${options && JSON.stringify(options)}`.trim())
Object.assign(globalThis, {
  document: { getElementById: () => view, addEventListener: listen('document') },
  addEventListener: listen('window'),
  stand: {
    map,
    keysWindow,
    page: {},
    sound: writer('sound.', {}),
    ui: writer('ui.', {}),
    wardrobe: { look: { glider: ['delta'] } },
  },
})
const stub = `data:text/javascript,${encodeURIComponent(
  'export const { keysWindow, map, page, sound, ui, wardrobe } = globalThis.stand',
)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { Input } = await import('../src/game/input.ts')
const { HomeKey, ASK_U } = await import('../src/game/input/home.ts')
const { KEYS } = await import('../src/game/input/keys.ts')

interface Now {
  building?: boolean
  machine?: object | null
  piers?: number[]
  /** The build that a click would take down. */
  aimed?: number
  /** What the voyage says when asked whether it had a use for the key. */
  used?: boolean
}
const machine = { seat: { id: 1 } }
/** What the game is told when a key is pressed. */
function pressed(code: string, more?: object, now: Now = {}) {
  const game: Record<string, unknown> = {
    building: now.building ?? false,
    fly: null,
    clock: 1,
    eye: { clone: () => ({}) },
    stadium: undefined,
    workshop: undefined,
    inLobby: false,
    driver: writer('driver.', { machine: now.machine ?? null }),
    builder: writer('builder.', { building: now.aimed }),
    emotes: { stop() {} },
    matching: { matchKey: () => false },
    fighting: { battleKey: () => false },
    homeward: writer('homeward.', { busy: false, key: writer('homeward.key.', {}) }),
    // Green Isle, with a companion that is at home: nobody rides or watches it.
    sanctuary: { entering: false, traveler: writer('pip.', { controls: () => false, watched: false }) },
    voyage: writer('voyage.', { use: (k: string) => (told.push(`voyage.use ${k}`), now.used) }),
    sim: {
      battle: undefined,
      worms: { lookout: null },
      terrain: { piers: now.piers ?? [] },
      character: writer('character.', {
        ...{ flying: false, perch: null, roost: null, saddle: undefined, gliding: false, grounded: true },
      }),
    },
  }
  for (const part of ['toolbox', 'dressing', 'kits', 'together', 'touch']) game[part] = writer(`${part}.`, {})
  const all = writer('', game),
    input = new Input(all as never)
  game.input = input
  told.length = 0
  input.press(code, more)
  return told.join(', ')
}

/** For each key: what it does while building, while walking about, and in a machine. One answer stands for all three. */
const DOES: Record<string, string | [building: string, walking: string, driving: string]> = {
  Tab: 'toolbox.togglePanel true',
  Slash: 'toolbox.togglePanel true',
  KeyQ: ['builder.turn -1', 'builder.turn -1', ''],
  KeyE: ['builder.turn 1', 'builder.turn 1', ''],
  KeyT: 'builder.stand',
  KeyO: 'dressing.dress true',
  KeyR: [
    'builder.straighten, kits.faceAway, sound.tick',
    'builder.straighten, kits.faceAway, sound.tick',
    'driver.flip',
  ],
  KeyX: 'builder.remove',
  Backspace: 'builder.remove',
  Delete: 'builder.remove',
  Space: [
    'character.glide {"speed":8.5,"sink":0.96,"turn":1}',
    'character.glide {"speed":8.5,"sink":0.96,"turn":1}',
    '',
  ],
  KeyB: ['setBuilding false', 'setBuilding true', 'driver.balloons {"seat":{"id":1}}'],
  KeyC: ['builder.copy', 'builder.copy', 'driver.service true'],
  KeyF: 'driver.use',
  KeyH: 'voyage.use H, driver.buildInBay true',
  KeyG: ['voyage.use G, builder.jack', 'voyage.use G, builder.jack', 'driver.service'],
  // Where no boat waits for it, U is the letter of Home.
  KeyU: `voyage.use U, homeward.key.press ${ASK_U}`,
  KeyP: ['kits.pack', 'kits.pack', ''],
  KeyZ: ['together.do {"do":"undo"} then', '', ''],
  KeyY: ['together.do {"do":"redo"}', '', ''],
  KeyI: 'pip.menu',
  KeyM: 'showMap',
  Home: 'homeward.key.press',
  KeyJ: ['', '', 'showMap false, keysWindow.toggle, sound.tick'],
  KeyV: [
    'ui.toast Camera flying: E is up, Q is down',
    'ui.toast Camera flying: E is up, Q is down',
    'ui.toast Camera following',
  ],
  Escape: 'escape',
  Digit0: '',
  Digit1: ['toolbox.choose 0', 'toolbox.choose 0', 'driver.channel {"seat":{"id":1}} 1'],
  Digit9: ['toolbox.choose 8', 'toolbox.choose 8', 'driver.channel {"seat":{"id":1}} 9'],
  KeyW: '',
  KeyA: '',
  KeyS: '',
  KeyD: '',
}
/** The keys that Shift changes. */
const SHIFTED: typeof DOES = {
  KeyZ: ['together.do {"do":"redo"} then', '', ''],
  Digit1: ['driver.assign 1', 'toolbox.choose 0', 'driver.channel {"seat":{"id":1}} 1'],
  Digit9: ['driver.assign 9', 'toolbox.choose 8', 'driver.channel {"seat":{"id":1}} 9'],
}
const STATES: Now[] = [{ building: true }, {}, { building: true, machine }],
  answers = (code: string, more?: object) => STATES.map(now => pressed(code, more, now)),
  three = (a: (typeof DOES)[string]) => (typeof a === 'string' ? [a, a, a] : a)

test('each key does what it always did: building, walking about and in a machine, alone, with Shift and with Alt', () => {
  for (const [code, does] of Object.entries(DOES)) {
    assert.deepEqual(answers(code), three(does), code)
    assert.deepEqual(answers(code, { altKey: true }), three(does), `Alt+${code}`)
    assert.deepEqual(answers(code, { shiftKey: true }), three(SHIFTED[code] ?? does), `Shift+${code}`)
  }
})
test('on the runway of the lookout Space hops, and a second tap opens the wing as soon as there is room', () => {
  const lookout = { trimming: true },
    c = { flying: false, perch: null, roost: null, gliding: false, grounded: true, vel: { z: 5 }, glide: () => room },
    sim = { worms: { lookout }, character: c, input: { jump: false } },
    game = {
      ...{ clock: 1, playing: true, building: false, fly: null, yaw: 0, pitch: 0, sim, view: { looked: 0 } },
      ...{ driver: { machine: null }, matching: { manning: null }, touch: { stick: { x: 0, z: 0 } } },
    },
    input = new Input(game as never),
    opened = () => game.view.looked === -9,
    /** Whether the feet are told to jump in the frame after so many seconds. */
    after = (seconds: number) => {
      game.clock += seconds
      input.wishes(seconds)
      return sim.input.jump
    }
  let room = false
  input.tapSpace()
  assert.deepEqual([after(0.02), after(0.02)], [true, false], 'one hop for one tap')
  c.grounded = false
  input.tapSpace()
  assert.deepEqual([after(0.1), opened()], [false, false], 'too low for the wing')
  room = true
  assert.deepEqual([after(0.1), opened()], [false, true], 'the wing opens without another tap')

  // Nobody is held to a tap of long ago.
  for (const [seconds, trimming] of [
    [0.3, true],
    [0.1, false],
  ] as const) {
    game.view.looked = 0
    room = false
    lookout.trimming = true
    input.tapSpace()
    input.tapSpace()
    lookout.trimming = trimming
    after(seconds)
    room = true
    after(0.01)
    assert.ok(!opened())
  }

  // Away from the runway a tap asks for the wing and nothing else.
  room = false
  c.grounded = true
  lookout.trimming = false
  input.tapSpace()
  assert.equal(after(0.02), false)
})
test('with Cmd or Ctrl a key is the browser’s, except undo', () => {
  for (const held of [{ metaKey: true }, { ctrlKey: true }])
    for (const code of Object.keys(DOES))
      assert.deepEqual(answers(code, held), code === 'KeyZ' ? three(DOES.KeyZ) : ['', '', ''], code)
})
test('the arrows hand on what is held with them, which nudges, raises or tips', () => {
  const held = { shiftKey: false, altKey: true }
  for (const [code, way] of [
    ['ArrowUp', '0 -1'],
    ['ArrowDown', '0 1'],
    ['ArrowLeft', '-1 0'],
    ['ArrowRight', '1 0'],
  ])
    assert.equal(pressed(code, held), `builder.arrow ${way} ${JSON.stringify(held)}`)
})
test('Shift+X takes down the whole build that is aimed at, and X one piece of it', () => {
  assert.equal(pressed('KeyX', { shiftKey: true }, { aimed: 0 }), 'builder.raze')
  assert.equal(pressed('KeyX', {}, { aimed: 0 }), 'builder.remove')
})
test('H, G and U do nothing else where the voyage has a use for them', () => {
  assert.equal(pressed('KeyH', {}, { used: true }), 'voyage.use H')
  assert.equal(pressed('KeyG', {}, { used: true }), 'voyage.use G')
  assert.equal(pressed('KeyU', {}, { used: true }), 'voyage.use U')
})
test('P keeps the browser from printing', () => {
  let kept = 0
  pressed('KeyP', { preventDefault: () => kept++ })
  assert.equal(kept, 1)
})
/** The Home key in a game that is played, and what comes of each press. */
function home() {
  const game = {
      clock: 10,
      playing: true,
      building: false,
      driver: { machine: null as object | null },
      homeward: { why: '', go: () => told.push('go'), key: null as unknown },
      sim: { homeward: { here: true }, character: { saddle: undefined as object | undefined } },
      together: writer('together.', {}),
      voyage: { calls: false, use: () => game.voyage.calls },
    },
    key = (game.homeward.key = new HomeKey(game as never)) as InstanceType<typeof HomeKey>,
    since = (does: () => void) => {
      told.length = 0
      does()
      return told.join(', ')
    }
  return {
    game,
    press: (words?: string) => since(() => key.press(words)),
    u: () => since(() => KEYS.KeyU!(game as never)),
    y: () => since(() => KEYS.KeyY!(game as never)),
    asks: () => key.asks,
    letter: () => key.letter,
    /** So much time goes by, a frame at a time. */
    wait: (seconds: number) =>
      since(() => {
        for (let t = 0; t < seconds; t += 0.05) {
          game.clock += 0.05
          key.frame()
        }
      }),
  }
}
const LINE = 'Press Home again to go back to the start',
  ASKS = `ui.toast ${LINE} 4, sound.tick`,
  GONE = `ui.unsay ${LINE}`
test('Home asks, and goes once when it is pressed again', () => {
  const { press, wait } = home()
  assert.equal(press(), ASKS)
  assert.equal(wait(3.5), '')
  assert.equal(press(), `${GONE}, go`)
  assert.equal(wait(5), '')
  assert.equal(press(), ASKS, 'and the next time it asks again')
})
test('the button asks in its own words, shows for as long as that stands, and goes at the second press', () => {
  const { press, wait, asks } = home(),
    tap = 'Tap Home again to go back to the start'
  assert.ok(!asks())
  assert.equal(press(tap), `ui.toast ${tap} 4, sound.tick`)
  assert.ok(asks())
  assert.equal(wait(4.2), `ui.unsay ${tap}`, 'its own words are taken away')
  assert.ok(!asks())
  press(tap)
  assert.equal(press(tap), `ui.unsay ${tap}, go`)
  assert.ok(!asks())
})
test('the question of the Home key lapses with time, the menu, a seat and building, and is then asked again', () => {
  const lapses: [string, (g: ReturnType<typeof home>['game']) => void, number][] = [
    ['time', () => {}, 4.2],
    ['the menu', g => (g.playing = false), 0.05],
    ['a seat', g => (g.driver.machine = machine), 0.05],
    ['building', g => (g.building = true), 0.05],
  ]
  for (const [what, happens, seconds] of lapses) {
    const { game, press, wait } = home()
    press()
    happens(game)
    assert.equal(wait(seconds), GONE, what)
    game.playing = true
    assert.equal(press(), ASKS, what)
  }
  // Even with no frame between them.
  const { game, press } = home()
  press()
  game.building = true
  assert.equal(press(), `${GONE}, ${ASKS}`)
})
test('somebody who asked while building or from a seat is not taken to have turned to it', () => {
  const { game, press, wait } = home()
  game.building = true
  game.driver.machine = machine
  assert.equal(press(), ASKS)
  assert.equal(wait(1), '')
  assert.equal(press(), `${GONE}, go`)
})
test('what the Home key would be refused is said at once and not asked, and it does nothing in a game', () => {
  const { game, press } = home()
  game.homeward.why = 'Land first'
  assert.equal(press(), 'go', 'going says why not')
  assert.equal(press(), 'go')
  game.homeward.why = ''
  assert.equal(press(), ASKS, 'a refusal is no first press')
  game.homeward.why = 'Stop first'
  assert.equal(press(), `${GONE}, go`, 'nor does a question stand over one')
  game.homeward.why = ''
  game.sim.homeward.here = false
  assert.equal(press(), '')
})
const U_ASKS = `ui.toast ${ASK_U} 4, sound.tick`,
  U_GONE = `ui.unsay ${ASK_U}`
test('U asks, naming itself, and goes at the second press, and it and the Home key answer for each other', () => {
  const { press, u, wait } = home()
  assert.equal(ASK_U, 'Press U again to go back to the start')
  assert.equal(u(), U_ASKS)
  assert.equal(wait(3.5), '')
  assert.equal(u(), `${U_GONE}, go`)
  assert.equal(wait(5), '')
  assert.equal(u(), U_ASKS, 'and the next time it asks again')
  assert.equal(press(), `${U_GONE}, go`)
  press()
  assert.equal(u(), `${GONE}, go`)
  u()
  assert.equal(wait(4.2), U_GONE, 'its question lapses like the other')
})
test('U works while building and in a seat too, and Y still only redoes', () => {
  const { game, u, y, asks, letter } = home()
  game.building = true
  assert.ok(letter())
  for (let i = 0; i < 4; i++) assert.equal(y(), 'together.do {"do":"redo"}')
  assert.ok(!asks())
  assert.equal(u(), U_ASKS)
  assert.equal(u(), `${U_GONE}, go`)
  game.driver.machine = machine
  assert.ok(letter())
  assert.equal(y(), '')
  assert.equal(u(), U_ASKS)
})
test('where a boat waits for U it gets her, and the button shows no letter', () => {
  const { game, u, asks, letter } = home()
  game.voyage.calls = true
  assert.ok(!letter())
  assert.equal(u(), '')
  assert.equal(u(), '')
  assert.ok(!asks())
})
test('U is refused as the Home key is, in the same words, and does nothing in a game', () => {
  const { game, u, letter } = home()
  for (const why of ['Land first', 'Stop first', 'Get off the worm first']) {
    game.homeward.why = why
    assert.equal(u(), 'go', 'going says why not')
  }
  game.homeward.why = ''
  game.sim.character.saddle = {}
  assert.ok(!letter(), 'on the back of a companion no letter shows')
  game.sim.character.saddle = undefined
  game.sim.homeward.here = false
  assert.ok(!letter())
  assert.equal(u(), '')
})
test('V goes to the pier while the map is open on an island that has one', () => {
  map.isOpen = true
  assert.equal(pressed('KeyV', {}, { piers: [1] }), 'voyage.toPier')
  assert.equal(pressed('KeyV'), 'ui.toast Camera flying: E is up, Q is down')
  map.isOpen = false
})
test('in the window of the flying keys, W, A, S and D choose one, again lets go of it, and a number sets it', () => {
  keysWindow.isOpen = true
  for (const k of ['w', 'a', 's', 'd']) {
    const code = `Key${k.toUpperCase()}`
    pressed(code, {}, { machine })
    assert.equal(keysWindow.key, k)
    assert.equal(pressed('Digit3', {}, { machine }), 'driver.setKey 3')
    assert.equal(pressed('Digit0', {}, { machine }), 'driver.setKey null')
    pressed(code, {}, { machine })
    assert.equal(keysWindow.key, null)
  }
  keysWindow.isOpen = false
})
test('the page is listened to in the same order and with the same options as ever', () => {
  const input = new Input({ touch: { bind: (on: unknown) => told.push(`touch ${on === view}`) } } as never)
  told.length = 0
  input.bind()
  assert.deepEqual(told, [
    'touch true',
    'window mousemove',
    'window mousedown',
    'window mouseup',
    'window contextmenu',
    'window wheel {"passive":true}',
    'document pointerlockchange',
    'window blur',
    'window pagehide',
    'window pageshow',
    'window keyup',
    'window keydown',
  ])
})
