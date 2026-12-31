import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { look as checkLook } from '../src/core/destination.ts'
import { GLIDERS } from '../src/core/glider.ts'
import {
  DESERT_OUTFITS,
  dyeOf,
  itemOf,
  OUTFITS,
  paletteOf,
  sameLook,
  shuffle,
  SLOTS,
  slotOf,
  startLook,
  tidy,
  type Item,
  type SlotId,
} from '../src/core/look.ts'
import { DESERT } from '../src/core/look/desert-outfits.ts'
import { CLOTHES } from '../src/core/look/files.ts'
import { EVERYDAY } from '../src/core/look/outfits.ts'
import { prizes, worn } from '../src/core/prizes.ts'
import { CUT } from '../src/render/cape.ts'
import { FIXED } from '../src/render/dress.ts'
import { CARRY } from '../src/render/carry.ts'
import { PRINTED } from '../src/render/prints.ts'

interface Info {
  nodes: { name: string; mesh?: number }[]
  meshes: { primitives: { material: number }[] }[]
  materials: { name: string }[]
}
const infos = CLOTHES.map(kind => {
  const glb = readFileSync(new URL(`../public/assets/wardrobe/${kind}.glb`, import.meta.url))
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as Info
})
const names = infos.flatMap(i => i.nodes.map(n => n.name)),
  models = new Set(names.map(n => n.split('@')[0]))
test('each kind of clothes has its scripts and its file, and no two files hold the same thing', () => {
  const files = readdirSync(new URL('../public/assets/wardrobe/', import.meta.url)).filter(f => f.endsWith('.glb')),
    dir = new URL('../blender/', import.meta.url),
    kinds = readdirSync(dir)
      .filter(f => /^(wardrobe_|glider).*\.py$/.test(f) && /^@item\(/m.test(readFileSync(new URL(f, dir), 'utf8')))
      .map(f => (f.startsWith('glider') ? 'gliders' : f.slice(9, -3)))
  assert.deepEqual(
    [...new Set(kinds)].sort(),
    CLOTHES,
    'CLOTHES in src/core/look/files.ts lists each blender/wardrobe_<kind>.py that has an @item, by the alphabet',
  )
  assert.deepEqual(files.sort(), CLOTHES.map(k => `${k}.glb`).sort(), 'run node blender/build.mjs wardrobe')
  assert.deepEqual(
    names.filter((n, i) => names.indexOf(n) !== i),
    [],
    'these are modeled in two scripts, and only one of the two would be seen',
  )
})
test('everything in the wardrobe has a model or a print, and nothing modeled is left out', () => {
  const listed = new Set<string>([
    ...['star', 'lion', 'dragon', 'leaf', 'sun'].map(id => `crest/${id}`),
    'back/clasp',
    'back/ruff',
    'back/collar',
    'gear/winch',
    'gear/harpoon',
  ])
  for (const s of SLOTS)
    for (const i of s.items) {
      if (i.id === 'none' || i.id === 'bare' || s.items.length === 1 || s.id === 'gloves' || i.cape) continue
      if (PRINTED[s.id]) {
        assert.ok(PRINTED[s.id]!.includes(i.id), `${s.id}/${i.id} is not drawn`)
        if (s.id === 'shirt') listed.add(`shirt/${i.id}`) // A print may also have raised detail.
      } else {
        listed.add(`${s.id}/${i.id}`)
        if (s.id === 'hair') for (const form of ['low', 'under']) listed.add(`hair/${i.id}~${form}`)
        assert.ok(models.has(`${s.id}/${i.id}`) || models.has(`${s.id}/${i.id}~low`), `${s.id}/${i.id} has no model`)
      }
    }
  for (const m of models) assert.ok(listed.has(m), `${m} is modeled but not offered`)
})
test('every color an item comes in exists', () => {
  for (const s of SLOTS)
    for (const i of s.items) {
      if (i.dyes)
        assert.ok(
          paletteOf(s).some(d => d.id === i.a),
          `${s.id}/${i.id} ${i.a}`,
        )
      if (i.dyes === 2)
        assert.ok(
          paletteOf(s, true).some(d => d.id === i.b),
          `${s.id}/${i.id} ${i.b}`,
        )
    }
})
test('ready-made outfits, surprises and damaged saves are all wearable', () => {
  let seed = 1
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const l of [
    ...[...OUTFITS, ...DESERT_OUTFITS].map(o => o.look),
    ...Array.from({ length: 200 }, () => shuffle(random)),
    tidy(null),
    tidy({ head: ['crown', 'nope', 3], back: 'x', hair: [null] }),
  ])
    for (const s of SLOTS) {
      assert.ok(itemOf(s.id, l[s.id][0]), `${s.id} ${l[s.id]}`)
      assert.equal(dyeOf(s.id, l[s.id]).id, l[s.id][1])
    }
  assert.equal(tidy({ head: ['crown', 'nope', 3] }).head[1], 'gold')
  assert.ok(sameLook(tidy(JSON.parse(JSON.stringify(startLook()))), startLook()))
  assert.equal(new Set(OUTFITS.map(o => o.name)).size, OUTFITS.length)
  assert.ok((['head', 'chest', 'back'] as SlotId[]).every(s => OUTFITS.some(o => o.look[s][0] !== 'none')))
})
test('every prize can be earned, and no surprise or ready-made outfit gives one away', () => {
  const all = prizes()
  for (const s of SLOTS)
    for (const i of s.items.filter(i => i.prize)) {
      assert.ok(worn(all, s.id, i.id), `nobody gives ${s.id}/${i.id}`)
      assert.ok(![...OUTFITS, ...DESERT_OUTFITS].some(o => o.look[s.id][0] === i.id), `${s.id}/${i.id} is for all`)
    }
  const { look } = all.find(p => p.key === 'volcano-island/odell/reward')!
  assert.deepEqual([look.head[0], look.shoulders[0], look.chest[0]], ['ramhelm', 'funnels', 'furnace'])
})
test('a friend who wears what this game has never heard of is only without that piece', () => {
  const l = startLook(),
    odd = tidy({ ...l, head: ['ramhelm-of-tomorrow', 'black', 'gold'], shirt: ['later', 'red', 'white'] })
  assert.equal(odd.head[0], 'none')
  assert.equal(odd.shirt[0], 'plain')
  assert.ok(sameLook({ ...odd, head: l.head, shirt: l.shirt }, l))
})

