// The squares of a puzzle's board: which one a place is over, and that a piece of one square goes on it whole.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { colorIndex, def } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Orientation } from '../src/core/orientation.ts'
import { stock } from '../src/core/pit.ts'
import { wallOf, type MoldsSpec, type PairsSpec } from '../src/core/puzzles.ts'
import { boardTop, middleOf } from '../src/core/puzzles/board.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE, STUD } from '../src/core/units.ts'

await RAPIER.init()
/** A world with one destination's puzzle in it, and the board of that puzzle. */
function board<S extends PairsSpec | MoldsSpec>(world: 'island' | 'desert', id: string, puzzle: string) {
  const land = DESTINATIONS.find(d => d.id === id)!,
    spec = land.puzzles!.find(p => p.id === puzzle) as S,
    sim = new Sim(RAPIER, new Terrain(world))
  stock(sim)
  sim.step()
  const o = sim.terrain.offshore.find(o => o.spec === land)!,
    wall = wallOf(spec, o.x, o.z),
    top = boardTop(spec) * PLATE,
    bare = [...spec.stones.join('')].flatMap((c, n) => (c === '.' ? [n] : [])),
    /** A place over a cell: so many studs off its middle across and up, and meters out from the studs. */
    over = (n: number, across = 0, up = 0, out = 0) => {
      const [i, j] = middleOf(spec, n)
      return wall.spot(i + across, j + up, top + out)
    }
  return { sim, spec, wall, bare, over, top }
}

test('a place on the forge’s floor is over one square, whatever lies on it, and off the floor it is over none', () => {
  const { sim, spec, bare, over } = board<MoldsSpec>('island', 'volcano-island', 'casting-floor'),
    at = (p: Vector3) => sim.puzzles.cellAt(p)
  assert.equal(spec.field.cell, 4)
  for (const n of [bare[0], bare[7], bare.at(-1)!])
    for (const [across, up] of [
      [0, 0],
      [1.6, -1.2],
      [-1.9, 1.9],
    ]) {
      const found = at(over(n, across, up))!
      assert.equal(found.cell, n)
      assert.ok(found.middle.distanceTo(over(n)) < 1e-6)
      assert.equal(found.wall.spec, spec)
    }
  // On top of a plate that has been laid there, and on a crucible.
  assert.equal(at(over(bare[3], 1, 1, PLATE))!.cell, bare[3])
  const pot = spec.stones.join('').search(/[^.]/)
  assert.equal(at(over(pot, 0.5, 0.5, 0.3))!.cell, pot)
  // High over it, and beside it.
  assert.equal(at(over(bare[0], 0, 0, 2)), undefined)
  const [w] = spec.field.cells
  assert.equal(at(over(w - 1, 2.5, 0)), undefined, 'past the last square of a row')
  assert.equal(at(new Vector3(0, 0, 0)), undefined)
})

test('the same on a wall that stands', () => {
  const { sim, spec, bare, over } = board<PairsSpec>('desert', 'sunstone-temple', 'sun-wall')
  assert.equal(spec.field.cell, 2)
  for (const n of [bare[0], bare[20], bare.at(-1)!]) {
    const found = sim.puzzles.cellAt(over(n, 0.7, -0.8))!
    assert.equal(found.cell, n)
    assert.ok(found.middle.distanceTo(over(n)) < 1e-6)
  }
  assert.equal(sim.puzzles.cellAt(over(bare[0], 0, 0, 1.5)), undefined, 'out in the room')
})

test('a plate that is aimed anywhere on a square is moved onto the whole of it, and a second one there is refused', () => {
  const { sim, spec, bare, over } = board<MoldsSpec>('island', 'volcano-island', 'casting-floor'),
    plate = def(spec.tile!),
    n = bare[5],
    /** What the game does with the piece in hand: where the snapping puts it, moved to the middle of the square under the aim. */
    aimed = (across: number, up: number) => {
      const eye = over(n, across, up, 4),
        dir = new Vector3(0, -1, 0),
        aim = sim.snapper.aim(eye, dir, 30)!,
        snap = sim.snapper.solve(plate, new Orientation(), aim, eye, dir, 30)!,
        cell = sim.puzzles.cellAt(aim.point)!
      assert.equal(cell.cell, n)
      return { snap, on: sim.snapper.shifted(plate, snap, cell.middle.clone().sub(snap.world.pos)) }
    }
  for (const [across, up] of [
    [1.4, 0.6],
    [-1.7, -1.3],
    [0.2, 1.8],
  ]) {
    const { snap, on } = aimed(across, up)
    assert.ok(on.valid, on.reason)
    assert.ok(on.world.pos.distanceTo(over(n)) < 1e-6, 'on the middle of the square')
    // Left where the snapping had it, it would lie across two squares.
    if (Math.abs(across) > 1) assert.ok(snap.world.pos.distanceTo(over(n)) > STUD / 2)
  }
  const { on } = aimed(1.4, 0.6)
  assert.ok(sim.build.place(plate.id, colorIndex('Orange'), on.pose, null))
  sim.step()
  const again = aimed(-1.2, -0.4).on
  assert.deepEqual([again.valid, again.reason], [false, 'Something is in the way'])
})
