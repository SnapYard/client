import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crc32 } from 'node:zlib'
import { ISLANDS } from '../src/core/island.ts'
import { DESTINATIONS } from '../src/core/destination-list.ts'
import { checkModels, lightOf, MODELS } from '../src/core/models.ts'
import { SITES } from '../src/core/models.ts'
import {
  air,
  levels,
  open,
  openAt,
  pack,
  points,
  unpack,
  type AirHead,
  type MapHead,
  type PointsHead,
} from '../src/render/baked/decode.ts'

const file = (name: string) => readFileSync(new URL(`../public/assets/${name}`, import.meta.url))
const read = (name: string) => {
  const b = file(`${name}.light`)
  return open(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const lit = MODELS.filter(m => m.light)

test('a pack says what is baked, and is told what is wrong with it', () => {
  const spire = { site: 'spire', map: ['shrine-map', 'shrine-map-half'], points: 'shrine-points' },
    good = {
      pack: 'shrine',
      sites: { spire: { draw: [60, 400], size: 6, blocks: [] } },
      light: { at: 'far-rock', of: [spire], air: 'shrine-air' },
    }
  assert.deepEqual(checkModels(good), [])
  const wrong = (light: object) => checkModels({ ...good, light: { ...good.light, ...light } }).join()
  assert.match(wrong({ of: [{ ...spire, site: 'tower' }] }), /no landmark called tower/)
  assert.match(wrong({ air: 'shrine-map' }), /a name of its own/)
  assert.match(wrong({ of: [{ ...spire, points: 'shrine-map' }] }), /a name of its own/)
  assert.match(wrong({ air: '../secret' }), /light\.air/)
  assert.match(wrong({ of: [{ ...spire, map: ['shrine-map'] }] }), /map/)
  assert.match(wrong({ of: [] }), /light\.of/)
  const box = { ...good, sites: { spire: { ...good.sites.spire, box: [1, 0, 0, 1, 0, 1] } } }
  assert.match(checkModels(box).join(), /lesser to its greater/)
  assert.equal(lightOf('no-such-thing'), undefined)
})

test('a baked landmark stands only where it was lit, all its models in one place, turned the way it was', async () => {
  assert.ok(lit.length > 0)
  for (const { light, sites } of lit) {
    const { head } = await read(light!.air),
      first = light!.of[0].site
    for (const { site } of light!.of) {
      assert.ok(!Object.hasOwn(SITES, site) && Object.hasOwn(sites, site))
      const places = [
        ...DESTINATIONS.map(d => ({ id: d.id, sites: d.sites })),
        ...ISLANDS.map(i => ({ id: i.id, sites: i.landmarks })),
      ]
      const placed = places.flatMap(d => (d.sites ?? []).filter(s => s.kind === site).map(s => ({ d, s })))
      assert.deepEqual(
        placed.map(p => p.d.id),
        [light!.at],
      )
      const [{ d, s }] = placed,
        beside = d.sites!.find(o => o.kind === first)!
      assert.deepEqual([s.x, s.z, s.y, s.turn], [beside.x, beside.z, beside.y, beside.turn])
      assert.ok(Math.abs((s.turn ?? 0) - head.turn) < 1e-6, 'bake it again: node blender/build.mjs light:<pack>')
      assert.equal(s.scale ?? 1, 1)
    }
  }
})

test('the files of light belong to the models as they are now', async () => {
  for (const { pack, light } of lit) {
    const model = crc32(file(`${pack}.glb`))
    for (const name of [...light!.of.flatMap(o => [...o.map, o.points]), light!.air])
      assert.equal((await read(name)).head.model, model, `${name}: bake it again: node blender/build.mjs light:${pack}`)
  }
})

test('the light on surfaces reads back whole, with no wild numbers', async () => {
  const mean = (data: Uint32Array) => {
    let sum = 0,
      top = 0,
      n = 0
    for (const v of data) {
      if (!v) continue
      const c = unpack(v)
      n++
      top = Math.max(top, ...c)
      sum += c[0] + c[1] + c[2]
    }
    assert.ok(top > 0.5 && top < 60, `brightest ${top}`)
    return sum / n
  }
  for (const { map, points: dots } of lit.flatMap(m => m.light!.of)) {
    for (const { head, raw } of await Promise.all(map.map(read))) {
      const { light, extra } = levels(head as MapHead, raw),
        [w, h] = head.size
      assert.deepEqual(
        light.map(v => [v.width, v.height]),
        [0, 1, 2].map(k => [w >> k, h >> k]),
      )
      // Each smaller copy is as bright as the one before it.
      const m = light.map(l => mean(l.data))
      for (const v of m) assert.ok(Math.abs(v / m[0] - 1) < 0.12, String(m))
      assert.equal(extra.length, (w * h) / 2)
    }
    const { head, raw } = await read(dots),
      { light, extra } = points(head as PointsHead, raw)
    assert.equal(light.length, head.size[0] * head.size[1])
    assert.equal(extra.length, light.length * 2)
  }
})

test('the air is dark inside and open outside', async () => {
  for (const { light } of lit) {
    const { head, raw } = await read(light!.air),
      h = head as AirHead,
      { data, open: sky } = air(h, raw)
    assert.ok(data.every(v => v >= 0 && v < 60))
    // Far above, all of the upper half and none of the lower.
    const [x, z] = [0, 2].map(i => (h.low[i] + h.high[i]) / 2)
    assert.ok(Math.abs(openAt(h, sky, x, h.high[1] - 0.1, z) - 0.5) < 0.1)
    assert.equal(openAt(h, sky, h.high[0] + 5, 1, z), 0.5)
    assert.ok(Math.min(...sky) < 0.02)
  }
})

test('three numbers go into one and come back', () => {
  for (const c of [
    [0, 0, 0],
    [1, 0.5, 0.25],
    [0.01, 0.013, 0.002],
    [12, 3, 0.4],
    [0.9999, 0.9999, 0.9999],
  ] as [number, number, number][]) {
    const back = unpack(pack(...c)),
      most = Math.max(...c)
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i] - c[i]) <= most / 500, `${c} ${back}`)
  }
})