test('every cape has a cut, everything in the right hand is held up, and every glider flies in its own way', () => {
  for (const { id } of slotOf.get('back')!.items)
    if (itemOf('back', id)!.cape)
      assert.ok(
        CUT[id],
        `back/${id} has no cut: give it a line in CUT in src/render/cape.ts, or the game fails to draw it`,
      )
  for (const { id } of slotOf.get('held')!.items)
    // The sword of the hunter hangs at the side while the bow is up.
    if (id !== 'hunter' && names.includes(`held/${id}@handR`))
      assert.ok(
        CARRY[id],
        `held/${id} hangs from a lowered arm: say how high it is held in CARRY in src/render/carry.ts`,
      )
  for (const { id } of slotOf.get('glider')!.items)
    assert.ok(GLIDERS[id], `glider/${id} flies like the Delta Wing: give it a line in GLIDERS in src/core/glider.ts`)
})
test('what an item says of itself is what its model shows, and is said where the game asks', () => {
  const at = (id: string, bone: string) => names.includes(`${id}@${bone}`),
    glows = (id: string) =>
      infos.some(info =>
        info.nodes.some(
          n =>
            n.name.startsWith(`${id}@`) &&
            n.mesh !== undefined &&
            info.meshes[n.mesh].primitives.some(p => info.materials[p.material].name === 'glow'),
        ),
      ),
    asked: Partial<Record<keyof Item, SlotId[]>> = {
      cover: ['head'],
      tall: ['hair'],
      still: ['gaze'],
      keeps: ['gaze', 'mouth'],
      under: ['marks'],
      cape: ['back'],
      wide: ['back'],
      pleated: ['glider'],
      furled: ['glider'],
      robe: ['legs'],
      shield: ['held'],
      both: ['held'],
      pole: ['held'],
    }
  for (const s of SLOTS)
    for (const i of s.items) {
      const id = `${s.id}/${i.id}`,
        same = (said: boolean, shown: boolean, field: string, why: string) =>
          assert.equal(said, shown, `${id} ${why}: ${shown ? 'add' : 'remove'} ${field} on its line in src/core/look/`)
      for (const [field, slots] of Object.entries(asked))
        assert.ok(
          !(field in i) || slots.includes(s.id),
          `${id} says ${field}, which the game asks only of ${slots.join(' and ')}`,
        )
      if (i.light !== undefined) assert.ok(glows(id), `${id} has a light, and nothing in its model is made of glow`)
      if (s.id === 'held') {
        const shield = at(id, 'armL'),
          left = at(id, 'handL'),
          pole = CARRY[i.id] > 1.2
        same(!!i.shield, shield, 'shield: true', `has ${shield ? 'a' : 'no'} model on the left arm`)
        same(!!i.both, left, 'both: true', `has ${left ? 'a' : 'no'} model in the left hand`)
        same(!!i.pole, pole, 'pole: true', `is ${pole ? '' : 'not '}held as high as a pole in CARRY`)
      }
      if (s.id === 'back') {
        const wings = at(id, 'wingL') || at(id, 'wingR')
        same(!!i.wide, wings, 'wide: true', `has ${wings ? '' : 'no '}wings`)
        assert.ok(i.cape || !CUT[i.id], `${id} has a cut and is no cape: add cape: true on its line in src/core/look/`)
      }
    }
})
test('ready-made outfits name only items and colors that there are', () => {
  const wrong: string[] = []
  for (const [file, list] of [
    ['outfits.ts', EVERYDAY],
    ['desert-outfits.ts', DESERT],
  ] as const)
    for (const [name, brief] of list) checkLook(brief, `src/core/look/${file}: ${name}`, s => wrong.push(s))
  assert.ok(!wrong.length, wrong.join('\n'))
})
test('the models of the wardrobe are made of materials that the game knows', () => {
  for (const info of infos)
    for (const n of info.nodes)
      for (const p of n.mesh === undefined ? [] : info.meshes[n.mesh].primitives) {
        const { name } = info.materials[p.material]
        // The winch has a rope of its own.
        if (name === 'main' || name === 'trim' || FIXED[name] || (name === 'rope' && n.name.startsWith('gear/winch@')))
          continue
        assert.fail(
          `${n.name} is made of ${name}, which comes out white: use main, trim or one of ${Object.keys(FIXED).join(', ')}, which are in FIXED in src/render/dress.ts`,
        )
      }
})
