import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { node, Speakers, started } from './speakers.ts'

// Hands, keys and sounds, on a page that is only pretended.
type Heard = (e: object) => void
const listeners = new Map<string, Heard[]>(),
  view = {},
  listen = (type: string, f: Heard) => listeners.set(type, [...(listeners.get(type) ?? []), f])
const doc = {
  hidden: false,
  pointerLockElement: view,
  hasFocus: () => true,
  getElementById: () => view,
  addEventListener: listen,
  body: { classList: { toggle() {} } },
  createElement: () => ({}),
}
Object.assign(globalThis, {
  __RECORDED__: [],
  __BUILD__: 'test',
  document: doc,
  window: globalThis,
  addEventListener: listen,
  location: { pathname: '/' },
  matchMedia: () => ({ matches: false }),
  localStorage: { getItem: () => null, setItem() {} },
  HTMLButtonElement: class {},
  AudioContext: Speakers,
  Audio: class {
    paused = true
    pause() {}
  },
})
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export let visit = null
  export const ISLAND = { sound: {} }, WORLD = 'island', page = { screenAt: -1e9 }, settings = {}
  export const map = { isOpen: false }, tags = { add: no, remove: no }, hud = { show: no }, wardrobe = { look: {} }
  export const keysWindow = { isOpen: false, key: null, toggle(on) { this.isOpen = on } }
  export const sound = { tick: no, flap: no, deny: no, snap: no, pop: no, pull: no }
  export const ui = { panelOpen: false, wheel: {}, kits: [], toast: t => said.push(t), hotbar: no }
  export const ACCOUNTS = '', RELAY = '', friends = {}, games = {}, together = {}
