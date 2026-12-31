// Mixing baked light anew works from the last bake on this computer. That must be a bake of the model as it is now.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'

const OLD = Buffer.from('a model'),
  NEW = Buffer.from('a model that was changed'),
  MASK = Buffer.from([0b10110000, 7]),
  LIGHTS = ['mill-map', 'mill-half', 'mill-points', 'mill-air']

const TOOLS = ['build_assets.py', 'lightfile.py', 'whose.py']
/** A small copy of the repository, with a pack's model and its light in place and a bake kept, as `mix:mill` finds them. */
function place(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-mix-'))
  t.after(() => rmSync(dir, { recursive: true }))
  for (const d of ['blender/.light', 'islands/models', 'public/assets']) mkdirSync(join(dir, d), { recursive: true })
  for (const f of TOOLS) copyFileSync(new URL(`../blender/${f}`, import.meta.url), join(dir, 'blender', f))
  const of = [{ site: 'mill', map: ['mill-map', 'mill-half'], points: 'mill-points' }]
  writeFileSync(join(dir, 'islands/models/mill.json'), JSON.stringify({ light: { of, air: 'mill-air' } }))
  writeFileSync(join(dir, 'blender/place.json'), '{"turn":0}')
  const at = (name: string) => join(dir, 'public/assets', name),
    waiting = join(dir, 'blender/.light/mill.glb')
  const light = (name: string, model: Buffer, raw: Buffer) => {
    const head = Buffer.from(JSON.stringify({ model: crc32(model) })),
      long = Buffer.alloc(4)
    long.writeUInt32LE(head.length)
    writeFileSync(at(`${name}.light`), Buffer.concat([Buffer.from('LITE'), long, head, deflateSync(raw)]))
  }
  writeFileSync(at('mill.glb'), OLD)
  for (const name of LIGHTS) light(name, OLD, Buffer.concat([MASK, Buffer.from(name)]))
  /** Everything that is in place, byte for byte. */
  const all = () =>
    Object.fromEntries(readdirSync(join(dir, 'public/assets')).map(f => [f, readFileSync(at(f), 'hex')]))
  /** The model that is in place, and the ones that its files of light say they are for. */
  const stands = () => ({
    model: readFileSync(at('mill.glb'), 'utf8'),
    far: existsSync(at('mill-far.glb')) && readFileSync(at('mill-far.glb'), 'utf8'),
    light: LIGHTS.map(name => {
      const b = readFileSync(at(`${name}.light`))
      return (JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4))) as { model: number }).model
    }),
  })
  return { dir, at, light, waiting, all, stands }
}
const whole = (model: Buffer) => ({
  model: model.toString(),
  far: model.toString(),
  light: LIGHTS.map(() => crc32(model)),
})
/**
 * Runs the real `mix:mill` there, from blender/build_assets.py on. Blender, numpy and the sums on light are stood in for: which
 * models it is for, what it says and what it puts in place are the tool's own. `baked` is the model that the kept layers say
 * they are from.
 */
function mix(dir: string, baked: Buffer | null) {
  const run = spawnSync(
    'python3',
    [
      '-c',
      `
import os, runpy, shutil, sys, types
code, baked = sys.argv[1:]
sys.path.insert(0, code)
mask = bytes(${JSON.stringify([...MASK])})
class Any:
    def __getattr__(self, name): return self
    def __call__(self, *a, **k): return self
    def __iter__(self): return iter(())
    def tobytes(self): return mask
    __getitem__ = __lt__ = __add__ = __radd__ = __mul__ = __call__
class Kept(dict):
    def __missing__(self, key): return Any()
np = sys.modules['numpy'] = Any()
np.load = lambda path: Kept(model=int(baked)) if baked else Kept()
stand = lambda name, **what: sys.modules.update({name: types.SimpleNamespace(**what)})
keep, out = os.path.join(code, '.light'), os.path.join(code, '..', 'public', 'assets')
stand('bpy'); stand('kit', reset=lambda: None); stand('lightmap', WIDE=512)
stand('bake', KEEP=keep, OUT=out, LIGHTS=('fire',), grid=lambda *a: (0, 0))
stand('far', far_of=lambda path: shutil.copy(path, path[:-4] + '-far.glb'))
stand('mill_light', MIX={'fire': 1}, LOW=0, HIGH=0, CELLS=0)
import lightfile
lightfile.grade = lightfile.pool = lightfile.fill = lambda *a: Any()
lightfile.halve = lambda *a: (Any(), Any())
lightfile.put_map = lightfile.put_points = lightfile.put_air = lambda name, *a: lightfile.write(name, a[-1], mask)
sys.argv = ['blender', '--', 'mix:mill']
runpy.run_path(os.path.join(code, 'build_assets.py'))
`,
      join(dir, 'blender'),
      baked ? String(crc32(baked)) : '',
    ],
    { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } },
  )
  return { said: run.stderr.trim(), code: run.status, told: run.stdout }
}
const python = spawnSync('python3', ['--version']).status === 0,
  skip = python ? false : 'needs python3',
  DONE = { said: '', code: 0 },
  AGAIN = /Bake it again: node blender\/build\.mjs light:mill$/
