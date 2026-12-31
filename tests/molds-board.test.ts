// The board of a casting floor: that it lies on a floor as it stands on a wall, with its pieces where the file says.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { COLORS, def } from '../src/core/catalog.ts'
import { wallOf } from '../src/core/puzzles.ts'
import { middleOf } from '../src/core/puzzles/board.ts'
import { moldsCells, moldsOf } from '../src/core/puzzles/molds.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { at, close, fresh, letters, QUAY, spec } from './molds.ts'

test('a board that lies on the floor is across to the east and up to the north, and its pieces are where it says', () => {
  const flat = wallOf(spec),
    [x, z] = spec.at,
    low = spec.plates * PLATE
  close(flat.right, [1, 0, 0], 'across')
  close(flat.up, [0, 0, -1], 'up the board')
  close(flat.out, [0, 1, 0], 'out of it')
  assert.ok(flat.quat.angleTo(new Quaternion()) < 1e-9, 'a piece on it stands as on the ground')
  close(flat.spot(0, 0), [x, low, z], 'its south-west corner')
  close(flat.spot(3, 2, 0.14), [x + 3 * STUD, low + 0.14, z - 2 * STUD])
  // The same thing on a wall is where it always was.
  const south = wallOf({ ...spec, faces: 'south' }),
    west = wallOf({ ...spec, faces: 'west' })
  close(south.spot(3, 2, 0.14), [x + 3 * STUD, low + 2 * STUD, z + 0.14])
  close(west.spot(3, 2, 0.14), [x - 0.14, low + 2 * STUD, z + 3 * STUD])
  close(new Vector3(0, 1, 0).applyQuaternion(south.quat), [0, 0, 1], 'the top of a piece is to the room')

  // The field is where the hall has its hole: 9.8 m square, its south-west corner at 68.6, -6.3.
  const cells = moldsCells(spec)
  assert.equal(cells.length, 40 * 16)
  for (const q of cells) {
    assert.ok(q.pos.x > 68.6 && q.pos.x < 78.4 && q.pos.z > -16.1 && q.pos.z < -6.3)
    assert.ok(Math.abs(q.pos.y - 10 * PLATE) < 1e-9)
  }
  // Rows are written from the north: the first letter of the first row is the north-west cell.
  const first = cells.filter(q => q.cell === 0).map(q => q.pos)
  assert.ok(first.every(p => p.x < 68.6 + 1.4 && p.z < -16.1 + 1.4))
  assert.equal(COLORS[cells.find(q => q.cell === at(6, 3))!.color].name, 'Teal')

  const { sim, land, floor } = fresh(),
    mine = [...sim.build.parts.values()].filter(p => p.kept && p.links[0].pos.distanceTo(floor.at) < 9),
    local = (p: Vector3) => [p.x - land.x, p.y, p.z - land.z],
    of = (id: string, color?: string) => mine.filter(p => p.def.id === id && (!color || COLORS[p.color].name === color))
  // 49 beds of sand, 32 pieces of frame, and nine crucibles, each on a plate of its own metal.
  assert.equal(mine.length, 49 + 32 + 9 * 2)
  assert.ok(Math.abs(floor.at.x - land.x - 73.5) < 1e-6 && Math.abs(floor.at.z - land.z + 11.2) < 1e-6)
  const board = of('mould-bed-4x4', 'Dark Gray')
  assert.equal(board.length, 49)
  for (const p of board) {
    const [px, py, pz] = local(p.links[0].pos),
      [i, j] = [(px - 68.6) / 1.4 - 0.5, (-6.3 - pz) / 1.4 - 0.5]
    assert.ok(Math.abs(py - low) < 1e-6 && Math.abs(i - Math.round(i)) < 1e-6 && Math.abs(j - Math.round(j)) < 1e-6)
    assert.ok(p.links[0].quat.angleTo(new Quaternion()) < 1e-6, 'flat')
  }
  // The ground under it is one plate lower than the hall's, so that what is poured ends level with the quay.
  for (const [dx, dz] of [
    [68.3, -6],
    [78.7, -16.4],
    [73.5, -11.2],
  ])
    assert.equal(Math.round(sim.terrain.heightAt(land.x + dx, land.z + dz) / PLATE), 9)
  assert.equal(Math.round(sim.terrain.heightAt(land.x + 73.5, land.z - 4.9) / PLATE), 10)
  const rails = [...of('casting-edge-4x1'), ...of('casting-corner-1x1')]
  assert.equal(rails.length, 4 * 7 + 4)
  for (const p of rails) {
    assert.ok(Math.abs(p.links[0].pos.y + p.def.h * PLATE - QUAY) < 1e-6)
    // Its lip is on the side of the bed.
    if (p.def.id === 'casting-corner-1x1') continue
    const lip = new Vector3(0, 0, 1).applyQuaternion(p.links[0].quat),
      off = p.links[0].pos.clone().sub(floor.at)
    assert.ok(Math.abs(lip.dot(off) + 14.5 * STUD) < 1e-6)
  }
  // A crucible stands in the middle of its cell, on a plate of its own color that ends level with the quay.
  const tops = of('crucible-4x4')
  assert.equal(tops.length, 9)
  for (const m of moldsOf(spec)) {
    const [i, j] = middleOf(spec, m.cell),
      here = flat.spot(i, j, 2 * PLATE),
      top = tops.find(p => new Vector3(...local(p.links[0].pos)).distanceTo(here) < 1e-6)
    assert.equal(top && COLORS[top.color].name, m.color, m.letter)
    const stone = sim.puzzles.stoneOf(top!)!
    assert.deepEqual([letters[stone.pair.n], stone.pair.count], [m.letter, m.cells])
  }
  assert.equal(sim.puzzles.stoneOf(board[0]), undefined, 'the board is no crucible')
})

test('nothing can be stuck on a crucible, and the places for its number are inside its own cell', () => {
  const pot = def('crucible-4x4'),
    plate = def(spec.tile!),
    { top, side } = pot.signs!,
    half = pot.w * (STUD / 2)
  for (const d of [pot, plate]) assert.ok(d.connectors.every(c => c.type === 'tube'))
  assert.equal(pot.connectors.length, 4, 'a stud under each foot')
  assert.deepEqual([plate.w, plate.d, plate.h], [spec.field.cell, spec.field.cell, 1], 'one click pours one cell')
  assert.ok(top.size / 2 < half && top.up < pot.h * PLATE)
  // One on its side leans back, so its lower edge stands out furthest.
  assert.ok(side.size / 2 < half && side.out + (side.size / 2) * Math.sin(side.lean) < half)
  assert.ok(side.up - side.size / 2 > 0 && side.up + side.size / 2 < pot.h * PLATE)
})