`)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { map, keysWindow, said, ui } = await import(stub),
  { Input } = await import('../src/game/input.ts'),
  { Matching } = await import('../src/game/matching.ts'),
  { Fighting } = await import('../src/game/fighting.ts'),
  { Driver } = await import('../src/game/driver.ts'),
  { Together } = await import('../src/game/together.ts'),
  { Show } = await import('../src/game/show.ts'),
  { askForSound, Music, Sound } = await import('../src/audio.ts'),
  { Arena } = await import('../src/audio/arena.ts'),
  { Forts } = await import('../src/audio/forts.ts')

const no = () => {},
  fire = (type: string, e: object) => {
    for (const f of listeners.get(type) ?? []) f({ target: view, preventDefault: no, ...e })
  },
  later = (ms: number) => new Promise(done => setTimeout(done, ms))
/** Our seat at the page: a game with only what hands touch. */
function hands(sim: object) {
  const acts: string[] = [],
    game = {
      playing: true,
      choosing: false,
      yaw: 0,
      pitch: 0,
      dressing: {},
      toolbox: {},
      builder: { release: no },
      driver: { releaseChannel: no },
      emotes: { stop: no, key: () => false },
      homeward: { busy: false },
      touch: { bind: no, stick: { x: 0, z: 0 } },
      fighting: { battleKey: () => false } as object,
      plan: { on: false },
      placing: { asks: () => false, cancel: no },
      view: {},
      sling: { on: false },
      lock: no,
      showMap: (on = !map.isOpen) => (map.isOpen = on),
      together: { do: (a: { do: string }) => acts.push(a.do), shareKey: () => false },
      catapults: { update: no },
      sim: { input: {}, character: { pos: { y: 5 } }, ...sim },
      matching: {} as InstanceType<typeof Matching>,
      input: {} as InstanceType<typeof Input>,
    }
  game.matching = new Matching(game as never)
  game.input = new Input(game as never)
  game.input.bind()
  return { game, acts }
}
beforeEach(() => {
  listeners.clear()
  map.isOpen = false
  doc.hidden = false
  said.length = 0
})

test('the click that shuts the map does not fire a drawn catapult, and the next one does', async () => {
  const place = { id: 0, n: 0, name: 'me', out: null, facing: 0, at: { x: 0, y: 0, z: 0 } },
    match = { me: 0, phase: 'play', news: [], places: [place], of: () => place, rules: { guns: [{ wait: 0 }] } },
    { game, acts } = hands({ match }),
    click = () => {
      fire('mousedown', { button: 0 })
      fire('mouseup', { button: 0 })
    }
  click()
  assert.equal(game.matching.drawn, 0)
  await later(320)
  game.matching.update(0.4)
  fire('keydown', { code: 'KeyM' })
  assert.ok(map.isOpen)
  click()
  assert.ok(!map.isOpen)
  assert.deepEqual(acts, [])
  assert.ok(game.matching.drawn! > 0, 'it stays drawn')
  click()
  assert.deepEqual(acts, ['fire'])
})
test('a shortcut of the browser does nothing in a match: Cmd+U does not take a fort down', () => {
  const place = { id: 0, n: 0, name: 'me', out: null, facing: 0, at: { x: 0, y: 0, z: 0 } },
    match = { me: 0, phase: 'build', news: [], places: [place], of: () => place, rules: { guns: [{ wait: 0 }] } },
    { acts } = hands({ match })
  fire('keydown', { code: 'KeyU', metaKey: true })
  fire('keydown', { code: 'KeyU', ctrlKey: true })
  assert.deepEqual(acts, [])
  fire('keydown', { code: 'KeyU' })
  assert.deepEqual(acts, ['scrap'])
})
test('the keys that open the quick search of Firefox do not, whatever keyboard has them, and other keys are left alone', () => {
  Object.assign(hands({ battle: { me: 0 } }).game.toolbox, { choose: no })
  const kept = (e: object) => {
    let stopped = false
    fire('keydown', { preventDefault: () => (stopped = true), ...e })
    return stopped
  }
  assert.ok(kept({ code: 'Digit4', key: "'" }), 'a French 4')
  assert.ok(kept({ code: 'Digit7', key: '/', shiftKey: true }), 'a German Shift+7')
  assert.ok(!kept({ code: 'Digit4', key: '4' }))
})
test('Shift and the wheel zoom with a piece in hand, also where the browser turns the wheel sideways for Shift', () => {
  const turned: number[] = [],
    { game } = hands({}),
    zoom = () => (game as unknown as { zoom: number }).zoom
  Object.assign(game, { zoom: 1, toolbox: { held: {} }, builder: { release: no, turn: (n: number) => turned.push(n) } })
  fire('wheel', { deltaX: 0, deltaY: 100 })
  assert.deepEqual([turned, zoom()], [[1], 1], 'the wheel alone turns the piece')
  fire('wheel', { deltaX: 0, deltaY: 100, shiftKey: true })
  assert.deepEqual([turned, zoom()], [[1], 1.12], 'a wheel that stays upright')
  fire('wheel', { deltaX: -100, deltaY: 0, shiftKey: true })
  assert.deepEqual([turned, zoom()], [[1], 1.12 * 0.88], 'one turned sideways, the other way')
  // Two fingers moved sideways on a trackpad are nothing without Shift.
  fire('wheel', { deltaX: 100, deltaY: 0 })
  assert.deepEqual([turned, zoom()], [[1], 1.12 * 0.88])
})
test('undo and redo are the keys marked Z and Y on a German keyboard, Ctrl+Z on a French one, and the same as ever on a US one', () => {
  const { game, acts } = hands({}),
    does = (e: object) => {
      acts.length = 0
      fire('keydown', e)
      return acts.join()
    }
  Object.assign(game, { building: true })
  // US, with every way of holding something else.
  for (const more of [{}, { ctrlKey: true }, { metaKey: true }])
    assert.equal(does({ code: 'KeyZ', key: 'z', ...more }), 'undo')
  assert.equal(does({ code: 'KeyZ', key: 'Z', shiftKey: true }), 'redo')
  assert.equal(does({ code: 'KeyZ', key: 'Z', shiftKey: true, ctrlKey: true }), 'redo')
  assert.equal(does({ code: 'KeyY', key: 'y' }), 'redo')
  assert.equal(does({ code: 'KeyY', key: 'y', ctrlKey: true }), '', 'the browser’s')
  // German: the two have changed places.
  assert.equal(does({ code: 'KeyY', key: 'z' }), 'undo')
  assert.equal(does({ code: 'KeyY', key: 'z', ctrlKey: true }), 'undo')
  assert.equal(does({ code: 'KeyZ', key: 'y' }), 'redo')
  // French: Z is where W is, and walks. With Ctrl it is undo.
  assert.equal(does({ code: 'KeyW', key: 'z' }), '')
  assert.equal(does({ code: 'KeyW', key: 'z', ctrlKey: true }), 'undo')
  // Letters of another script leave the keys where they are.
  assert.equal(does({ code: 'KeyZ', key: 'я' }), 'undo')
})
test('a page that the Back button brings back as it was loads again, so that it does not save an old island', () => {
  let loaded = 0
  Object.assign(location, { reload: () => loaded++ })
  const { game } = hands({})
  Object.assign(game.together, { host: null, guest: null })
  fire('pageshow', { persisted: false })
  assert.equal(loaded, 0)
  fire('pageshow', { persisted: true })
  assert.equal(loaded, 1)
})
test('no key stays down after Cmd, which hides its release on a Mac', () => {
  const { game } = hands({})
  fire('keydown', { code: 'MetaLeft', metaKey: true })
  fire('keydown', { code: 'KeyA', metaKey: true })
  fire('keyup', { code: 'MetaLeft' })
  assert.deepEqual([...game.input.keys], [])
  // Walking, and letting go of W during Cmd+Z.
  fire('keydown', { code: 'KeyW' })
  assert.deepEqual([...game.input.keys], ['KeyW'])
  fire('keydown', { code: 'MetaLeft', metaKey: true })
  fire('keyup', { code: 'MetaLeft' })
  assert.deepEqual([...game.input.keys], [])
})
test('a skill shuts the map, so that it is aimed, and waits while the castle is seen from above', () => {
  const me = {
      hero: { skills: [{ id: 'grapple' }, { id: 'smoke' }, { id: 'vanish' }] },
      wait: [0, 0],
      charge: 0,
      intent: { skill: [false, false, false] },
    },
    { game } = hands({ battle: { me: 0, phase: 'wave', heroes: [me], of: () => me } }),
    fighting = new Fighting(game as never)
  game.plan.on = true
  fighting.battleKey('KeyQ')
  assert.deepEqual(me.intent.skill, [false, false, false])
  game.plan.on = false
  map.isOpen = true
  fighting.battleKey('KeyQ')
  assert.deepEqual(me.intent.skill, [true, false, false])
  assert.ok(!map.isOpen)
})
test('losing the seat puts the flying keys away', () => {
  let stood = 0
  const driver = new Driver({
    sim: { build: { parts: new Map() }, character: { stand: () => stood++ } },
  } as never)
  driver.machine = { seat: { id: 7 } } as never
  keysWindow.isOpen = true
  driver.refresh()
  assert.equal(driver.machine, null)
  assert.equal(stood, 1)
  assert.ok(!keysWindow.isOpen)
})
test('a hero stops fighting when nobody is looking at the page', () => {
  const intent = { x: 1, z: 1, attack: true, alt: true, help: true },
    game = {
      input: { keys: new Set(['KeyW']) },
      sim: { input: {} },
      driver: {},
      fighting: { me: { intent } },
      saveIn: 9,
    },
    away = Object.assign(Object.create(Together.prototype), { game, advance: no })
  away.unseen(0.1)
  assert.deepEqual(intent, { x: 0, z: 0, attack: false, alt: false, help: false })
})
test('it is said once that an island is not being saved, and again after it has been', () => {
  const show = new Show({} as never) as unknown as { saved(ok: boolean): void }
  for (const ok of [true, false, false, false]) show.saved(ok)
  assert.equal(said.length, 1)
  show.saved(true)
  show.saved(false)
  assert.equal(said.length, 2)
})

test('a picture that the browser does not give back is spoken of until it returns, and a short loss is not', () => {
  const none = () => {},
    asked = { times: 0 },
    stage = {
      interrupted: false,
      camera: {},
      renderer: { domElement: {} },
      render: none,
      recover: () => asked.times++,
    },
    drawn = { update: none },
    game = {
      sim: { character: { swimming: true } },
      figure: { ...drawn, jets: [] },
      dressing: {},
      toolbox: {},
      emotes: {},
      together: {},
      sight: { draw: none },
      parts: drawn,
      people: drawn,
      world: drawn,
      drawn: [drawn],
      news: drawn,
      effects: drawn,
      saveIn: 1e9,
      stage,
    },
    show = new Show(game as never),
    pass = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        show.frame(1 / 60, null)
        ui.toasting = said.length > 0
      }
    }
  Object.assign(show, {
    trails: () => ({}),
    cushions: none,
    names: none,
    notice: none,
    noise: none,
    windows: none,
  })
  let hushed = 0
  ui.hush = () => hushed++
  said.length = 0
  stage.interrupted = true
  pass(1)
  stage.interrupted = false
  pass(5)
  assert.deepEqual([said.length, hushed], [0, 0])
  assert.ok(asked.times > 0, 'nobody asked for a backup picture')
  stage.interrupted = true
  pass(5)
  assert.deepEqual(said, ['The picture has stopped. Reload the game to bring it back'])
  // The message has faded and the picture is still gone.
  said.length = 0
  ui.toasting = false
  pass(1)
  assert.equal(said.length, 1)
  stage.interrupted = false
  pass(1)
  assert.deepEqual([said.length, hushed], [1, 1])
  said.length = 0
  ui.toasting = false
})

test('many of a kind in one moment sound once, and the next one sounds again', async () => {
  const sound = new Sound()
  sound.start()
  const count = (f: () => void) => {
    started.length = 0
    f()
    return started.length
  }
  for (const f of [
    () => sound.snap(8),
    () => sound.pull(),
    () => sound.crack(),
    () => sound.pop(),
    () => sound.hum(false),
    () => sound.hiss(),
  ]) {
    const one = count(f)
    assert.ok(one > 0)
    await later(80)
    assert.equal(
      count(() => {
        for (let i = 0; i < 66; i++) f()
      }),
      one,
    )
  }
  // A whole build coming down is heard through the pieces.
  assert.ok(count(() => sound.snap(24, 1, 'stamp')) > 0)
})
test('nothing is saved up to sound while the page is hidden', async () => {
  const sound = new Sound(),
    forts = new Forts(),
    arena = new Arena(),
    ctx = new Speakers() as never
  sound.start()
  forts.start(ctx, node() as never, {} as never)
  Object.assign(arena, { ctx, out: node(), sheet: {} })
  const all = () => {
    started.length = 0
    sound.snap(8)
    sound.pull()
    sound.crack()
    forts.play('hit')
    arena.play('hit')
    return started.length
  }
  doc.hidden = true
  assert.equal(all(), 0)
  doc.hidden = false
  await later(80)
  assert.ok(all() >= 6)
})
test('nothing is saved up to sound while the browser still waits for a click', async () => {
  const sound = new Sound(),
    forts = new Forts(),
    arena = new Arena(),
    own = sound.start() as unknown as Speakers,
    ctx = new Speakers()
  forts.start(ctx as never, node() as never, {} as never)
  Object.assign(arena, { ctx, out: node(), sheet: {} })
  const count = (f: () => void) => {
    started.length = 0
    f()
    return started.length
  }
  const each = [() => sound.step(), () => sound.snap(8), () => forts.play('hit'), () => arena.play('hit')]
  own.state = ctx.state = 'suspended'
  assert.deepEqual(each.map(count), [0, 0, 0, 0])
  own.state = ctx.state = 'running'
  await later(80)
  assert.ok(each.map(count).every(n => n > 0))
})
test('every touch asks for the sound again, for as long as the browser holds it back', async () => {
  const page = new EventTarget(),
    had = globalThis.addEventListener,
    sound = new Sound()
  let songs = 0
  globalThis.addEventListener = page.addEventListener.bind(page) as typeof had
  try {
    askForSound(sound, { start: () => songs++ } as never)
  } finally {
    globalThis.addEventListener = had
  }
  const touch = () => ['pointerdown', 'pointerup', 'touchend'].forEach(e => page.dispatchEvent(new Event(e)))
  touch()
  const speakers = sound.start() as unknown as Speakers
  // A call comes in. The first touch after it is still refused, and the next one is not.
  speakers.state = 'interrupted'
  speakers.resume = () => Promise.reject(new Error('not yet'))
  touch()
  await later(0)
  speakers.resume = async () => void (speakers.state = 'running')
  songs = 0
  touch()
  assert.equal(speakers.state, 'running')
  assert.ok(songs > 0, 'and the music is asked for too')
})
/** Music with a player that is only pretended, playing the first of two songs. */
function radio(player: object, begun: boolean) {
  const music = Object.assign(Object.create(Music.prototype), {
    player,
    songs: [{ id: 'one' }, { id: 'two' }],
    song: 'one',
    wanted: true,
    begun,
    level: 0.5,
    fading: 0,
  })
  music.load = () => Object.assign(player, { src: music.song })
  return music as InstanceType<typeof Music>
}
test('music that a phone refuses at the touch of a finger is asked for again when the finger lifts', async () => {
  let asked = 0,
    allowed = false
  const player = {
    paused: true,
    src: '',
    play() {
      asked++
      if (!allowed) return Promise.reject(Object.assign(new Error('not yet'), { name: 'AbortError' }))
      this.paused = false
      return Promise.resolve()
    },
    pause() {
      this.paused = true
    },
  }
  const music = radio(player, false),
    speakers = { createGain: node, createMediaElementSource: node, destination: {} } as never
  music.start(speakers)
  await later(0)
  assert.deepEqual([asked, music.playing], [1, false], 'the touch asks, and is refused')
  allowed = true
  music.start(speakers)
  await later(0)
  assert.deepEqual([asked, music.playing], [2, true], 'the lift asks again')
  music.start(speakers)
  assert.equal(asked, 2, 'and once it plays nothing asks any more')
})
test('short songs leave time for the island, and Next cancels the wait', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let now = 0
  t.mock.method(performance, 'now', () => now)
  t.mock.method(Math, 'random', () => 0.5)
  const pass = (ms: number) => {
    now += ms
    t.mock.timers.tick(ms)
  }
  const ids = ['first-light', 'still-water', 'low-tide'],
    heard: string[] = []
  __RECORDED__.push(...ids.map(id => id + '.m4a'))
  t.after(() => {
    __RECORDED__.length = 0
  })
  const music = new Music(ids, undefined, true, id => heard.push(id)),
    player = music['player'],
    speakers = {
      createGain: () => ({ ...node(), context: { currentTime: 0 } }),
      createMediaElementSource: node,
      destination: {},
    } as never
  music['load'] = () => {
    Object.assign(player, { src: music.song, ended: false })
  }
  player.play = async () => {
    Object.assign(player, { paused: false })
  }
  const end = () => {
    Object.assign(player, { ended: true, paused: true })
    player.onended!(new Event('ended'))
  }
  music.away(false)
  music.start(speakers)
  end()
  pass(10000)
  music.start(speakers)
  assert.ok(!music.playing, 'a tap during the rest leaves the song over')
  for (const pause of [
    (on: boolean) => music.want(!on),
    (on: boolean) => music.away(on),
    (on: boolean) => {
      doc.hidden = on
      fire('visibilitychange', {})
    },
  ]) {
    pause(true)
    pass(60000)
    pause(false)
  }
  pass(19999)
  assert.deepEqual(heard, [], 'only 29.999 seconds on the island')
  pass(1)
  assert.deepEqual(heard, [ids[1]])
  assert.ok(music.playing)
  end()
  pass(1000)
  music.next()
  assert.ok(music.playing)
  pass(40000)
  assert.equal(music.song, ids[2], 'the skipped rest cannot skip another song later')
  assert.deepEqual(heard, [ids[1]])
})

test('the song changes on a phone that will not have its music made quieter', async () => {
  // An iPhone says 1 whatever was asked, so a fade that reads the volume back never ends.
  const player = {
    paused: false,
    src: 'one',
    get volume() {
      return 1
    },
    set volume(_: number) {},
    play: async () => {},
    pause: no,
  }
  const music = radio(player, true)
  music.turn('two')
  await later(1100)
  assert.equal(player.src, 'two')
})
test('a browser without sound can still play', () => {
  const had = Reflect.get(globalThis, 'AudioContext')
  Reflect.deleteProperty(globalThis, 'AudioContext')
  try {
    const sound = new Sound()
    sound.prepare()
    assert.equal(sound.start(), null)
    sound.snap(8)
    sound.mute(true)
    const music = Object.create(Music.prototype)
    music.start(null)
    assert.ok(!music.begun)
  } finally {
    Object.assign(globalThis, { AudioContext: had })
  }
})