/** What came of it, without what it told on the way. */
const done = ({ said, code }: ReturnType<typeof mix>) => ({ said, code })

test('light is mixed anew only for the model that it was baked from', { skip }, t => {
  const { dir, at, all, stands } = place(t)
  assert.deepEqual(done(mix(dir, OLD)), DONE)
  assert.deepEqual(stands(), whole(OLD))
  writeFileSync(at('mill.glb'), NEW)
  const before = all(),
    { said, code } = mix(dir, OLD)
  assert.match(said, /^mill\.glb is not the model that the light kept on this computer was baked from\./)
  assert.match(said, AGAIN)
  assert.equal(code, 1)
  assert.deepEqual(all(), before, 'nothing was written')
  // Somebody put the model that was baked in place by hand: what the light in place says does not matter then.
  assert.deepEqual(done(mix(dir, NEW)), DONE)
  assert.deepEqual(stands(), whole(NEW))
})
test('a bake that failed only as its light was mixed is finished by mixing it', { skip }, t => {
  const { dir, waiting, stands } = place(t)
  writeFileSync(waiting, NEW)
  const { told, ...rest } = mix(dir, NEW)
  assert.deepEqual(rest, DONE)
  assert.match(told, /^-- mill\.glb from the last bake is put in place with its light$/m)
  assert.deepEqual(stands(), whole(NEW), 'the models of that bake are in place, with their light and their far file')
  assert.ok(!existsSync(waiting))
  assert.deepEqual(done(mix(dir, NEW)), DONE, 'and it can be mixed again as ever')
  assert.deepEqual(stands(), whole(NEW))
})
test('models that wait from a bake that kept no light are left alone', { skip }, t => {
  const { dir, at, waiting, stands, all } = place(t)
  writeFileSync(waiting, NEW)
  // The kept layers are from the bake before, whether they say so or are from before that was written down.
  for (const baked of [OLD, null]) {
    const { told, ...rest } = mix(dir, baked)
    assert.deepEqual(rest, DONE)
    assert.doesNotMatch(told, /from the last bake/)
    assert.deepEqual(stands(), whole(OLD))
    assert.equal(readFileSync(waiting, 'utf8'), NEW.toString())
  }
  // And with another model in place the rule decides as if nothing waited.
  writeFileSync(at('mill.glb'), 'a third model')
  const before = all()
  for (const baked of [OLD, null]) assert.match(mix(dir, baked).said, AGAIN)
  assert.deepEqual(all(), before)
})
test('a bake from before the model was written down goes by the light that is in place', { skip }, t => {
  const { dir, at, light, stands } = place(t)
  assert.deepEqual(done(mix(dir, null)), DONE)
  assert.deepEqual(stands(), whole(OLD))
  writeFileSync(at('mill.glb'), NEW)
  const changed = mix(dir, null).said
  assert.match(changed, /^mill\.glb has changed since mill-[a-z]+\.light was made\./)
  assert.match(changed, AGAIN)
  writeFileSync(at('mill.glb'), OLD)
  light('mill-points', NEW, MASK)
  assert.match(mix(dir, null).said, /has changed since mill-points\.light/)
  light('mill-points', OLD, MASK)
  // Somebody else's bake of the same model came with the repository: the layers here are not what it was made from.
  light('mill-map', OLD, Buffer.from([1, 2, 3]))
  const other = mix(dir, null).said
  assert.match(other, /^mill-map\.light was not made from the light kept on this computer\./)
  assert.match(other, AGAIN)
  rmSync(at('mill-map.light'))
  assert.match(mix(dir, null).said, /mill-map\.light is missing/)
})
