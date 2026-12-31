import assert from 'node:assert/strict'
import { beforeEach, test, type TestContext } from 'node:test'
import { BUSY, openSurface, steady, stillThere, type Surface } from '../src/render/surface.ts'
import { canvas } from './graphics-card.ts'

// A browser that takes away what the game draws on: before the start, during it, and again while it gives it back.

type Card = ReturnType<typeof canvas>
let replaced: Card[] = [],
  told: string[] = [],
  /** What the canvases that take the place of the first are like. */
  born = (_c: Card) => {}
/** A canvas on the page. Another can take its place. */
function onPage() {
  const c = canvas()
  Object.assign(c.element, {
    cloneNode: () => {
      const next = onPage()
      born(next)
      replaced.push(next)
      return next.element
    },
    replaceWith: () => Object.assign(c.element, { isConnected: false }),
  })
  return c
}
beforeEach(() => {
  replaced = []
  told = []
  born = () => {}
  Object.assign(document, { hidden: false })
})
/** Lets this much time pass, and all that waits for it happen. */
async function pass(t: TestContext, ms: number) {
  for (let i = 0; i < ms; i += 50) {
    t.mock.timers.tick(50)
    for (let k = 0; k < 6; k++) await Promise.resolve()
  }
}
/** Starts opening, and says how it went as soon as it did. */
function opening(t: TestContext, c: Card) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  const how: Partial<Surface> & { why?: Error } = {}
  openSurface(c.element, facts => told.push(facts)).then(
    s => Object.assign(how, s),
    (e: Error) => (how.why = e),
  )
  return how
}

test('a surface that is there is used at once', async t => {
  const c = onPage(),
    how = opening(t, c)
  await pass(t, 0)
  for (let k = 0; k < 6; k++) await Promise.resolve()
  assert.equal(how.renderer?.domElement, c.element)
  assert.equal(replaced.length, 0)
  assert.deepEqual(told, [])
})

test('one that is lost before the start is waited for, on the same canvas', async t => {
  const c = onPage()
  c.state.lost = true
  const how = opening(t, c)
  await pass(t, 500)
  assert.deepEqual(how, {})
  let kept = false
  c.fire('webglcontextlost', () => (kept = true))
  assert.ok(kept, 'nobody asked for it back')
  // Given back and gone again in one breath: not yet.
  c.fire('webglcontextrestored')
  await pass(t, 100)
  assert.deepEqual(how, {})
  c.state.lost = false
  c.fire('webglcontextrestored')
  await pass(t, 50)
  assert.equal(how.renderer?.domElement, c.element)
})

test('one that never comes back is replaced, and the mouse goes along', async t => {
  const c = onPage(),
    mouse = async () => {}
  c.element.requestPointerLock = mouse
  c.state.lost = true
  const how = opening(t, c)
  await pass(t, 2600)
  assert.equal(how.renderer?.domElement, replaced[0].element)
  assert.match(
    told[0],
    /^Graphics at the start: full lost, then full came at try 2; lost now: false; .* at .*; largest texture 4096; memory /,
  )
  assert.equal(how.renderer?.domElement.requestPointerLock, mouse)
  // The first is forgotten, whatever becomes of it.
  c.state.lost = false
  c.fire('webglcontextrestored')
})

test('a surface lost while the renderer is made is no failure', async t => {
  const c = onPage()
  c.state.asked = what => {
    if (what === 'getShaderPrecisionFormat') c.state.lost = true
  }
  const how = opening(t, c)
  await pass(t, 1000)
  assert.equal(how.renderer?.domElement, replaced[0].element)
})

test('a device that has no room for it for several seconds says so in plain words', async t => {
  const c = onPage()
  c.state.lost = true
  born = next => {
    if (replaced.length) next.element.getContext = () => null
    else next.state.lost = true
  }
  const how = opening(t, c)
  await pass(t, 4000)
  assert.deepEqual(how, {})
  await pass(t, 9000)
  assert.equal(how.why?.message, BUSY)
  assert.equal(replaced.length, 4)
  assert.match(
    told.join('|'),
    /^Graphics at the start: full lost, full lost, full null, light null, light null; lost now: none; [^|]*$/,
  )
})

test('a device that gives only the lighter kind starts with that, and says so', async t => {
  const c = onPage(),
    asked: unknown[] = []
  c.state.lost = true
  born = next => {
    next.element.getContext = ((_: string, how: WebGLContextAttributes) => {
      asked.push(how.depth)
      next.state.lost = !how.depth
      return next.gl
    }) as never
  }
  const how = opening(t, c)
  await pass(t, 9000)
  assert.ok(how.renderer && how.light)
  assert.deepEqual([...new Set(asked)], [false, true])
  assert.match(told.at(-1)!, /full lost, full lost, full lost, then light came at try 4/)
})

test('one that is lost while the game loads is opened again', async t => {
  const c = onPage(),
    how = opening(t, c)
  await pass(t, 50)
  const first = how as Surface
  assert.equal(await stillThere(first), first)
  c.state.lost = true
  const next = await stillThere(first, facts => told.push(facts))
  assert.equal(next.renderer.domElement, replaced[0].element)
  assert.match(told[0], /lost while loading, then full came at try 1/)
})

test('out of sight it does not use up its tries', async t => {
  const c = onPage(),
    seen: (() => void)[] = []
  Object.assign(document, { hidden: true, addEventListener: (_: string, f: () => void) => seen.push(f) })
  c.state.lost = true
  const how = opening(t, c)
  await pass(t, 60_000)
  assert.equal(replaced.length, 0)
  for (const f of seen) f()
  await pass(t, 50)
  assert.equal(how.renderer?.domElement, replaced[0].element)
})

test('a browser that cannot draw at all is not waited for', async t => {
  const c = onPage()
  c.element.getContext = () => null
  const how = opening(t, c)
  await pass(t, 50)
  assert.match(how.why?.message ?? '', /creating WebGL context/)
})

test('other trouble with the renderer is not taken for a lost surface', async t => {
  const c = onPage()
  c.state.asked = what => {
    if (what === 'getShaderPrecisionFormat') throw new Error('Something else')
  }
  const how = opening(t, c)
  await pass(t, 200)
  assert.equal(how.why?.message, 'Something else')
})

test('a renderer on a surface that is lost again while it comes back stays as it is until the next time', t => {
  const c = onPage(),
    r = steady(c.element, c.gl, {}),
    { capabilities } = r
  t.mock.method(console, 'log', () => {})
  c.state.lost = true
  c.fire('webglcontextlost')
  // Already gone when it is told.
  assert.doesNotThrow(() => c.fire('webglcontextrestored'))
  // Gone at each question three.js asks as it begins again.
  for (const last of ['getExtension', 'getShaderPrecisionFormat', 'getParameter']) {
    c.state.lost = false
    c.state.asked = what => {
      if (what === last) c.state.lost = true
    }
    assert.doesNotThrow(() => c.fire('webglcontextrestored'), last)
    assert.ok(c.state.lost)
    assert.equal(r.capabilities, capabilities, last)
    c.fire('webglcontextlost')
  }
  c.state.asked = () => {}
  c.state.lost = false
  c.fire('webglcontextrestored')
  assert.notEqual(r.capabilities, capabilities, 'it did not begin again')
})
