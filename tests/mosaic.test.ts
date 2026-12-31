// The other kind of wall: a picture with gaps in it. It takes the place of the temple's own wall here.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { COLORS } from '../src/core/catalog.ts'
import { checkDestination, DESTINATIONS, type Destination } from '../src/core/destination.ts'
import { stock } from '../src/core/pit.ts'
import { cellsOf, piecesOf, wallOf, type MosaicSpec } from '../src/core/puzzles.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'

await RAPIER.init()
const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!,
  spec = JSON.parse(readFileSync(new URL('./fixtures/mosaic.json', import.meta.url), 'utf8')) as MosaicSpec,
  [X, Z] = temple.at,
  wall = wallOf(spec, X, Z)
temple.puzzles = [spec]
const colorAt = (i: number, j: number) => spec.key[spec.picture[15 - j][i]],
  isBare = (i: number, j: number) => spec.gaps.some(([a, b, w, h]) => i >= a && j >= b && i < a + w && j < b + h)

test('a mosaic is stocked with its picture, and only the gaps are bare', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    { back, picture } = piecesOf(spec, X, Z)
  stock(sim)
  sim.step()
  assert.deepEqual([back.length, sim.build.parts.size], [4, back.length + picture.length])
  for (let i = 0; i < 28; i++)
    for (let j = 0; j < 16; j++) {
      const over: string[] = []
      sim.build.worldIndex.near(wall.spot(i + 0.5, j + 0.5, 0.14), 0.03, r => {
        if (r.type === 'tube') over.push(COLORS[r.link.part.color].name)
      })
      assert.deepEqual(over, isBare(i, j) ? [] : [colorAt(i, j)], `${i}, ${j}`)
    }
  const [p] = sim.puzzles.list
  assert.deepEqual([p.right, p.dark, p.all, p.pairs.length, p.solved], [0, 70, 70, 0, false])
})

test('it is solved by the right color on every bare stud, and by nothing less', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    [p] = sim.puzzles.list,
    cells = cellsOf(spec, X, Z),
    put = (n: number, color: number) => {
      const part = sim.build.place('tile-1x1', color, { pos: cells[n].pos, quat: wall.quat.clone() }, null)!
      sim.step()
      return part
    }
  stock(sim)
  cells.slice(1).forEach((c, n) => put(n + 1, c.color))
  assert.deepEqual([p.right, p.dark, p.solved], [69, 1, false])
  const wrong = put(0, cells[0].color + 1)
  assert.deepEqual([p.right, p.dark, p.solved], [69, 0, false])
  sim.build.remove(wrong)
  put(0, cells[0].color)
  assert.ok(p.solved)
  assert.ok(sim.terrain.doors[0].open > 0, 'its door does not wait')
})

test('the checker says what is wrong with a mosaic', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a destination in ways its type forbids
  type Break = (d: any) => void
  const says = (f: Break, what: RegExp) => {
    const d = structuredClone(temple)
    f(d)
    assert.match(checkDestination(d as Destination).join('\n'), what)
  }
  assert.deepEqual(checkDestination(temple), [])
  says(d => (d.puzzles[0].key.t = 'Turquoise'), /key\.t: there is no color called Turquoise/)
  says(d => (d.puzzles[0].back = 'Mud'), /back: there is no color called Mud/)
  says(d => (d.puzzles[0].key.tt = 'Teal'), /the name tt should be one plain letter or sign/)
  says(d => d.puzzles[0].picture.pop(), /picture has 15 rows, and size says 16/)
  says(d => (d.puzzles[0].picture[3] += 'w'), /picture\[3\] is 29 letters long, and size says 28/)
  says(d => (d.puzzles[0].picture[0] = 'q'.repeat(28)), /picture\[0\]: q is not in key/)
  says(d => (d.puzzles[0].gaps[0] = [26, 14, 4, 2]), /gaps\[0\] goes past the edge of the wall/)
  says(d => d.puzzles[0].gaps.push([2, 14, 1, 1]), /gaps\[12\] lies over another gap/)
  says(d => (d.puzzles[0].gaps = []), /gaps should be a list of 1 to 60/)
  says(d => (d.puzzles[0].faces = 'up'), /faces should be one of: north, south, east, west/)
  says(d => {
    d.puzzles[0].gaps = [[0, 0, 1, 1]]
    d.puzzles[0].picture = d.puzzles[0].picture.map((_: string, n: number) => (n % 2 ? 'tw' : 'wt').repeat(14))
  }, /takes 451 pieces, and 400 is the most/)
})
